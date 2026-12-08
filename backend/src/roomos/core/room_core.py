"""
RoomCore: builds every service, loads persisted data, runs background work and shuts down cleanly.

Everything that must keep working with no screen connected lives here and runs on the server:
the command queues, the routine engine, climate readings and read-back polling. Clients only
observe (WebSocket events) and request (REST).
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
from typing import Any

from .. import __version__
from ..adapters.base import LightAdapter
from ..adapters.simulated import SimulatedAdapter
from ..adapters.unavailable import UnavailableAdapter
from ..config import AppConfig
from ..domain.inventory import Inventory, load_inventory
from ..models.contracts import (
    CONTRACT_VERSION,
    ClockStatus,
    Group,
    PowerStatus,
    Routine,
    Scene,
    Settings,
    SetupData,
    SystemStatus,
    UpdateInfo,
)
from ..models.room import RoomManifest
from ..services.activity import ActivityLog
from ..services.auth import AuthService
from ..services.climate import ClimateService
from ..services.commands import CommandService
from ..services.library import Library
from ..services.registry import Registry
from ..services.routines import RoutineEngine
from ..services.settings import SettingsStore
from ..timeutil import iso_from_ms
from .clock import TIME_FLOOR_MS, ClockService
from .db import Database
from .errors import ApiError
from .events import EventBus

log = logging.getLogger("roomos.core")

FLUSH_EVERY_S = 2.0
PRUNE_EVERY_S = 6 * 3600.0
HARDWARE_ADAPTERS = ("broadlink_ir", "govee_ble", "rf_bridge", "broadlink_sensor", "unavailable")
TABLES = (
    "meta", "devices", "device_state", "groups", "scenes", "routines", "settings", "room_versions",
    "routine_runs", "sched_keys", "event_log", "climate", "auth", "sessions",
)  # fmt: skip


class RoomCore:
    def __init__(self, config: AppConfig, clock: ClockService | None = None) -> None:
        self.config = config
        self.clock = clock or ClockService(config.clock_trust, config.timezone)
        self.inventory: Inventory = load_inventory(config.inventory_path)
        self.bus = EventBus()
        self.db = Database(config.db_path)
        self.started_at_ms = self.clock.now_ms()
        self.setup_complete = False
        self.running = False
        #: False while the service restarts or resets: requests get "restarting, try again".
        self.ready = False
        self._tasks: set[asyncio.Task[Any]] = set()
        self._sim_dirty = False
        self._lifecycle = asyncio.Lock()
        self._build()

    # ---- construction ---------------------------------------------------------------------------
    def _build(self) -> None:
        cfg = self.config
        self.sim = SimulatedAdapter(
            self.inventory,
            latency_scale=cfg.sim_latency_scale,
            seed=cfg.sim_seed,
            local_time=self.clock.local,
            now_ms=self.clock.now_ms,
        )
        adapters: dict[str, LightAdapter] = {"simulated": self.sim}
        for name in HARDWARE_ADAPTERS:
            adapters[name] = UnavailableAdapter(name)
        self.adapters = adapters
        self.activity = ActivityLog(self.db, self.bus, self.clock)
        self.registry = Registry(
            self.db, self.bus, self.clock, self.activity, self.inventory, adapters
        )
        self.commands = CommandService(
            self.registry, self.bus, self.clock, self.activity, cfg.sim_latency_scale
        )
        self.library = Library(
            self.db, self.bus, self.clock, self.activity, self.registry, self.commands
        )
        self.settings = SettingsStore(
            self.db, self.bus, self.clock, self.activity, self.registry, cfg.room_path
        )
        self.climate = ClimateService(
            self.db, self.bus, self.clock, self.registry, cfg.climate_interval_s
        )
        self.routines = RoutineEngine(
            self.db,
            self.bus,
            self.clock,
            self.activity,
            self.registry,
            self.commands,
            self.library,
            self.settings,
            self.climate.current,
        )
        self.auth = AuthService(self.db, self.clock, self.activity)

        self.sim.on_availability(self.registry.refresh_availability)
        self.sim.on_truth_change = self._mark_sim_dirty
        self.registry.on_sensors_changed = self.climate.sensors_changed
        self.registry.on_device_back = lambda d: self.commands.poll_soon(d.id)
        self.registry.on_hubs_changed = self.publish_system
        self.climate.on_reading = self.routines.on_climate
        self.routines.on_clock_change = self.publish_system

    def _mark_sim_dirty(self) -> None:
        self._sim_dirty = True

    # ---- lifecycle ------------------------------------------------------------------------------
    async def start(self) -> None:
        async with self._lifecycle:
            await self.db.open()
            await self._load()
            self._start_background()
            self.running = True
            self.ready = True

    async def _load(self) -> None:
        first_run = await self.db.get_meta("initialized") is None
        await self.activity.load()
        truth = await self.db.get_meta("sim.truth")
        if truth:
            with contextlib.suppress(ValueError):
                self.sim.load(json.loads(truth))
        await self.registry.load()
        await self.library.load(first_run)
        await self.registry.save_devices()
        await self.settings.load()
        await self.auth.load()
        self.setup_complete = (await self.db.get_meta("setupComplete")) == "1"
        await self.routines.load()
        await self.climate.backfill()
        if first_run:
            await self.db.set_meta("initialized", iso_from_ms(self.clock.now_ms()))
        self.started_at_ms = self.clock.now_ms()
        n_sim = sum(1 for d in self.registry.devices if d.simulated)
        mode = self.mode
        self.activity.write(
            "info",
            "system",
            f"ROOM OS {__version__} started in {mode} mode "
            f"({len(self.registry.devices)} lights, {n_sim} simulated).",
            simulated=mode == "simulation",
        )
        if not self.clock.state.trusted:
            self.activity.write(
                "warn", "system", "The clock is not trusted yet; time-based routines wait."
            )

    def _start_background(self) -> None:
        if not self.config.run_background:
            return
        self.climate.start()
        self.routines.start()
        self._spawn(self._maintenance(), "maintenance")
        if self.config.readback_interval_s > 0 and any(
            d.feedback == "readback" for d in self.registry.devices
        ):
            self._spawn(self._readback_loop(), "readback")
        # Read-back devices report their real state shortly after a start or restart.
        self.commands.poll_soon(None, 1.2)

    def _spawn(self, coro: Any, name: str) -> None:
        t = asyncio.create_task(coro, name=name)
        self._tasks.add(t)
        t.add_done_callback(self._tasks.discard)

    async def _maintenance(self) -> None:
        since_prune = 0.0
        while True:
            await asyncio.sleep(FLUSH_EVERY_S)
            try:
                await self.flush()
                since_prune += FLUSH_EVERY_S
                if since_prune >= PRUNE_EVERY_S:
                    since_prune = 0.0
                    await self.prune()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("maintenance failed", extra={"event": "core.maintenance_error"})

    async def _readback_loop(self) -> None:
        while True:
            await asyncio.sleep(self.config.readback_interval_s)
            try:
                await self.commands.poll_readback()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("read-back poll failed", extra={"event": "core.readback_error"})

    async def flush(self) -> None:
        await self.registry.flush()
        await self.activity.flush()
        if self._sim_dirty:
            self._sim_dirty = False
            await self.db.set_meta("sim.truth", json.dumps(self.sim.dump()))

    async def prune(self) -> None:
        await self.activity.prune()
        await self.routines.prune()
        await self.climate.prune()
        await self.db.execute(
            "DELETE FROM sessions WHERE expires_ms < ?", (int(self.clock.now_ms()),)
        )

    async def _stop_services(self) -> None:
        for t in list(self._tasks):
            t.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)
        await self.routines.stop()
        await self.climate.stop()
        await self.commands.stop()
        await self.flush()

    async def stop(self) -> None:
        async with self._lifecycle:
            if not self.running:
                return
            self.running = False
            self.ready = False
            self.activity.write("info", "system", "ROOM OS stopping.")
            await self._stop_services()
            await self.db.close()
            self.bus.close_all()
            log.info("stopped", extra={"event": "core.stopped"})

    async def restart_service(self) -> None:
        """Restarts every service in-process, exactly as after a process restart."""
        async with self._lifecycle:
            self.ready = False
            try:
                self.activity.write("warn", "system", "ROOM OS service restarting.")
                await self._stop_services()
                self.bus.close_all()  # clients reconnect and load a fresh snapshot
                self._build()
                await self._load()
                self._start_background()
            finally:
                self.ready = self.running

    async def reset_all(self) -> None:
        """Erases everything and starts as a new installation (first-run setup again)."""
        async with self._lifecycle:
            self.ready = False
            try:
                await self._reset_locked()
            finally:
                self.ready = self.running

    async def _reset_locked(self) -> None:
        await self._stop_services()

        def wipe(conn: Any) -> None:
            for table in TABLES:
                conn.execute(f"DELETE FROM {table}")  # noqa: S608 - fixed names

        await self.db.run(wipe)
        self.bus.close_all()
        self._build()
        await self._load()
        self._start_background()

    # ---- views ----------------------------------------------------------------------------------
    @property
    def mode(self) -> str:
        return "simulation" if self.registry.any_simulated else "hardware"

    def system_status(self) -> SystemStatus:
        c = self.clock.state
        return SystemStatus(
            mode="simulation" if self.mode == "simulation" else "hardware",
            version=__version__,
            contractVersion=CONTRACT_VERSION,
            clock=ClockStatus(trusted=c.trusted, source=c.source, offsetMs=c.offset_ms),
            power=PowerStatus(
                provider="wall",
                source="wall",
                batteryPercent=None,
                charging=False,
                minutesRemaining=None,
            ),
            hubs=self.registry.hubs(),
            setupComplete=self.setup_complete,
            pinSet=self.auth.pin_set,
            routinesHeld=not c.trusted,
            startedAt=iso_from_ms(self.started_at_ms),
        )

    def publish_system(self) -> None:
        self.bus.publish({"type": "system", "system": self.system_status().model_dump(mode="json")})

    def snapshot(self) -> dict[str, Any]:
        """Everything a client needs, built in one step (consistent with `self.bus.seq`)."""
        climate = self.climate.current()
        return {
            "contractVersion": CONTRACT_VERSION,
            "devices": [d.model_dump(mode="json") for d in self.registry.devices],
            "states": [
                self.registry.state(d.id).model_dump(mode="json") for d in self.registry.devices
            ],
            "sensors": [s.model_dump(mode="json") for s in self.registry.sensors],
            "groups": [g.model_dump(mode="json") for g in self.library.groups],
            "scenes": [s.model_dump(mode="json") for s in self.library.scenes],
            "routines": [r.model_dump(mode="json") for r in self.library.routines],
            "room": self.settings.current_room.model_dump(mode="json", by_alias=True),
            "settings": self.settings.settings.model_dump(mode="json"),
            "system": self.system_status().model_dump(mode="json"),
            "climate": climate.model_dump(mode="json") if climate else None,
        }

    # ---- system actions -------------------------------------------------------------------------
    async def complete_setup(self, data: SetupData) -> None:
        if self.setup_complete:
            raise ApiError("conflict", "Setup is already complete.")
        await self.auth.set_pin(data.pin)
        s = self.settings.settings
        settings = s.model_copy(
            update={
                "homeName": data.homeName,
                "units": s.units.model_copy(
                    update={"temperature": data.temperatureUnit, "clock": data.clock}
                ),
                "display": s.display.model_copy(
                    update={
                        "sleepAfterWallSec": data.sleepAfterWallSec,
                        "ambientClock": data.ambientClock,
                    }
                ),
            }
        )
        await self.settings.save_settings(Settings.model_validate(settings.model_dump(mode="json")))
        self.setup_complete = True
        await self.db.set_meta("setupComplete", "1")
        self.publish_system()
        self.activity.write("info", "system", "First-run setup completed.")

    async def change_pin(self, new_pin: str) -> None:
        await self.auth.set_pin(new_pin)
        self.publish_system()
        self.activity.write("info", "security", "Owner PIN changed.")

    def set_clock(self, target_ms: float) -> SystemStatus:
        if target_ms < TIME_FLOOR_MS:
            raise ApiError(
                "invalid", "That time is before ROOM OS was built; check the date and try again."
            )
        self.clock.set_manual(target_ms)
        self.routines.resume_from_now()
        self.publish_system()
        self.activity.write(
            "info", "system", "Clock set by hand; time-based routines resumed (no catch-up)."
        )
        return self.system_status()

    def update_info(self) -> UpdateInfo:
        return UpdateInfo(
            current=__version__,
            available=None,
            notes="Update checks arrive with the Phase 6 updater. Nothing was checked or downloaded.",
            simulated=False,
        )

    def request_shutdown(self) -> None:
        self.activity.write(
            "warn",
            "system",
            "Shutdown requested. Powering off the Pi needs the Phase 6 system helper; "
            "nothing was powered off.",
        )

    def export_config(self) -> dict[str, Any]:
        return {
            "format": "room-os-config",
            "formatVersion": 1,
            "contractVersion": CONTRACT_VERSION,
            "exportedAt": iso_from_ms(self.clock.now_ms()),
            "simulated": self.mode == "simulation",
            "devices": [
                {"id": d.id, "name": d.name, "location": d.location, "aliases": d.aliases}
                for d in self.registry.devices
            ],
            "groups": [g.model_dump(mode="json") for g in self.library.groups],
            "scenes": [s.model_dump(mode="json") for s in self.library.scenes],
            "routines": [r.model_dump(mode="json") for r in self.library.routines],
            "room": self.settings.current_room.model_dump(mode="json", by_alias=True),
            "settings": self.settings.settings.model_dump(mode="json"),
        }

    async def import_config(self, raw: dict[str, Any]) -> None:
        from pydantic import TypeAdapter, ValidationError

        if raw.get("format") != "room-os-config":
            raise ApiError("invalid", "Not a ROOM OS configuration file.")
        settings_raw = raw.get("settings")
        if isinstance(settings_raw, dict):
            settings_raw = {k: v for k, v in settings_raw.items() if k != "assistant"}
        try:
            groups = TypeAdapter(list[Group]).validate_python(raw.get("groups"))
            scenes = TypeAdapter(list[Scene]).validate_python(raw.get("scenes"))
            routines = TypeAdapter(list[Routine]).validate_python(raw.get("routines"))
            room = RoomManifest.model_validate(raw.get("room"))
            settings = Settings.model_validate(settings_raw)
        except ValidationError as exc:
            first = exc.errors()[0]
            raise ApiError("invalid", f"Import rejected: {first['msg']}.") from exc
        self.settings._check_devices(room)
        await self.library.replace_all(groups, scenes, routines)
        devices = raw.get("devices")
        if isinstance(devices, list):
            for meta in devices:
                if not isinstance(meta, dict):
                    continue
                d = self.registry.find(str(meta.get("id")))
                if d is None:
                    continue
                upd: dict[str, Any] = {}
                name = meta.get("name")
                if isinstance(name, str) and name.strip():
                    clash = any(
                        x.id != d.id and x.name.lower() == name.strip().lower()
                        for x in self.registry.devices
                    )
                    if not clash:
                        upd["name"] = name.strip()[:40]
                loc = meta.get("location")
                if isinstance(loc, str):
                    upd["location"] = loc[:40]
                if upd:
                    self.registry.replace_device(d.model_copy(update=upd))
            await self.registry.save_devices()
        await self.settings.save_room(room, by="import")
        await self.settings.save_settings(settings)
        self.routines.poke()
        self.activity.write("info", "system", "Configuration imported.")
