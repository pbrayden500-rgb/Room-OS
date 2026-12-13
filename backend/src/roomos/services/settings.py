"""Settings and the room manifest (with its last five versions), persisted in SQLite."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..core.clock import ClockService
from ..core.db import Database
from ..core.errors import ApiError
from ..core.events import EventBus
from ..models.contracts import RoomVersionInfo, Settings
from ..models.room import RoomManifest
from ..timeutil import iso_from_ms
from .activity import ActivityLog
from .registry import Registry

#: Product defaults (owner decisions 2026-12-08: Fahrenheit and 12-hour time by default).
DEFAULT_SETTINGS: dict[str, Any] = {
    "homeName": "Bedroom",
    "display": {
        "brightness": 70,
        "sleepAfterWallSec": 120,
        "sleepAfterBatterySec": 30,
        "dimBeforeSleep": True,
        "dimLevel": 20,
        "ambientClock": True,
        "ambientMinutes": 1,
        "nightDim": {"enabled": True, "from": "22:00", "to": "07:00", "level": 30},
    },
    "units": {"temperature": "F", "clock": "12h"},
    "sun": {"sunrise": "07:15", "sunset": "17:20", "source": "simulated"},
}

ROOM_VERSIONS_KEPT = 5

#: Settings keys from earlier versions, dropped when stored settings or a backup are read:
#: the assistant (removed 2026-12-08) and the PIN on the panel (removed 2026-12-09).
RETIRED_SETTINGS_KEYS = frozenset({"assistant", "pinOnPanel"})


def without_retired_keys(raw: Any) -> Any:
    if isinstance(raw, dict):
        return {k: v for k, v in raw.items() if k not in RETIRED_SETTINGS_KEYS}
    return raw


class SettingsStore:
    def __init__(
        self,
        db: Database,
        bus: EventBus,
        clock: ClockService,
        activity: ActivityLog,
        registry: Registry,
        room_path: Path,
    ) -> None:
        self.db = db
        self.bus = bus
        self.clock = clock
        self.activity = activity
        self.registry = registry
        self.room_path = room_path
        self.settings = Settings.model_validate(DEFAULT_SETTINGS)
        self.room: RoomManifest | None = None
        self.room_versions: list[RoomManifest] = []

    async def load(self) -> None:
        row = await self.db.fetchone("SELECT data FROM settings WHERE id = 1")
        if row is None:
            await self._save_settings()
        else:
            stored = json.loads(row["data"])
            self.settings = Settings.model_validate(without_retired_keys(stored))
            if isinstance(stored, dict) and RETIRED_SETTINGS_KEYS & stored.keys():
                await self._save_settings()
        rows = await self.db.fetchall("SELECT data FROM room_versions ORDER BY n")
        manifests = [RoomManifest.model_validate_json(r["data"]) for r in rows]
        if manifests:
            self.room = manifests[-1]
            self.room_versions = manifests[:-1]
            await self._adopt_lighting_package()
        else:
            self.room = self._initial_room()
            await self._save_room_row(self.room)

    async def _adopt_lighting_package(self) -> None:
        """
        A room saved before the bedroom visualization (no lighting package, Phase 4 light ids)
        is replaced by the configured room when that one has a lighting package. The old layout
        stays in the version history.
        """
        if self.current_room.lighting is not None:
            return
        try:
            configured = self._initial_room()
        except RuntimeError:
            return
        if configured.lighting is None:
            return
        await self.save_room(configured, by="room package")
        self.activity.write(
            "info",
            "system",
            "Room view switched to the bedroom package; the previous layout is in the history.",
        )

    def _initial_room(self) -> RoomManifest:
        try:
            raw = json.loads(self.room_path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            raise RuntimeError(f"Room package manifest unreadable: {self.room_path}") from exc
        return RoomManifest.model_validate(raw)

    # ---- settings -------------------------------------------------------------------------------
    async def _save_settings(self) -> None:
        await self.db.execute(
            "INSERT INTO settings (id, data) VALUES (1, ?) "
            "ON CONFLICT(id) DO UPDATE SET data = excluded.data",
            (self.settings.model_dump_json(),),
        )

    async def save_settings(self, settings: Settings) -> Settings:
        self.settings = settings
        await self._save_settings()
        self.bus.publish({"type": "settings", "settings": settings.model_dump(mode="json")})
        return settings

    # ---- room -----------------------------------------------------------------------------------
    @property
    def current_room(self) -> RoomManifest:
        assert self.room is not None
        return self.room

    def _check_devices(self, m: RoomManifest) -> None:
        unknown = sorted(i for i in m.device_ids() if self.registry.find(i) is None)
        if unknown:
            raise ApiError(
                "invalid", f"The room layout refers to unknown lights: {', '.join(unknown)}."
            )

    async def save_room(self, room: RoomManifest, by: str = "owner") -> RoomManifest:
        self._check_devices(room)
        current = self.current_room
        data = room.model_dump(mode="json", by_alias=True)
        data["version"] = {
            "n": current.version.n + 1,
            "savedAt": iso_from_ms(self.clock.now_ms()),
            "by": by[:40],
        }
        nxt = RoomManifest.model_validate(data)
        self.room_versions = [*self.room_versions, current][-ROOM_VERSIONS_KEPT:]
        self.room = nxt
        await self._save_room_row(nxt)
        self.bus.publish({"type": "room", "room": nxt.model_dump(mode="json", by_alias=True)})
        self.activity.write("info", "system", f"Room layout saved (version {nxt.version.n}).")
        return nxt

    async def _save_room_row(self, m: RoomManifest) -> None:
        keep_from = m.version.n - ROOM_VERSIONS_KEPT

        def job(conn: Any) -> None:
            conn.execute(
                "INSERT OR REPLACE INTO room_versions (n, data) VALUES (?, ?)",
                (m.version.n, m.model_dump_json(by_alias=True)),
            )
            conn.execute("DELETE FROM room_versions WHERE n < ?", (keep_from,))

        await self.db.run(job)

    def versions(self) -> list[RoomVersionInfo]:
        return [
            RoomVersionInfo(n=r.version.n, savedAt=r.version.savedAt, by=r.version.by)
            for r in [self.current_room, *reversed(self.room_versions)]
        ]

    async def restore_room(self, n: int) -> RoomManifest:
        v = next((r for r in self.room_versions if r.version.n == n), None)
        if v is None:
            raise ApiError("not_found", f"Version {n} is not available.")
        return await self.save_room(v)
