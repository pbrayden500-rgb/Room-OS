"""Routine engine: runs on the server with no client, survives restarts and distrusts bad clocks."""

from __future__ import annotations

import asyncio
from typing import Any

import pytest

from roomos.config import AppConfig
from roomos.core.room_core import RoomCore
from roomos.models.contracts import ClimateReading, Routine

from .conftest import FakeTime, make_clock, restart
from .helpers import Events


def runs(core: RoomCore, routine_id: str = "routine-wake") -> list[tuple[str, str]]:
    return [(r.status, r.trigger) for r in core.routines.runs if r.routineId == routine_id]


async def test_runs_on_time_without_any_client(core: RoomCore, fake_time: FakeTime) -> None:
    assert core.bus.subscriber_count == 0  # no screen or phone is connected
    await core.routines.tick()
    assert runs(core) == []
    fake_time.advance(150)  # 07:00:30 on a Wednesday
    await core.routines.tick()
    assert runs(core) == [("ran", "schedule")]
    await core.commands.idle()
    # The Morning scene really ran.
    assert core.registry.state("L-04").power is True
    # The same occurrence never runs twice.
    fake_time.advance(60)
    await core.routines.tick()
    assert runs(core) == [("ran", "schedule")]


async def test_weekend_does_not_run(core: RoomCore, fake_time: FakeTime) -> None:
    fake_time.set_local("2026-12-12T06:59:00")  # Saturday
    core.routines.resume_from_now()
    fake_time.advance(120)
    await core.routines.tick()
    assert runs(core) == []


async def test_catch_up_after_restart(core: RoomCore, fake_time: FakeTime) -> None:
    await core.routines.tick()
    fake_time.advance(8 * 60)  # ROOM OS is down from 06:58 to 07:06
    nc = await restart(core, fake_time)
    try:
        await nc.routines.tick()
        assert runs(nc) == [("ran", "catch-up")]
        assert "late (catch-up)" in (nc.routines.runs[-1].reason or "")
        await nc.routines.tick()
        assert len(runs(nc)) == 1
    finally:
        await nc.stop()


async def test_missed_after_long_outage(core: RoomCore, fake_time: FakeTime) -> None:
    await core.routines.tick()
    fake_time.advance(3 * 3600)
    nc = await restart(core, fake_time)
    try:
        await nc.routines.tick()
        assert runs(nc) == [("missed", "schedule")]
        await nc.commands.idle()
        assert (
            nc.registry.state("L-04").power is None
        )  # nothing was replayed (unknown after restart)
    finally:
        await nc.stop()


async def test_no_rerun_after_restart(core: RoomCore, fake_time: FakeTime) -> None:
    fake_time.advance(150)
    await core.routines.tick()
    assert runs(core) == [("ran", "schedule")]
    fake_time.advance(60)
    nc = await restart(core, fake_time)
    try:
        await nc.routines.tick()
        assert runs(nc) == [("ran", "schedule")]  # loaded from the database, not run again
    finally:
        await nc.stop()


async def test_held_while_clock_untrusted_then_resume_without_catch_up(
    config: AppConfig, fake_time: FakeTime
) -> None:
    c = RoomCore(config, clock=make_clock(fake_time, "untrusted"))
    await c.start()
    try:
        ev = Events(c)
        assert c.system_status().routinesHeld is True
        fake_time.advance(5 * 60)  # 07:03: the wake-up time passes while the clock is untrusted
        await c.routines.tick()
        assert runs(c) == []
        assert any("held" in e["entry"]["message"] for e in ev.of("log"))
        status = c.set_clock(fake_time.wall() * 1000)
        assert (status.clock.trusted, status.clock.source) == (True, "manual")
        await c.routines.tick()
        assert runs(c) == []  # no catch-up for time spent untrusted
        assert ev.of("system")
    finally:
        await c.stop()


async def test_clock_going_backwards_never_reruns(core: RoomCore, fake_time: FakeTime) -> None:
    fake_time.advance(150)
    await core.routines.tick()
    fake_time.jump(-600)  # NTP correction sets the clock back to 06:50
    await core.routines.tick()
    fake_time.advance(700)
    await core.routines.tick()
    assert runs(core) == [("ran", "schedule")]


async def test_skip_next_is_used_once(core: RoomCore, fake_time: FakeTime) -> None:
    await core.library.update_routine_options("routine-wake", skipNext=True)
    fake_time.advance(150)
    await core.routines.tick()
    assert runs(core) == [("skipped", "schedule")]
    wake = next(r for r in core.library.routines if r.id == "routine-wake")
    assert wake.options.skipNext is False
    fake_time.advance(86_400)
    await core.routines.tick()
    assert runs(core) == [("skipped", "schedule"), ("ran", "schedule")]


