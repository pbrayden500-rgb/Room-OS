"""
The owner-facing activity log (Diagnostics → Log): commands, scenes, routines, security and system
events in plain words. Kept in memory for fast reads and in SQLite for restarts, with bounded
retention so the database never grows without limit.
"""

from __future__ import annotations

import json
import logging
from collections import deque
from typing import Literal

from ..core.clock import ClockService
from ..core.db import Database
from ..core.events import EventBus
from ..models.contracts import LogCategory, LogEntry
from ..timeutil import iso_from_ms, new_id

log = logging.getLogger("roomos.activity")

MEMORY_LIMIT = 300
#: Rows kept in the database (about months of normal use).
DB_LIMIT = 5000

Level = Literal["info", "warn", "error"]


class ActivityLog:
    def __init__(self, db: Database, bus: EventBus, clock: ClockService) -> None:
        self.db = db
        self.bus = bus
        self.clock = clock
        self.entries: deque[LogEntry] = deque(maxlen=MEMORY_LIMIT)
        self._pending: list[tuple[str, int, str]] = []

    async def load(self) -> None:
        rows = await self.db.fetchall(
            "SELECT data FROM event_log ORDER BY at_ms DESC, rowid DESC LIMIT ?", (MEMORY_LIMIT,)
        )
        for row in reversed(rows):
            try:
                self.entries.append(LogEntry.model_validate_json(row["data"]))
            except ValueError:
                continue

    def write(
        self,
        level: Level,
        category: LogCategory,
        message: str,
        device_id: str | None = None,
        *,
        simulated: bool | None = None,
    ) -> LogEntry:
        now = self.clock.now_ms()
        entry = LogEntry(
            id=new_id("log"),
            at=iso_from_ms(now),
            level=level,
            category=category,
            message=message[:240],
            deviceId=device_id,
        )
        self.entries.append(entry)
        data = entry.model_dump(mode="json")
        self._pending.append((entry.id, int(now), json.dumps(data)))
        self.bus.publish({"type": "log", "entry": data})
        extra: dict[str, object] = {"event": f"activity.{category}", "device_id": device_id}
        if simulated is not None:
            extra["simulated"] = simulated
        log.log(
            logging.ERROR
            if level == "error"
            else logging.WARNING
            if level == "warn"
            else logging.INFO,
            message,
            extra=extra,
        )
        return entry

    def recent(self, limit: int) -> list[LogEntry]:
        n = max(1, min(MEMORY_LIMIT, limit))
        return list(reversed(list(self.entries)[-n:]))

    async def flush(self) -> None:
        if not self._pending:
            return
        rows, self._pending = self._pending, []
        await self.db.executemany(
            "INSERT OR IGNORE INTO event_log (id, at_ms, data) VALUES (?, ?, ?)", rows
        )

    async def prune(self) -> None:
        await self.db.execute(
            "DELETE FROM event_log WHERE rowid NOT IN "
            "(SELECT rowid FROM event_log ORDER BY at_ms DESC LIMIT ?)",
            (DB_LIMIT,),
        )

    def clear_memory(self) -> None:
        self.entries.clear()
        self._pending.clear()
