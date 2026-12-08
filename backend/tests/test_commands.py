"""Command queues: lanes, superseding, confidence, failures, All Lights On and scenes."""

from __future__ import annotations

import asyncio
from typing import Any

import pytest

from roomos.adapters.base import DeviceCommand, SendReport
from roomos.core.errors import ApiError
from roomos.core.room_core import RoomCore
from roomos.services import commands as commands_mod

from .helpers import Events, send


async def test_initial_states_follow_feedback(core: RoomCore) -> None:
    st = core.registry.state
    assert st("L-03").confidence == "confirmed"  # Bluetooth strip reads back
    assert st("L-04").confidence == "assumed"  # RF is one-way
    assert st("L-02").confidence == "unknown"  # toggle-only IR light: unknown at start
    assert all(d.simulated for d in core.registry.devices)
    assert core.mode == "simulation"


async def test_one_way_light_ends_assumed(core: RoomCore) -> None:
    ev = Events(core)
    ack = send(core, "L-04", power=True, brightness=57)
    assert ack.status == "pending"
    pending = core.registry.state("L-04").pending
    assert pending is not None
    assert pending.stage == "queued"
    await core.commands.idle()
    r = ev.result(ack.commandId)
    assert r["status"] == "assumed"
    assert "cannot report back" in r["note"]
    s = core.registry.state("L-04")
    assert (s.power, s.brightness, s.confidence, s.pending) == (True, 60, "assumed", None)
    assert core.sim.truth["L-04"].brightness == 60  # the simulated light really changed


async def test_readback_light_is_confirmed_only_after_reading_back(core: RoomCore) -> None:
    ev = Events(core)
    ack = send(core, "L-03", brightness=33)
    await core.commands.idle()
    stages = [
        e["state"]["pending"]["stage"]
        for e in ev.of("state")
        if e["state"]["deviceId"] == "L-03" and e["state"]["pending"]
    ]
    assert stages == ["queued", "sending", "verifying"]
    assert ev.result(ack.commandId)["status"] == "confirmed"
    assert core.registry.state("L-03").confidence == "confirmed"


async def test_readback_failure_leaves_state_assumed(core: RoomCore) -> None:
    core.sim.set_fault("L-03", readback_fail_rate=1.0)
    ev = Events(core)
    ack = send(core, "L-03", brightness=70)
    await core.commands.idle()
    r = ev.result(ack.commandId)
    assert r["status"] == "assumed"
    assert "not confirmed" in r["note"]
    assert core.registry.state("L-03").confidence == "assumed"


async def test_newer_command_supersedes_queued_and_merges(core: RoomCore) -> None:
    ev = Events(core)
    a = send(core, "L-03", color={"r": 10, "g": 20, "b": 30})
    b = send(core, "L-03", brightness=80)
    await core.commands.idle()
    assert ev.result(a.commandId)["status"] == "superseded"
    assert ev.result(b.commandId)["status"] == "confirmed"
    s = core.registry.state("L-03")
    assert (s.brightness, s.color is not None and s.color.r) == (80, 10)


async def test_supersede_drops_conflicting_colour(core: RoomCore) -> None:
    send(core, "L-03", color={"r": 10, "g": 20, "b": 30})
    send(core, "L-03", colorTemp=4000)
    await core.commands.idle()
    s = core.registry.state("L-03")
    assert (s.mode, s.colorTemp) == ("white", 4000)


async def test_lanes_are_independent(core: RoomCore) -> None:
    """A stuck IR hub never delays the RF ceiling lights or the Bluetooth strip."""
    release = asyncio.Event()
    real_send = core.sim.send

    async def slow_ir(cmd: DeviceCommand) -> SendReport:
        if cmd.device.transport == "ir":
            await release.wait()
        return await real_send(cmd)

    core.sim.send = slow_ir  # type: ignore[method-assign]
    ev = Events(core)
    ir = send(core, "L-01", power=False)
    rf = send(core, "L-04", power=True)
    ble = send(core, "L-03", brightness=20)
    for _ in range(50):
        await asyncio.sleep(0)
        if ev.results(rf.commandId) and ev.results(ble.commandId):
            break
    assert ev.result(rf.commandId)["status"] == "assumed"
    assert ev.result(ble.commandId)["status"] == "confirmed"
    assert ev.results(ir.commandId) == []
    release.set()
    await core.commands.idle()
    assert ev.result(ir.commandId)["status"] == "assumed"
    assert sorted(core.commands.lanes) == ["ble:L-03", "ir:broadlink-rm4", "rf:rf-bridge"]