async def test_paused_and_disabled(core: RoomCore, fake_time: FakeTime) -> None:
    await core.library.update_routine_options(
        "routine-wake", pausedUntil="2026-12-10T12:00:00.000Z"
    )
    fake_time.advance(150)
    await core.routines.tick()
    assert runs(core) == [("skipped", "schedule")]
    wake = next(r for r in core.library.routines if r.id == "routine-wake")
    await core.library.save_routine(wake.model_copy(update={"enabled": False}))
    fake_time.advance(86_400)
    await core.routines.tick()
    assert len(runs(core)) == 1


async def test_conditions_skip_the_run(core: RoomCore, fake_time: FakeTime) -> None:
    sunset = next(r for r in core.library.routines if r.id == "routine-sunset")
    await core.library.save_routine(sunset.model_copy(update={"enabled": True}))
    fake_time.set_local("2026-12-09T17:04:00")  # simulated sunset 17:20 − 15 min = 17:05
    core.routines.resume_from_now()
    fake_time.advance(90)
    await core.routines.tick()
    run = next(r for r in core.routines.runs if r.routineId == "routine-sunset")
    assert run.status == "skipped"
    assert "Some lights were already on" in (run.reason or "")


async def test_manual_run_ignores_conditions(core: RoomCore) -> None:
    run = await core.routines.run_now("routine-sunset")
    assert (run.status, run.trigger) == ("ran", "manual")
    # L-02 (toggle-only, state unknown) could not be sent; the run still counts as ran, with a note.
    assert "1 light(s) in the scene were not sent" in (run.reason or "")


def _sensor_routine() -> Routine:
    return Routine.model_validate(
        {
            "id": "routine-hot",
            "name": "Too warm",
            "enabled": True,
            "trigger": {"type": "sensor", "metric": "temperature", "op": "above", "value": 24},
            "conditions": [],
            "actions": [{"type": "device", "deviceId": "L-04", "patch": {"power": False}}],
            "options": {"catchUpMin": 10, "skipNext": False, "pausedUntil": None},
            "createdAt": "2026-12-09T00:00:00.000Z",
            "updatedAt": "2026-12-09T00:00:00.000Z",
        }
    )


def _reading(t: float, h: float = 45) -> ClimateReading:
    return ClimateReading(
        sensorId="S-01", at="2026-12-09T12:00:00.000Z", temperatureC=t, humidity=h, simulated=True
    )


async def test_sensor_trigger_fires_on_crossing_only(core: RoomCore) -> None:
    await core.library.save_routine(_sensor_routine())
    for t in (23.0, 23.5, 24.5, 25.0):
        core.routines.on_climate(_reading(t))
        await asyncio.sleep(0)
    await asyncio.gather(*core.routines._running)
    assert runs(core, "routine-hot") == [("ran", "sensor")]
    await core.commands.idle()
    assert core.registry.state("L-04").power is False


async def test_runs_persist_and_are_listed_newest_first(
    core: RoomCore, fake_time: FakeTime
) -> None:
    await core.routines.run_now("routine-lights-out")
    fake_time.advance(1)
    await core.routines.run_now("routine-wake")
    names = [r.routineId for r in core.routines.recent_runs(10)]
    assert names == ["routine-wake", "routine-lights-out"]
    nc = await restart(core, fake_time)
    try:
        assert [r.routineId for r in nc.routines.recent_runs(10)] == names
    finally:
        await nc.stop()


async def test_engine_loop_runs_by_itself(config: AppConfig, fake_time: FakeTime) -> None:
    """The background loop (not a test calling tick) runs a due routine."""
    from dataclasses import replace

    c = RoomCore(replace(config, run_background=True), clock=make_clock(fake_time))
    await c.start()
    try:
        fake_time.advance(150)
        c.routines.poke()
        for _ in range(100):
            await asyncio.sleep(0.01)
            if runs(c):
                break
        assert runs(c) == [("ran", "schedule")]
    finally:
        await c.stop()


async def test_routine_using_missing_scene_is_rejected(core: RoomCore) -> None:
    from roomos.core.errors import ApiError

    raw: dict[str, Any] = _sensor_routine().model_dump(mode="json")
    raw["actions"] = [{"type": "scene", "sceneId": "scene-nope"}]
    with pytest.raises(ApiError) as exc:
        await core.library.save_routine(Routine.model_validate(raw))
    assert exc.value.code == "invalid"
