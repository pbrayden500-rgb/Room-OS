"""
Randomized state-machine tests for the command pipeline (property-style, seeded and repeatable).

Each run drives the core with a random mix of commands built from each light's capabilities,
scene activations and All Lights On/Off, sometimes waiting for the lanes to drain and sometimes
piling commands up so they supersede each other. After everything settles, invariants that must
hold for any sequence are checked. No faults are injected here, so the simulated lights do exactly
what they are told; fault handling has its own tests in test_commands.py.
"""

from __future__ import annotations

import random
from typing import Any

import pytest

from roomos.core.errors import ApiError
from roomos.core.room_core import RoomCore
from roomos.domain.lightlogic import differs, stepped_values
from roomos.models.contracts import Device

from .helpers import Events, send

SEEDS = range(12)
STEPS = 80
FINAL = {"confirmed", "assumed", "failed", "superseded"}
#: Refusals a valid request can still get: a toggle-only light whose state is unknown.
ALLOWED_REFUSALS = {"state_unknown"}


def random_patch(rng: random.Random, d: Device) -> dict[str, Any]:
    caps = d.capabilities
    choices: list[dict[str, Any]] = [{"power": rng.random() < 0.6}]
    if caps.brightness:
        b = caps.brightness
        choices.append({"brightness": rng.randint(b.min, b.max)})
    if caps.color:
        c = caps.color
        if c.mode == "presets" and c.presets:
            rgb = rng.choice(c.presets).rgb.model_dump()
        else:
            rgb = {k: rng.randint(0, 255) for k in ("r", "g", "b")}
        choices.append({"color": rgb})
    if caps.colorTemp:
        t = caps.colorTemp
        kelvin = (
            rng.choice(t.presets)
            if t.mode == "presets" and t.presets
            else rng.randint(t.minK, t.maxK)
        )
        choices.append({"colorTemp": kelvin})
    if caps.effects:
        choices.append({"effect": rng.choice(caps.effects.list).id})
    patch = rng.choice(choices)
    if rng.random() < 0.3 and caps.brightness and "power" not in patch:
        patch["power"] = True
    return patch


def check_bounds(d: Device, s: Any) -> None:
    caps = d.capabilities
    if s.brightness is not None and caps.brightness:
        b = caps.brightness
        assert b.min <= s.brightness <= b.max or not s.power, (d.id, s.brightness)
        if b.mode == "stepped" and b.steps:
            assert s.brightness in stepped_values(b.min, b.max, b.steps), (d.id, s.brightness)
    t = caps.colorTemp
    if s.colorTemp is not None and t and t.mode == "presets" and t.presets:
        assert s.colorTemp in t.presets, (d.id, s.colorTemp)


@pytest.mark.parametrize("seed", SEEDS)
async def test_random_command_sequences_keep_the_invariants(core: RoomCore, seed: int) -> None:
    rng = random.Random(seed)
    ev = Events(core)
    devices = core.registry.devices
    scene_ids = [s.id for s in core.library.scenes]
    acks: list[str] = []
    refusals: list[str] = []

    for _ in range(STEPS):
        roll = rng.random()
        try:
            if roll < 0.75:
                d = rng.choice(devices)
                acks.append(send(core, d.id, **random_patch(rng, d)).commandId)
            elif roll < 0.85:
                await core.library.activate_scene(rng.choice(scene_ids), "panel")
            elif roll < 0.92:
                acks += [a.commandId for a in core.commands.set_all(rng.random() < 0.5, "master")]
            else:
                await core.commands.idle()
        except ApiError as e:
            refusals.append(e.code)
        if rng.random() < 0.2:
            await core.commands.idle()
    await core.commands.idle()

    assert set(refusals) <= ALLOWED_REFUSALS, refusals
    # Every accepted command ends exactly once, with a final status.
    for cid in acks:
        result = ev.result(cid)
        assert result["status"] in FINAL, result
    for d in devices:
        s = core.registry.state(d.id)
        truth = core.sim.truth[d.id]
        # Nothing is left in flight.
        assert s.pending is None, d.id
        # One-way lights are never "confirmed"; with no faults, read-back lights always are.
        if d.feedback == "none":
            assert s.confidence in {"assumed", "unknown"}, (d.id, s.confidence)
        else:
            assert s.confidence == "confirmed", (d.id, s.confidence)
        # What ROOM OS believes matches the light, unless it honestly says it does not know.
        if s.confidence != "unknown":
            assert not differs(s, truth), (d.id, s, truth)
        check_bounds(d, s)