async def test_one_hub_sends_in_order(core: RoomCore) -> None:
    order: list[str] = []
    real_send = core.sim.send

    async def record(cmd: DeviceCommand) -> SendReport:
        order.append(cmd.device.id)
        return await real_send(cmd)

    core.sim.send = record  # type: ignore[method-assign]
    for d in ("L-04", "L-05", "L-06", "L-07"):
        send(core, d, power=True)
    await core.commands.idle()
    assert order == ["L-04", "L-05", "L-06", "L-07"]


async def test_concurrent_commands_from_many_sources(core: RoomCore) -> None:
    ev = Events(core)
    acks = []
    for i in range(30):
        source = ("panel", "scene", "routine")[i % 3]
        acks.append(
            send(core, ("L-03", "L-04", "L-01")[i % 3], source=source, brightness=20 + (i % 5) * 20)
        )
    await core.commands.idle()
    statuses = [ev.result(a.commandId)["status"] for a in acks]
    assert len(statuses) == 30  # every command has exactly one outcome
    assert set(statuses) <= {"assumed", "confirmed", "superseded"}
    for d in ("L-03", "L-04", "L-01"):
        assert core.registry.state(d).pending is None


async def test_lane_depth_limit(core: RoomCore, monkeypatch: pytest.MonkeyPatch) -> None:
    release = asyncio.Event()

    async def blocked(cmd: DeviceCommand) -> SendReport:
        await release.wait()
        return SendReport()

    core.sim.send = blocked  # type: ignore[method-assign]
    lane_depth = commands_mod.LANE_DEPTH
    send(core, "L-04", power=True)
    await asyncio.sleep(0)  # the lane takes the first command

    def flood() -> None:
        for _ in range(lane_depth + 5):
            for d in ("L-05", "L-06", "L-07", "L-04"):
                send(core, d, power=True)

    with pytest.raises(ApiError) as exc:
        flood()
    assert exc.value.code == "rate_limited"
    release.set()
    await core.commands.idle()


async def test_offline_device_fails_and_goes_offline(core: RoomCore) -> None:
    ev = Events(core)
    core.sim.set_fault("L-01", offline=True)
    assert core.registry.state("L-01").online is False  # availability published at once
    ack = send(core, "L-01", power=True)
    await core.commands.idle()
    r = ev.result(ack.commandId)
    assert (r["status"], r["error"]["code"]) == ("failed", "offline")
    s = core.registry.state("L-01")
    assert s.lastError is not None
    assert s.lastError.code == "offline"
    core.sim.clear_faults()
    s = core.registry.state("L-01")
    assert (s.online, s.lastError) == (True, None)


async def test_hub_offline(core: RoomCore) -> None:
    ev = Events(core)
    core.sim.set_hub_online("rf-bridge", False)
    hubs = {h.id: h.online for h in core.registry.hubs()}
    assert hubs["rf-bridge"] is False
    ack = send(core, "L-05", power=True)
    await core.commands.idle()
    assert ev.result(ack.commandId)["error"]["code"] == "hub_offline"
    assert core.registry.state("L-05").online is False


