"""
Routine engine: runs scheduled, sun and sensor routines on the server, whether or not any screen
or phone is connected.

It sleeps until the next scheduled occurrence (at most 30 s, to notice clock-trust and settings
changes) rather than polling constantly. Handled occurrences are stored, so a restart neither
repeats a run nor forgets one: runs missed while ROOM OS was down are caught up within each
routine's window, and older ones are recorded as missed. Nothing time-based runs on an untrusted
clock; when trust returns, routines resume from that moment without catching up.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections import deque
from collections.abc import Callable
from typing import Any, Literal

from ..core.clock import ClockService
from ..core.db import Database
from ..core.errors import ApiError
from ..core.events import EventBus
from ..domain.schedule import (
    DueItem,
    SunTimes,
    conditions_met,
    due_routines,
    local_key,
    next_occurrence,
    sensor_crossed,
)
from ..models.contracts import (
    AllOnAction,
    ClimateReading,
    CommandRequest,
    DeviceRoutineAction,
    Routine,
    RoutineRun,
    SceneRoutineAction,
    SensorTrigger,
)
from ..timeutil import iso_from_ms, new_id
from .activity import ActivityLog
from .commands import CommandService
from .library import Library
from .registry import Registry
from .settings import SettingsStore

log = logging.getLogger("roomos.routines")

MAX_SLEEP_S = 30.0
RUNS_IN_MEMORY = 200
RUNS_IN_DB = 2000
TICK_PERSIST_MS = 5 * 60_000
KEY_RETENTION_MS = 9 * 86_400_000


class RoutineEngine:
    def __init__(
        self,
        db: Database,
        bus: EventBus,
        clock: ClockService,
        activity: ActivityLog,
        registry: Registry,
        commands: CommandService,
        library: Library,
        settings: SettingsStore,
        latest_climate: Callable[[], ClimateReading | None],
    ) -> None:
        self.db = db
        self.bus = bus
        self.clock = clock
        self.activity = activity
        self.registry = registry
        self.commands = commands
        self.library = library
        self.settings = settings
        self.latest_climate = latest_climate
        self.ran_keys: dict[str, float] = {}
        self.runs: deque[RoutineRun] = deque(maxlen=RUNS_IN_MEMORY)
        self.last_tick_ms = 0.0
        self._persisted_tick_ms = 0.0
        self.held_notified = False
        self.last_temp: float | None = None
        self.last_humidity: float | None = None
        self._wake = asyncio.Event()
        self._task: asyncio.Task[None] | None = None
        self._running: set[asyncio.Task[Any]] = set()
        #: Called when clock trust changes (the system service publishes a `system` event).
        self.on_clock_change: Callable[[], None] = lambda: None

    # ---- lifecycle ------------------------------------------------------------------------------
    async def load(self) -> None:
        now = self.clock.now_ms()
        await self.db.execute("DELETE FROM sched_keys WHERE at_ms < ?", (now - KEY_RETENTION_MS,))
        self.ran_keys = {
            r["key"]: float(r["at_ms"])
            for r in await self.db.fetchall("SELECT key, at_ms FROM sched_keys")
        }
        rows = await self.db.fetchall(
            "SELECT data FROM routine_runs ORDER BY at_ms DESC LIMIT ?", (RUNS_IN_MEMORY,)
        )
        for row in reversed(rows):
            self.runs.append(RoutineRun.model_validate_json(row["data"]))
        saved = await self.db.get_meta("sched.lastTick")
        self.last_tick_ms = float(saved) if saved else now
        self._persisted_tick_ms = self.last_tick_ms

    def start(self) -> None:
        self._task = asyncio.create_task(self._loop(), name="routine-engine")

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task
        for t in list(self._running):
            t.cancel()
        await asyncio.gather(*self._running, return_exceptions=True)
        await self._persist_tick(force=True)

    def poke(self) -> None:
        """Re-plans the schedule now (routines, settings or the clock changed)."""
        self._wake.set()

    def resume_from_now(self) -> None:
        """After the clock is set or becomes trusted: no catch-up for the gap."""
        self.last_tick_ms = self.clock.now_ms()
        self.poke()

    async def _loop(self) -> None:
        while True:
            try:
                await self.tick()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("routine tick failed", extra={"event": "routines.tick_error"})
            self._wake.clear()
            # asyncio.timeout: wait_for can swallow a shutdown cancellation on Python 3.11.
            with contextlib.suppress(TimeoutError):
                async with asyncio.timeout(self._sleep_s()):
                    await self._wake.wait()

    def _sleep_s(self) -> float:
        now = self.clock.now_ms()
        nxt = [
            t
            for r in self.library.routines
            if (t := next_occurrence(r, now, self._sun(), self.clock.tz)) is not None
        ]
        if not nxt or not self.clock.state.trusted:
            return MAX_SLEEP_S
        return max(0.05, min(MAX_SLEEP_S, (min(nxt) - now) / 1000 + 0.05))

    def _sun(self) -> SunTimes:
        s = self.settings.settings.sun
        return SunTimes(sunrise=s.sunrise, sunset=s.sunset)

    # ---- scheduling -----------------------------------------------------------------------------
    async def tick(self) -> None:
        was_trusted = self.clock.state.trusted
        if self.clock.refresh():
            self.on_clock_change()
            if self.clock.state.trusted and not was_trusted:
                self.activity.write(
                    "info",
                    "system",
                    "Clock trusted again. Time-based routines resume without catch-up.",
                )
                self.last_tick_ms = self.clock.now_ms()
        now = self.clock.now_ms()
        if not self.clock.state.trusted:
            self.last_tick_ms = now
            if not self.held_notified:
                self.held_notified = True
                self.activity.write(
                    "warn", "routine", "Time-based routines are held: the clock is not trusted."
                )
            return
        self.held_notified = False
        if now < self.last_tick_ms:  # the clock went backwards: never re-run anything
            self.last_tick_ms = now
            await self._persist_tick(force=True)
            return
        due = due_routines(
            self.library.routines,
            self.last_tick_ms,
            now,
            True,
            self._sun(),
            self.ran_keys.keys(),
            self.clock.tz,
        )
        self.last_tick_ms = now
        for item in due:
            await self._handle_due(item)
        await self._persist_tick(force=bool(due))

    async def _persist_tick(self, force: bool = False) -> None:
        if force or self.last_tick_ms - self._persisted_tick_ms >= TICK_PERSIST_MS:
            await self.db.set_meta("sched.lastTick", str(int(self.last_tick_ms)))
            self._persisted_tick_ms = self.last_tick_ms

    async def _mark(self, key: str) -> None:
        now = self.clock.now_ms()
        self.ran_keys[key] = now
        await self.db.execute(
            "INSERT OR REPLACE INTO sched_keys (key, at_ms) VALUES (?, ?)", (key, int(now))
        )

    async def _handle_due(self, item: DueItem) -> None:
        await self._mark(item.key)
        r = item.routine
        trigger = "catch-up" if item.kind == "catch-up" else "schedule"
        if item.kind == "missed":
            await self._record(r, "missed", trigger, item.occurrence, item.reason)
            return
        if item.kind in ("skipped", "paused"):
            if item.kind == "skipped":
                await self.library.update_routine_options(r.id, skipNext=False)
            await self._record(r, "skipped", trigger, item.occurrence, item.reason)
            return
        await self.perform(r, trigger, item.occurrence, item.reason)

    # ---- running --------------------------------------------------------------------------------
    async def run_now(self, routine_id: str) -> RoutineRun:
        r = next((x for x in self.library.routines if x.id == routine_id), None)
        if r is None:
            raise ApiError("not_found", "Routine not found.")
        return await self.perform(r, "manual", None, None)

    async def perform(
        self, r: Routine, trigger: str, scheduled_for: float | None, reason: str | None
    ) -> RoutineRun:
        if trigger != "manual":
            reading = self.latest_climate()
            any_on = any(s.power is True for s in self.registry.states.values())
            ok, why = conditions_met(
                r.conditions,
                self.clock.local(self.clock.now_ms()),
                any_on,
                reading.temperatureC if reading else None,
            )
            if not ok:
                return await self._record(
                    r, "skipped", trigger, scheduled_for, f"Conditions not met: {why}"
                )
        problems: list[str] = []
        failed_actions = 0
        for a in r.actions:
            try:
                if isinstance(a, SceneRoutineAction):
                    act = await self.library.activate_scene(a.sceneId, "routine")
                    n = sum(1 for x in act.results if x.outcome != "sent")
                    if n:
                        problems.append(f"{n} light(s) in the scene were not sent")
                    if n and n == len(act.results):
                        failed_actions += 1
                elif isinstance(a, DeviceRoutineAction):
                    self.commands.send(
                        CommandRequest(deviceId=a.deviceId, patch=a.patch, source="routine")
                    )
                else:
                    self.commands.set_all(isinstance(a, AllOnAction), "routine")
            except ApiError as exc:
                problems.append(exc.message)
                failed_actions += 1
        # "failed" only when no action did anything; a partly sent scene still ran (with a note).
        status = "failed" if r.actions and failed_actions == len(r.actions) else "ran"
        text = " ".join(x for x in (reason, "; ".join(problems) or None) if x) or None
        return await self._record(r, status, trigger, scheduled_for, text)

    async def _record(
        self,
        r: Routine,
        status: str,
        trigger: str,
        scheduled_for: float | None,
        reason: str | None,
    ) -> RoutineRun:
        now = self.clock.now_ms()
        run = RoutineRun.model_validate(
            {
                "id": new_id("run"),
                "routineId": r.id,
                "routineName": r.name,
                "at": iso_from_ms(now),
                "scheduledFor": iso_from_ms(scheduled_for) if scheduled_for is not None else None,
                "status": status,
                "trigger": trigger,
                "reason": reason[:240] if reason else None,
            }
        )
        self.runs.append(run)
        await self.db.execute(
            "INSERT INTO routine_runs (id, at_ms, data) VALUES (?, ?, ?)",
            (run.id, int(now), run.model_dump_json()),
        )
        self.bus.publish({"type": "routine.run", "run": run.model_dump(mode="json")})
        level: Literal["info", "warn", "error"] = (
            "error" if status == "failed" else "info" if status == "ran" else "warn"
        )
        self.activity.write(
            level, "routine", f"“{run.routineName}”: {status}{f' — {reason}' if reason else ''}"
        )
        return run

    def recent_runs(self, limit: int) -> list[RoutineRun]:
        n = max(1, min(RUNS_IN_MEMORY, limit))
        return list(reversed(list(self.runs)[-n:]))

    async def prune(self) -> None:
        await self.db.execute(
            "DELETE FROM routine_runs WHERE rowid NOT IN "
            "(SELECT rowid FROM routine_runs ORDER BY at_ms DESC LIMIT ?)",
            (RUNS_IN_DB,),
        )
        cutoff = self.clock.now_ms() - KEY_RETENTION_MS
        self.ran_keys = {k: v for k, v in self.ran_keys.items() if v >= cutoff}
        await self.db.execute("DELETE FROM sched_keys WHERE at_ms < ?", (int(cutoff),))

    # ---- sensor triggers ------------------------------------------------------------------------
    def on_climate(self, reading: ClimateReading) -> None:
        for r in self.library.routines:
            if not r.enabled or not isinstance(r.trigger, SensorTrigger):
                continue
            temp = r.trigger.metric == "temperature"
            prev = self.last_temp if temp else self.last_humidity
            curr = reading.temperatureC if temp else reading.humidity
            if sensor_crossed(r.trigger, prev, curr):
                key = f"{r.id}@sensor@{local_key(self.clock.now_ms(), self.clock.tz)}"
                t = asyncio.create_task(self._sensor_run(r, key))
                self._running.add(t)
                t.add_done_callback(self._running.discard)
        self.last_temp = reading.temperatureC
        self.last_humidity = reading.humidity

    async def _sensor_run(self, r: Routine, key: str) -> None:
        if key in self.ran_keys:
            return
        await self._mark(key)
        await self.perform(r, "sensor", None, None)
