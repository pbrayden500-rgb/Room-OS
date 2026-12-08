"""
ROOM OS time and whether it can be trusted.

Time-based routines never run on an untrusted clock (docs/POWER_MANAGEMENT_UI.md §7, AD-11). Trust
comes from one of:

- `ntp`: systemd-timesyncd reports synchronisation. `[ASSUMPTION]` it creates
  /run/systemd/timesync/synchronized once synchronised (systemd ≥ 239); `[NEEDS-TEST]` on the Pi.
- `rtc`: the Pi 5's battery-backed real-time clock holds a plausible time close to the system
  clock, so routines keep working with no internet. `[NEEDS-TEST]`: needs the RTC battery fitted.
- `manual`: the owner set the time (applied as an offset; the OS clock is not changed in Phase 5).
- `host`: development machines; the host clock is assumed correct.

A time earlier than the build floor is never trusted (a Pi without a battery boots in the past).
"""

from __future__ import annotations

import contextlib
import logging
import os
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, tzinfo
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

from ..config import ClockTrustMode

log = logging.getLogger("roomos.clock")

ClockSource = Literal["ntp", "rtc", "manual", "host", "none"]

#: Nothing before this instant is a plausible "now" for this build (2026-12-01T00:00:00Z).
TIME_FLOOR_MS = 1_796_083_200_000
TIMESYNC_FLAG = Path("/run/systemd/timesync/synchronized")
RTC_EPOCH = Path("/sys/class/rtc/rtc0/since_epoch")
RTC_MAX_SKEW_S = 120


@dataclass
class ClockState:
    trusted: bool
    source: ClockSource
    offset_ms: int


class ClockService:
    def __init__(
        self,
        mode: ClockTrustMode,
        timezone: str = "",
        wall: Callable[[], float] = time.time,
        monotonic: Callable[[], float] = time.monotonic,
    ) -> None:
        self.mode = mode
        self._wall = wall
        self.monotonic = monotonic
        self.tz: tzinfo = ZoneInfo(timezone) if timezone else system_zone()
        self.offset_ms = 0
        self.manual = False
        self.state = ClockState(trusted=False, source="none", offset_ms=0)
        self.refresh()

    def now_ms(self) -> float:
        return self._wall() * 1000 + self.offset_ms

    def local(self, ms: float) -> datetime:
        """A timestamp as an aware local datetime (the configured zone or the host's)."""
        return datetime.fromtimestamp(ms / 1000, tz=self.tz)

    def set_manual(self, target_ms: float) -> None:
        self.offset_ms = round(target_ms - self._wall() * 1000)
        self.manual = True
        self.refresh()

    def refresh(self) -> bool:
        """Re-evaluates trust. Returns True when trust or source changed."""
        before = (self.state.trusted, self.state.source)
        trusted, source = self._evaluate()
        self.state = ClockState(trusted=trusted, source=source, offset_ms=self.offset_ms)
        changed = before != (trusted, source)
        if changed:
            log.info(
                "clock trust changed",
                extra={"event": "clock.trust", "trusted": trusted, "source": source},
            )
        return changed

    def _evaluate(self) -> tuple[bool, ClockSource]:
        if self.manual:
            return (self.now_ms() >= TIME_FLOOR_MS, "manual")
        now = self.now_ms()
        if now < TIME_FLOOR_MS:
            return (False, "none")
        if self.mode == "host":
            return (True, "host")
        if self.mode == "untrusted":
            return (False, "none")
        if _exists(TIMESYNC_FLAG):
            return (True, "ntp")
        rtc = _read_int(RTC_EPOCH)
        if (
            rtc is not None
            and rtc * 1000 >= TIME_FLOOR_MS
            and abs(rtc - now / 1000) <= RTC_MAX_SKEW_S
        ):
            return (True, "rtc")
        return (False, "none")

    def force(self, trusted: bool, source: ClockSource) -> None:
        """Tests only: sets trust directly."""
        self.mode = "host" if trusted else "untrusted"
        self.manual = source == "manual"
        self.state = ClockState(trusted=trusted, source=source, offset_ms=self.offset_ms)


def system_zone() -> tzinfo:
    """The host's IANA time zone (so daylight-saving changes are handled), or its fixed offset."""
    candidates: list[str] = []
    if os.environ.get("TZ"):
        candidates.append(os.environ["TZ"].lstrip(":"))
    try:
        link = os.readlink("/etc/localtime")
        if "zoneinfo/" in link:
            candidates.append(link.split("zoneinfo/", 1)[1])
    except OSError:
        pass
    with contextlib.suppress(OSError):
        candidates.append(Path("/etc/timezone").read_text().strip())
    for name in candidates:
        try:
            return ZoneInfo(name)
        except (ValueError, OSError):
            continue
    local = datetime.now().astimezone().tzinfo
    return local if local is not None else ZoneInfo("UTC")


def _exists(path: Path) -> bool:
    try:
        return path.exists()
    except OSError:
        return False


def _read_int(path: Path) -> int | None:
    try:
        return int(path.read_text().strip())
    except (OSError, ValueError):
        return None
