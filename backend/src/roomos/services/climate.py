"""
Climate readings: a live reading every minute (published to clients) and a stored point every
10 minutes, kept 31 days (about 4,500 rows per sensor). History queries average the stored points
into 10-minute, 1-hour or 3-hour buckets (about 145–240 points per chart).

Simulated sensors are back-filled with their deterministic readings on first start, so charts are
not empty in development. Every simulated reading is labelled `simulated: true`.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import Callable

from ..adapters.simulated import SimulatedAdapter
from ..core.clock import ClockService
from ..core.db import Database
from ..core.events import EventBus
from ..domain.lightlogic import js_round
from ..models.contracts import ClimateReading, Sensor
from ..timeutil import iso_from_ms
from .registry import Registry

log = logging.getLogger("roomos.climate")

STORE_EVERY_S = 600
RETENTION_S = 31 * 86_400


class ClimateService:
    def __init__(
        self,
        db: Database,
        bus: EventBus,
        clock: ClockService,
        registry: Registry,
        interval_s: float = 60.0,
    ) -> None:
        self.db = db
        self.bus = bus
        self.clock = clock
        self.registry = registry
        self.interval_s = interval_s
        self.latest: ClimateReading | None = None
        self.on_reading: Callable[[ClimateReading], None] = lambda r: None
        self._task: asyncio.Task[None] | None = None
        self._last_bucket: int | None = None

    def sensor(self) -> Sensor | None:
        return next((s for s in self.registry.sensors if "temperature" in s.metrics), None)

    def current(self) -> ClimateReading | None:
        s = self.sensor()
        if s is None or not s.online or self.latest is None:
            return None
        return self.latest

    async def backfill(self) -> None:
        """Fills the last 31 days of 10-minute points for simulated sensors (first start only)."""
        for s in self.registry.sensors:
            adapter = self.registry.sensor_adapter(s)
            if not isinstance(adapter, SimulatedAdapter):
                continue
            row = await self.db.fetchone(
                "SELECT COUNT(*) AS n FROM climate WHERE sensor_id = ?", (s.id,)
            )
            if row is not None and int(row["n"]) > 0:
                continue
            now_s = int(self.clock.now_ms() // 1000)
            start = (now_s - RETENTION_S) // STORE_EVERY_S * STORE_EVERY_S
            rows = []
            for t in range(start, now_s, STORE_EVERY_S):
                v = adapter.climate_at(t * 1000)
                rows.append((s.id, t, v.temperature_c, v.humidity, 1))
            await self.db.executemany(
                "INSERT OR IGNORE INTO climate (sensor_id, at_s, temperature_c, humidity, simulated) "
                "VALUES (?, ?, ?, ?, ?)",
                rows,
            )

    def start(self) -> None:
        self._task = asyncio.create_task(self._loop(), name="climate")

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task

    async def _loop(self) -> None:
        while True:
            try:
                await self.read_now()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("climate reading failed", extra={"event": "climate.error"})
            await asyncio.sleep(self.interval_s)

    async def read_now(self) -> ClimateReading | None:
        s = self.sensor()
        if s is None:
            return None
        values = await self.registry.sensor_adapter(s).read_climate(s) if s.online else None
        if values is None:
            if self.latest is not None:
                self.latest = None
                self.bus.publish({"type": "climate", "reading": None})
            return None
        now = self.clock.now_ms()
        reading = ClimateReading(
            sensorId=s.id,
            at=iso_from_ms(now),
            temperatureC=values.temperature_c,
            humidity=values.humidity,
            simulated=s.simulated,
        )
        self.latest = reading
        self.bus.publish({"type": "climate", "reading": reading.model_dump(mode="json")})
        bucket = int(now // 1000) // STORE_EVERY_S
        if bucket != self._last_bucket and self.clock.state.trusted:
            self._last_bucket = bucket
            await self.db.execute(
                "INSERT OR REPLACE INTO climate (sensor_id, at_s, temperature_c, humidity, simulated) "
                "VALUES (?, ?, ?, ?, ?)",
                (
                    s.id,
                    bucket * STORE_EVERY_S,
                    values.temperature_c,
                    values.humidity,
                    int(s.simulated),
                ),
            )
        self.on_reading(reading)
        return reading

    def sensors_changed(self) -> None:
        """A sensor went on- or offline: publish a reading (or null) without waiting a minute."""
        asyncio.get_running_loop().create_task(self.read_now())

    async def history(self, hours: float) -> list[ClimateReading]:
        h = max(1.0, min(24.0 * 30, float(hours)))
        step_min = 10 if h <= 24 else 60 if h <= 24 * 7 else 180
        s = self.sensor()
        if s is None:
            return []
        now_s = self.clock.now_ms() / 1000
        step = step_min * 60
        start = now_s - h * 3600
        rows = await self.db.fetchall(
            "SELECT (at_s / ?) * ? AS bucket, AVG(temperature_c) AS t, AVG(humidity) AS h, "
            "MAX(simulated) AS sim FROM climate WHERE sensor_id = ? AND at_s > ? AND at_s <= ? "
            "GROUP BY bucket ORDER BY bucket",
            (step, step, s.id, int(start), int(now_s)),
        )
        return [
            ClimateReading(
                sensorId=s.id,
                at=iso_from_ms(int(r["bucket"]) * 1000),
                temperatureC=js_round(float(r["t"]) * 10) / 10,
                humidity=float(js_round(float(r["h"]))),
                simulated=bool(r["sim"]),
            )
            for r in rows
        ]

    async def prune(self) -> None:
        cutoff = int(self.clock.now_ms() / 1000) - RETENTION_S
        await self.db.execute("DELETE FROM climate WHERE at_s < ?", (cutoff,))
