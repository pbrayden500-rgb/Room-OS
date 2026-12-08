"""
Device registry: the configured lights, sensors and hubs, what ROOM OS believes about each light,
and each light's last "on" settings.

- Devices come from the inventory file; the owner's edits (name, location, aliases) are kept in
  the database and survive inventory changes. Devices removed from the inventory are removed here.
- Believed state is persisted on a short debounce. After a restart no light is assumed: one-way
  lights become `unknown`, and read-back lights are read again (contract §3).
- The last "on" settings (brightness, colour or white, effect) survive restarts so All Lights On can
  restore them (owner decision Q-30).
"""

from __future__ import annotations

import json
import logging
from collections.abc import Callable
from typing import Any

from ..adapters.base import LightAdapter
from ..core.clock import ClockService
from ..core.db import Database
from ..core.errors import ApiError
from ..core.events import EventBus
from ..domain.inventory import Inventory, InventoryDevice
from ..models.contracts import Device, DeviceState, DeviceUpdate, Hub, Rgb, Sensor
from ..timeutil import iso_from_ms
from .activity import ActivityLog

log = logging.getLogger("roomos.registry")

MEMORY_FIELDS = ("brightness", "mode", "color", "colorTemp", "effect")


def unknown_state(device_id: str, at: str, source: str, online: bool) -> DeviceState:
    return DeviceState.model_validate(
        {
            "deviceId": device_id,
            "online": online,
            "power": None,
            "brightness": None,
            "mode": None,
            "color": None,
            "colorTemp": None,
            "effect": None,
            "confidence": "unknown",
            "source": source,
            "updatedAt": at,
            "pending": None,
            "lastError": None,
        }
    )