async def test_transport_timeout(core: RoomCore, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(commands_mod.TRANSPORT_TIMEOUT_S, "ble", 0.05)

    async def hang(cmd: DeviceCommand) -> SendReport:
        await asyncio.sleep(10)
        return SendReport()

    core.sim.send = hang  # type: ignore[method-assign]
    ev = Events(core)
    ack = send(core, "L-03", power=False)
    await core.commands.idle()
    r = ev.result(ack.commandId)
    assert (r["status"], r["error"]["code"]) == ("failed", "timeout")
    assert core.registry.state("L-03").pending is None


async def test_simulated_failure_is_a_timeout(core: RoomCore) -> None:
    core.sim.set_fault("L-04", failure_rate=1.0)
    ev = Events(core)
    ack = send(core, "L-04", power=True)
    await core.commands.idle()
    assert ev.result(ack.commandId)["error"]["code"] == "timeout"


async def test_toggle_light_with_unknown_state_is_refused(core: RoomCore) -> None:
    with pytest.raises(ApiError) as exc:
        send(core, "L-02", power=True)
    assert exc.value.code == "state_unknown"
    # Correcting the state ("Set state") makes the toggle usable; nothing is sent.
    from roomos.models.contracts import StateCorrection

    core.commands.correct_state("L-02", StateCorrection(power=False))
    assert core.sim.truth["L-02"].power is True  # unchanged: correction sends nothing
    assert core.registry.state("L-02").source == "correction"
    send(core, "L-02", power=False)  # believed off already: the toggle is not pressed
    await core.commands.idle()
    assert core.sim.truth["L-02"].power is True
    send(core, "L-02", power=True)
    await core.commands.idle()
    assert core.sim.truth["L-02"].power is False  # the toggle flipped the real light


async def test_correction_refused_for_readback_light(core: RoomCore) -> None:
    from roomos.models.contracts import StateCorrection

    with pytest.raises(ApiError) as exc:
        core.commands.correct_state("L-03", StateCorrection(power=True))
    assert exc.value.code == "invalid"


async def test_unsupported_and_unknown_device(core: RoomCore) -> None:
    with pytest.raises(ApiError) as exc:
        send(core, "L-04", color={"r": 1, "g": 2, "b": 3})
    assert exc.value.code == "unsupported"
    with pytest.raises(ApiError) as exc2:
        send(core, "L-99", power=True)
    assert exc2.value.code == "not_found"


async def test_all_on_restores_previous_settings(core: RoomCore) -> None:
    send(core, "L-03", brightness=25, color={"r": 30, "g": 50, "b": 200})
    send(core, "L-04", power=True, brightness=30, colorTemp=6000)
    await core.commands.idle()
    core.commands.set_all(False, "panel")
    await core.commands.idle()
    assert all(core.registry.state(d).power is False for d in ("L-03", "L-04"))
    ev = Events(core)
    acks = core.commands.set_all(True, "panel")
    await core.commands.idle()
    s3, s4 = core.registry.state("L-03"), core.registry.state("L-04")
    assert (s3.power, s3.brightness, s3.mode, s3.color and s3.color.b) == (True, 25, "color", 200)
    assert (s4.power, s4.brightness, s4.colorTemp) == (True, 30, 6000)
    assert core.sim.truth["L-04"].colorTemp == 6000
    assert len(acks) == 6  # L-02 (toggle, unknown) is skipped
    assert all(ev.result(a.commandId)["status"] in ("assumed", "confirmed") for a in acks)


async def test_all_on_sends_only_power_to_lights_already_on(core: RoomCore) -> None:
    assert core.registry.state("L-06").power is True
    assert core.commands.restore_patch(core.registry.device("L-06"))["power"] is True
    seen: list[dict[str, Any]] = []
    real_send = core.sim.send

    async def record(cmd: DeviceCommand) -> SendReport:
        seen.append({"id": cmd.device.id, **cmd.patch.fields()})
        return await real_send(cmd)

    core.sim.send = record  # type: ignore[method-assign]
    core.commands.set_all(True, "panel")
    await core.commands.idle()
    assert {"id": "L-06", "power": True} in seen


async def test_scene_activation_reports_each_light(core: RoomCore) -> None:
    ev = Events(core)
    act = await core.library.activate_scene("scene-movie", "panel")
    outcomes = {r.deviceId: r.outcome for r in act.results}
    assert outcomes["L-02"] == "failed"  # toggle-only with unknown state, as in the simulator
    assert sum(1 for o in outcomes.values() if o == "sent") == 6
    await core.commands.idle()
    s = core.registry.state("L-03")
    assert (s.brightness, s.color and s.color.b) == (25, 200)
    assert ev.of("scene.activated")
    movie = next(x for x in core.library.scenes if x.id == "scene-movie")
    assert movie.lastUsedAt is not None


async def test_scene_skips_offline_lights(core: RoomCore) -> None:
    core.sim.set_hub_online("rf-bridge", False)
    act = await core.library.activate_scene("scene-movie", "panel")
    skipped = [r.deviceId for r in act.results if r.outcome == "skipped"]
    assert skipped == ["L-04", "L-05", "L-06", "L-07"]
    await core.commands.idle()


async def test_drift_detected_by_readback(core: RoomCore) -> None:
    ev = Events(core)
    from roomos.models.contracts import StatePatch

    core.sim.physical_remote(core.registry.device("L-03"), StatePatch(brightness=90))
    await core.commands.poll_readback()
    assert core.registry.state("L-03").brightness == 90
    assert core.registry.state("L-03").source == "readback"
    assert any(e["entry"]["category"] == "drift" for e in ev.of("log"))


async def test_one_way_drift_is_not_visible(core: RoomCore) -> None:
    from roomos.models.contracts import StatePatch

    core.sim.physical_remote(core.registry.device("L-04"), StatePatch(power=True))
    await core.commands.poll_readback()
    assert core.registry.state("L-04").power is False  # ROOM OS cannot know: still assumed off
    assert core.registry.state("L-04").confidence == "assumed"


async def test_stop_fails_queued_commands(core: RoomCore) -> None:
    release = asyncio.Event()

    async def blocked(cmd: DeviceCommand) -> SendReport:
        await release.wait()
        return SendReport()

    core.sim.send = blocked  # type: ignore[method-assign]
    ev = Events(core)
    send(core, "L-04", power=True)
    await asyncio.sleep(0)
    queued = send(core, "L-05", power=True)
    await core.commands.stop()
    r = ev.result(queued.commandId)
    assert (r["status"], r["error"]["code"]) == ("failed", "offline")
    with pytest.raises(ApiError):
        send(core, "L-06", power=True)
