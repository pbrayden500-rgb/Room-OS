"""
Routine scheduling rules (pure functions, no timers). Port of `frontend/src/sim/scheduler.ts`.

- Time- and sun-based routines never run while the clock is untrusted.
- A run missed by at most `catchUpMin` minutes (restart, clock jump) runs once, marked catch-up;
  older ones are recorded as missed, never replayed.
- Each scheduled occurrence runs at most once (keys survive restarts).
- Days use local time in an IANA zone. A time skipped by a daylight-saving jump runs once, shifted
  forward; a time repeated in autumn runs once (the first).
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta, tzinfo
from typing import Literal

from ..models.contracts import (
    AnyLightOnCondition,
    Condition,
    Routine,
    SensorTrigger,
    SunTrigger,
    TemperatureCondition,
    TimeTrigger,
    TimeWindowCondition,
    Trigger,
)
from ..timeutil import ms_from_iso
from .lightlogic import js_round

TICK_SLACK_MS = 90_000
DAY_MS = 86_400_000
MAX_LOOKBACK_DAYS = 8

DueKind = Literal["run", "catch-up", "missed", "skipped", "paused"]


@dataclass(frozen=True)
class SunTimes:
    sunrise: str
    sunset: str


@dataclass(frozen=True)
class DueItem:
    routine: Routine
    occurrence: float
    key: str
    kind: DueKind
    reason: str | None


def parse_hhmm(s: str) -> tuple[int, int]:
    h, m = s.split(":")
    return int(h), int(m)


def local_key(ms: float, tz: tzinfo) -> str:
    return datetime.fromtimestamp(ms / 1000, tz=tz).strftime("%Y-%m-%dT%H:%M")


def js_weekday(d: datetime) -> int:
    """0 = Sunday, as in JavaScript and the contract."""
    return (d.weekday() + 1) % 7


def _time_of_day(trigger: Trigger, sun: SunTimes) -> tuple[int, int] | None:
    if isinstance(trigger, TimeTrigger):
        return parse_hhmm(trigger.time)
    if isinstance(trigger, SunTrigger):
        h, m = parse_hhmm(sun.sunrise if trigger.event == "sunrise" else sun.sunset)
        total = min(23 * 60 + 59, max(0, h * 60 + m + trigger.offsetMin))
        return total // 60, total % 60
    return None


def _local_ms(y: int, mo: int, d: int, h: int, mi: int, tz: tzinfo) -> float:
    # fold=0: an autumn-repeated time resolves to its first instance; a spring-skipped time
    # resolves with the offset before the change, i.e. shifted forward (as JavaScript does).
    return datetime(y, mo, d, h, mi, tzinfo=tz).timestamp() * 1000


def occurrences_between(
    trigger: Trigger, start_ms: float, end_ms: float, sun: SunTimes, tz: tzinfo
) -> list[float]:
    """Scheduled occurrences in (start_ms, end_ms]."""
    if not isinstance(trigger, TimeTrigger | SunTrigger):
        return []
    tod = _time_of_day(trigger, sun)
    if tod is None:
        return []
    out: list[float] = []
    first = datetime.fromtimestamp(start_ms / 1000, tz=tz).date()
    for i in range(MAX_LOOKBACK_DAYS + 2):
        day = first + timedelta(days=i)
        if _local_ms(day.year, day.month, day.day, 0, 0, tz) > end_ms:
            break
        if (day.weekday() + 1) % 7 not in trigger.days:
            continue
        t = _local_ms(day.year, day.month, day.day, tod[0], tod[1], tz)
        if start_ms < t <= end_ms:
            out.append(t)
    return out


def due_routines(
    routines: Sequence[Routine],
    from_ms: float,
    to_ms: float,
    clock_trusted: bool,
    sun: SunTimes,
    ran_keys: Iterable[str],
    tz: tzinfo,
) -> list[DueItem]:
    ran = set(ran_keys)
    if not clock_trusted or to_ms <= from_ms:
        return []
    start = max(from_ms, to_ms - MAX_LOOKBACK_DAYS * DAY_MS)
    due: list[DueItem] = []
    for r in routines:
        if not r.enabled:
            continue
        latest_missed: DueItem | None = None
        skip_used = False
        for t in occurrences_between(r.trigger, start, to_ms, sun, tz):
            key = f"{r.id}@{local_key(t, tz)}"
            if key in ran:
                continue
            age = to_ms - t
            if age > r.options.catchUpMin * 60_000 + TICK_SLACK_MS:
                latest_missed = DueItem(
                    r,
                    t,
                    key,
                    "missed",
                    f"Missed by {js_round(age / 60_000)} min "
                    f"(catch-up window {r.options.catchUpMin} min).",
                )
                continue
            kind: DueKind = "catch-up" if age > TICK_SLACK_MS else "run"
            reason = (
                f"Ran {js_round(age / 60_000)} min late (catch-up)." if kind == "catch-up" else None
            )
            if r.options.pausedUntil and ms_from_iso(r.options.pausedUntil) > t:
                kind, reason = "paused", "Paused by the owner."
            elif r.options.skipNext and not skip_used:
                kind, reason = "skipped", "Skipped once by the owner."
                skip_used = True
            due.append(DueItem(r, t, key, kind, reason))
        if latest_missed is not None:
            due.append(latest_missed)
    return sorted(due, key=lambda d: d.occurrence)


def next_occurrence(r: Routine, now_ms: float, sun: SunTimes, tz: tzinfo) -> float | None:
    if not r.enabled:
        return None
    occ = occurrences_between(r.trigger, now_ms, now_ms + 8 * DAY_MS, sun, tz)
    return occ[0] if occ else None


def sensor_crossed(trigger: Trigger, prev: float | None, curr: float) -> bool:
    if not isinstance(trigger, SensorTrigger) or prev is None:
        return False
    if trigger.op == "above":
        return prev <= trigger.value < curr
    return prev >= trigger.value > curr


def conditions_met(
    conditions: Sequence[Condition],
    now_local: datetime,
    any_light_on: bool,
    temperature_c: float | None,
) -> tuple[bool, str | None]:
    for c in conditions:
        if isinstance(c, TimeWindowCondition):
            m = now_local.hour * 60 + now_local.minute
            fh, fm = parse_hhmm(c.from_)
            th, tm = parse_hhmm(c.to)
            lo, hi = fh * 60 + fm, th * 60 + tm
            inside = lo <= m < hi if lo <= hi else (m >= lo or m < hi)
            if not inside:
                return False, f"Outside {c.from_}–{c.to}."
        elif isinstance(c, AnyLightOnCondition):
            if any_light_on != c.value:
                return False, ("No lights were on." if c.value else "Some lights were already on.")
        elif isinstance(c, TemperatureCondition):
            if temperature_c is None:
                return False, "No temperature reading."
            ok = temperature_c > c.value if c.op == "above" else temperature_c < c.value
            if not ok:
                return False, f"Temperature not {c.op} {_num(c.value)} °C."
    return True, None


def _num(v: float) -> str:
    return str(int(v)) if float(v).is_integer() else str(v)