class Registry:
    def __init__(
        self,
        db: Database,
        bus: EventBus,
        clock: ClockService,
        activity: ActivityLog,
        inventory: Inventory,
        adapters: dict[str, LightAdapter],
    ) -> None:
        self.db = db
        self.bus = bus
        self.clock = clock
        self.activity = activity
        self.inventory = inventory
        self.adapters = adapters
        self.devices: list[Device] = []
        self.states: dict[str, DeviceState] = {}
        self.memory: dict[str, dict[str, Any]] = {}
        self.sensors: list[Sensor] = []
        self._inv: dict[str, InventoryDevice] = {d.id: d for d in inventory.devices}
        self._dirty: set[str] = set()
        #: Called when availability changes (the climate service listens for sensors).
        self.on_sensors_changed: Callable[[], None] = lambda: None
        self.on_device_back: Callable[[Device], None] = lambda d: None
        self.on_hubs_changed: Callable[[], None] = lambda: None

    # ---- lookups --------------------------------------------------------------------------------
    def device(self, device_id: str) -> Device:
        for d in self.devices:
            if d.id == device_id:
                return d
        raise ApiError("not_found", f"No device {device_id}.")

    def find(self, device_id: str) -> Device | None:
        return next((d for d in self.devices if d.id == device_id), None)

    def state(self, device_id: str) -> DeviceState:
        return self.states[device_id]

    def adapter_for(self, device: Device) -> LightAdapter:
        inv = self._inv.get(device.id)
        name = inv.adapter if inv else "unavailable"
        return self.adapters.get(name) or self.adapters["unavailable"]

    def sensor_adapter(self, sensor: Sensor) -> LightAdapter:
        inv = next((s for s in self.inventory.sensors if s.id == sensor.id), None)
        name = inv.adapter if inv else "unavailable"
        return self.adapters.get(name) or self.adapters["unavailable"]

    def reachable(self, device: Device) -> bool:
        return self.adapter_for(device).device_reachable(device)

    def hubs(self) -> list[Hub]:
        out = []
        for h in self.inventory.hubs:
            adapter = self.adapters.get(h.adapter) or self.adapters["unavailable"]
            note = h.note or (
                "" if adapter.simulated else "Hardware support arrives in Phase 7; nothing is sent."
            )
            out.append(
                Hub(
                    id=h.id,
                    name=h.name,
                    transport=h.transport,
                    online=adapter.hub_online(h.id),
                    simulated=adapter.simulated,
                    note=note[:200],
                )
            )
        return out

    @property
    def any_simulated(self) -> bool:
        return any(d.simulated for d in self.devices) or any(s.simulated for s in self.sensors)

    # ---- loading --------------------------------------------------------------------------------
    async def load(self) -> None:
        rows = await self.db.fetchall("SELECT id, data FROM devices ORDER BY position")
        saved = {r["id"]: Device.model_validate_json(r["data"]) for r in rows}
        devices: list[Device] = []
        taken: set[str] = set()
        for inv in self.inventory.devices:
            d = self.inventory.to_device(inv)
            old = saved.get(d.id)
            if old is not None:
                d = d.model_copy(
                    update={"name": old.name, "location": old.location, "aliases": old.aliases}
                )
            if d.name.lower() in taken:
                d = d.model_copy(update={"name": f"{d.name[:34]} ({d.id})"[:40]})
            taken.add(d.name.lower())
            devices.append(d)
        removed = [i for i in saved if i not in {d.id for d in devices}]
        added = [d.id for d in devices if d.id not in saved]
        self.devices = devices
        await self._save_devices(removed)
        if saved and added:
            self.activity.write("info", "device", f"Added from the inventory: {', '.join(added)}.")
        if removed:
            self.activity.write(
                "warn", "device", f"Removed (no longer in the inventory): {', '.join(removed)}."
            )
        self.sensors = [self.inventory.to_sensor(s) for s in self.inventory.sensors]
        for i, s in enumerate(self.sensors):
            self.sensors[i] = s.model_copy(
                update={"online": self.sensor_adapter(s).sensor_online(s)}
            )
        await self._load_states()

    async def _load_states(self) -> None:
        rows = await self.db.fetchall("SELECT device_id, memory FROM device_state")
        saved: dict[str, dict[str, Any] | None] = {
            r["device_id"]: (json.loads(r["memory"]) if r["memory"] else None) for r in rows
        }
        now = iso_from_ms(self.clock.now_ms())
        for d in self.devices:
            online = self.reachable(d)
            inv = self._inv[d.id]
            if d.id in saved:
                # A restart: nothing about the light is assumed any more.
                self.states[d.id] = unknown_state(d.id, now, "restart", online)
                mem = saved[d.id]
                if mem:
                    self.memory[d.id] = mem
            else:
                sim = inv.simulation
                if inv.adapter == "simulated" and sim and sim.initial and not sim.unknownAtStart:
                    v = sim.initial
                    st = DeviceState.model_validate(
                        {
                            "deviceId": d.id,
                            "online": online,
                            "power": v.power,
                            "brightness": v.brightness,
                            "mode": v.mode,
                            "color": v.color.model_dump(),
                            "colorTemp": v.colorTemp,
                            "effect": v.effect,
                            "confidence": "confirmed" if d.feedback == "readback" else "assumed",
                            "source": "initial",
                            "updatedAt": now,
                            "pending": None,
                            "lastError": None,
                        }
                    )
                    self.states[d.id] = st
                    self.remember(st)
                else:
                    self.states[d.id] = unknown_state(d.id, now, "initial", online)
            self._dirty.add(d.id)
        await self.flush()

    # ---- state ----------------------------------------------------------------------------------
    def set_state(self, state: DeviceState, *, persist: bool = True) -> None:
        self.states[state.deviceId] = state
        if persist:
            self._dirty.add(state.deviceId)
        self.remember(state)
        self.bus.publish({"type": "state", "state": state.model_dump(mode="json")})

    def remember(self, state: DeviceState) -> None:
        """Keeps the last settings of a light that is on (All Lights On restores them)."""
        if state.power is not True or state.confidence == "unknown":
            return
        mem = {f: getattr(state, f) for f in MEMORY_FIELDS}
        if isinstance(mem["color"], Rgb):
            mem["color"] = mem["color"].model_dump()
        mem = {k: v for k, v in mem.items() if v is not None or k == "effect"}
        if mem != self.memory.get(state.deviceId):
            self.memory[state.deviceId] = mem
            self._dirty.add(state.deviceId)

    async def flush(self) -> None:
        if not self._dirty:
            return
        ids, self._dirty = self._dirty, set()
        rows = []
        for i in ids:
            st = self.states.get(i)
            if st is None:
                continue
            data = st.model_copy(update={"pending": None}).model_dump_json()
            mem = self.memory.get(i)
            rows.append((i, data, json.dumps(mem) if mem else None, st.updatedAt))
        await self.db.executemany(
            "INSERT INTO device_state (device_id, data, memory, updated_at) VALUES (?, ?, ?, ?) "
            "ON CONFLICT(device_id) DO UPDATE SET data = excluded.data, "
            "memory = excluded.memory, updated_at = excluded.updated_at",
            rows,
        )

    # ---- devices --------------------------------------------------------------------------------
    def replace_device(self, device: Device) -> None:
        self.devices = [device if d.id == device.id else d for d in self.devices]

    async def save_devices(self) -> None:
        await self._save_devices([])
        self.bus.publish(
            {"type": "devices", "devices": [d.model_dump(mode="json") for d in self.devices]}
        )

    async def _save_devices(self, removed: list[str]) -> None:
        rows = [(d.id, i, d.model_dump_json()) for i, d in enumerate(self.devices)]

        def job(conn: Any) -> None:
            for r in removed:
                conn.execute("DELETE FROM devices WHERE id = ?", (r,))
                conn.execute("DELETE FROM device_state WHERE device_id = ?", (r,))
            conn.executemany(
                "INSERT INTO devices (id, position, data) VALUES (?, ?, ?) "
                "ON CONFLICT(id) DO UPDATE SET position = excluded.position, data = excluded.data",
                rows,
            )

        await self.db.run(job)

    async def update_device(self, device_id: str, update: DeviceUpdate) -> Device:
        d = self.device(device_id)
        upd: dict[str, Any] = {}
        if update.name is not None:
            name = update.name.strip()
            if any(x.id != device_id and x.name.lower() == name.lower() for x in self.devices):
                raise ApiError("conflict", f"Another light is already called “{name}”.")
            upd["name"] = name
        if update.location is not None:
            upd["location"] = update.location[:40]
        if update.aliases is not None:
            upd["aliases"] = update.aliases[:8]
        nd = d.model_copy(update=upd)
        self.replace_device(nd)
        await self.save_devices()
        self.activity.write(
            "info", "device", f"{device_id} renamed or updated: {nd.name}.", device_id
        )
        return nd

    def set_group_ids(self, memberships: dict[str, list[str]]) -> None:
        self.devices = [
            d.model_copy(update={"groupIds": memberships.get(d.id, [])[:16]}) for d in self.devices
        ]

    # ---- availability ---------------------------------------------------------------------------
    def refresh_availability(self) -> None:
        """Re-reads hub and device availability from the adapters and publishes changes."""
        for d in self.devices:
            st = self.states[d.id]
            reachable = self.reachable(d)
            if st.online != reachable:
                upd: dict[str, Any] = {"online": reachable}
                if reachable:
                    upd["lastError"] = None
                self.set_state(st.model_copy(update=upd), persist=False)
                self.activity.write(
                    "info" if reachable else "warn",
                    "device",
                    f"{d.name} {'is back online' if reachable else 'went offline'}"
                    f"{' (simulated)' if d.simulated else ''}.",
                    d.id,
                    simulated=d.simulated,
                )
                if reachable:
                    self.on_device_back(d)
        changed = False
        sensors = []
        for s in self.sensors:
            online = self.sensor_adapter(s).sensor_online(s)
            changed = changed or online != s.online
            sensors.append(s.model_copy(update={"online": online}) if online != s.online else s)
        self.sensors = sensors
        if changed:
            self.bus.publish(
                {"type": "sensors", "sensors": [s.model_dump(mode="json") for s in self.sensors]}
            )
            self.on_sensors_changed()
        self.on_hubs_changed()
