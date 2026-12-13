"""Pure domain rules: capability normalisation, patch merging, drift detection and scheduling."""

from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from roomos.config import REPO_ROOT
from roomos.domain.inventory import load_inventory
from roomos.domain.lightlogic import (
    LightValues,
    PatchRejected,
    apply_to_state,
    differs,
    js_round,
    merge_patches,
    normalize_patch,
    stepped_values,
)
from roomos.domain.schedule import (
    SunTimes,
    conditions_met,
    due_routines,
    local_key,
    next_occurrence,
    occurrences_between,
    sensor_crossed,
)
from roomos.models.contracts import Capabilities, Condition, Device, Rgb, Routine, StatePatch
from roomos.services.registry import unknown_state

INV = load_inventory(REPO_ROOT / "config" / "inventory" / "simulated-bedroom.json")
NY = ZoneInfo("America/New_York")
SUN = SunTimes(sunrise="07:12", sunset="16:31")


def dev(device_id: str) -> Device:
    return INV.to_device(next(d for d in INV.devices if d.id == device_id))


def with_caps(device_id: str, **caps: object) -> Device:
    """A bedroom device given extra capabilities: the snapping rules still apply to lights whose
    remotes only offer preset colours or preset whites, even if none of the nine zones does."""
    d = dev(device_id)
    return d.model_copy(
        update={
            "capabilities": Capabilities.model_validate(
                {**d.capabilities.model_dump(exclude_none=True), **caps}
            )
        }
    )


PRESET_COLOURS = {
    "mode": "presets",
    "presets": [
        {"name": "Red", "rgb": {"r": 255, "g": 0, "b": 0}},
        {"name": "Amber", "rgb": {"r": 255, "g": 150, "b": 20}},
        {"name": "Blue", "rgb": {"r": 0, "g": 0, "b": 255}},
    ],
}
WHITE_PRESETS = {"mode": "presets", "minK": 3000, "maxK": 6000, "presets": [3000, 4000, 6000]}


def patch(**kw: object) -> StatePatch:
    return StatePatch.model_validate(kw)


def ms(text: str, tz: ZoneInfo = NY) -> float:
    return datetime.fromisoformat(text).replace(tzinfo=tz).timestamp() * 1000


def routine(trigger: dict[str, object], **options: object) -> Routine:
    return Routine.model_validate(
        {
            "id": "r1",
            "name": "Test",
            "enabled": True,
            "trigger": trigger,
            "conditions": [],
            "actions": [{"type": "allOff"}],
            "options": {"catchUpMin": 10, "skipNext": False, "pausedUntil": None, **options},
            "createdAt": "2026-12-01T00:00:00.000Z",
            "updatedAt": "2026-12-01T00:00:00.000Z",
        }
    )


# ---- js_round and steps ---------------------------------------------------------------------------
def test_js_round_matches_javascript() -> None:
    assert [js_round(x) for x in (0.5, 1.5, 2.5, -0.5, -1.5, 2.4999)] == [1, 2, 3, 0, -1, 2]


def test_stepped_values() -> None:
    assert stepped_values(20, 100, 5) == [20, 40, 60, 80, 100]
    assert stepped_values(10, 100, 10) == [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
    assert stepped_values(50, 50, 3) == [50]


# ---- normalize_patch ------------------------------------------------------------------------------
def test_brightness_snaps_to_remote_steps_and_implies_power() -> None:
    n = normalize_patch(dev("L05"), patch(brightness=47))
    assert n.patch.fields() == {"brightness": 40, "power": True}
    assert "rounded to 40%" in n.notes[0]


def test_brightness_is_clamped_to_device_range() -> None:
    assert normalize_patch(dev("L06"), patch(brightness=100)).patch.brightness == 100
    assert normalize_patch(dev("L04"), patch(brightness=1)).patch.brightness == 10


def test_preset_colour_snaps_to_nearest() -> None:
    n = normalize_patch(
        with_caps("L05", color=PRESET_COLOURS), patch(color={"r": 250, "g": 10, "b": 5})
    )
    assert n.patch.color == Rgb(r=255, g=0, b=0)
    assert "Red" in n.notes[0]


def test_rgb_colour_passes_through() -> None:
    n = normalize_patch(dev("L06"), patch(color={"r": 1, "g": 2, "b": 3}))
    assert n.patch.color == Rgb(r=1, g=2, b=3)
    assert n.notes == []


def test_white_presets_snap() -> None:
    n = normalize_patch(with_caps("L04", colorTemp=WHITE_PRESETS), patch(colorTemp=4800))
    assert n.patch.colorTemp == 4000


@pytest.mark.parametrize(
    ("device_id", "p", "code"),
    [
        ("L04", {"color": {"r": 1, "g": 2, "b": 3}}, "unsupported"),  # RF ceiling: brightness only
        ("L04", {"colorTemp": 4000}, "unsupported"),
        ("L05", {"colorTemp": 3000}, "unsupported"),  # IR accent: no white control
        ("L04", {"effect": "rainbow"}, "unsupported"),
        ("L06", {"effect": "nope"}, "unsupported"),
        ("L06", {"color": {"r": 1, "g": 2, "b": 3}, "colorTemp": 3000}, "invalid"),
    ],
)
def test_unsupported_and_invalid_patches(device_id: str, p: dict[str, object], code: str) -> None:
    with pytest.raises(PatchRejected) as exc:
        normalize_patch(dev(device_id), patch(**p))
    assert exc.value.error.code == code


def test_empty_patch_is_rejected_by_the_model() -> None:
    with pytest.raises(ValueError, match="must change something"):
        StatePatch.model_validate({})


def test_effect_null_clears_without_power() -> None:
    n = normalize_patch(dev("L06"), patch(effect=None))
    assert n.patch.fields() == {"effect": None}


# ---- merging and applying ---------------------------------------------------------------------------
def test_merge_newer_wins_and_colour_white_exclusive() -> None:
    m = merge_patches(patch(power=True, colorTemp=3000), patch(color={"r": 1, "g": 1, "b": 1}))
    assert m.fields() == {"power": True, "color": {"r": 1, "g": 1, "b": 1}}
    m2 = merge_patches(patch(brightness=10), patch(brightness=90, power=False))
    assert m2.fields() == {"brightness": 90, "power": False}


def test_apply_keeps_unknown_fields_unknown() -> None:
    st = unknown_state("L07", "2026-12-09T12:00:00.000Z", "initial", True)
    nxt = apply_to_state(st, patch(brightness=40))
    assert nxt.brightness == 40
    assert nxt.power is None
    assert nxt.color is None


def test_differs_tolerances() -> None:
    st = unknown_state("L06", "2026-12-09T12:00:00.000Z", "initial", True).model_copy(
        update={
            "power": True,
            "brightness": 50,
            "mode": "color",
            "color": Rgb(r=100, g=100, b=100),
            "confidence": "confirmed",
        }
    )
    v = LightValues(True, 51, "color", Rgb(r=104, g=100, b=100), 3000, None)
    assert not differs(st, v)
    assert differs(st, LightValues(True, 60, "color", Rgb(r=100, g=100, b=100), 3000, None))
    assert differs(st, LightValues(False, 50, "color", Rgb(r=100, g=100, b=100), 3000, None))
    off = st.model_copy(update={"power": False})
    assert not differs(off, LightValues(False, 5, "white", Rgb(r=0, g=0, b=0), 6000, None))


# ---- scheduling -------------------------------------------------------------------------------------
def test_occurrences_respect_days_and_local_time() -> None:
    r = routine({"type": "time", "time": "07:00", "days": [1, 2, 3, 4, 5]})
    # Friday 2026-12-11 to Tuesday 2026-12-15: Fri, Mon, Tue.
    occ = occurrences_between(r.trigger, ms("2026-12-11T00:00"), ms("2026-12-15T23:00"), SUN, NY)
    assert [local_key(t, NY) for t in occ] == [
        "2026-12-11T07:00",
        "2026-12-14T07:00",
        "2026-12-15T07:00",
    ]


def test_sun_trigger_offset() -> None:
    r = routine({"type": "sun", "event": "sunset", "offsetMin": -15, "days": [0, 1, 2, 3, 4, 5, 6]})
    occ = occurrences_between(r.trigger, ms("2026-12-09T00:00"), ms("2026-12-09T23:59"), SUN, NY)
    assert [local_key(t, NY) for t in occ] == ["2026-12-09T16:16"]


def test_due_on_time_catch_up_and_missed() -> None:
    r = routine({"type": "time", "time": "07:00", "days": [0, 1, 2, 3, 4, 5, 6]})
    t7 = ms("2026-12-09T07:00")
    on_time = due_routines([r], t7 - 30_000, t7 + 1000, True, SUN, [], NY)
    assert [(d.kind, d.reason) for d in on_time] == [("run", None)]
    late = due_routines([r], t7 - 30_000, t7 + 6 * 60_000, True, SUN, [], NY)
    assert late[0].kind == "catch-up"
    assert "6 min late" in (late[0].reason or "")
    missed = due_routines([r], t7 - 30_000, t7 + 3 * 3600_000, True, SUN, [], NY)
    assert [d.kind for d in missed] == ["missed"]


def test_due_ignores_ran_keys_and_untrusted_clock() -> None:
    r = routine({"type": "time", "time": "07:00", "days": [0, 1, 2, 3, 4, 5, 6]})
    t7 = ms("2026-12-09T07:00")
    assert due_routines([r], t7 - 1000, t7 + 1000, True, SUN, ["r1@2026-12-09T07:00"], NY) == []
    assert due_routines([r], t7 - 1000, t7 + 1000, False, SUN, [], NY) == []


def test_only_latest_missed_is_reported_over_many_days() -> None:
    r = routine({"type": "time", "time": "07:00", "days": [0, 1, 2, 3, 4, 5, 6]})
    due = due_routines([r], ms("2026-12-01T00:00"), ms("2026-12-09T12:00"), True, SUN, [], NY)
    assert [(d.kind, local_key(d.occurrence, NY)) for d in due] == [("missed", "2026-12-09T07:00")]


def test_skip_next_and_paused() -> None:
    t7 = ms("2026-12-09T07:00")
    skip = routine({"type": "time", "time": "07:00", "days": [3]}, skipNext=True)
    assert due_routines([skip], t7 - 1000, t7 + 1000, True, SUN, [], NY)[0].kind == "skipped"
    paused = routine(
        {"type": "time", "time": "07:00", "days": [3]}, pausedUntil="2026-12-10T00:00:00.000Z"
    )
    assert due_routines([paused], t7 - 1000, t7 + 1000, True, SUN, [], NY)[0].kind == "paused"


def test_dst_spring_forward_runs_once_shifted() -> None:
    # 2027-03-14 02:30 does not exist in New York.
    r = routine({"type": "time", "time": "02:30", "days": [0, 1, 2, 3, 4, 5, 6]})
    occ = occurrences_between(r.trigger, ms("2027-03-14T00:00"), ms("2027-03-14T05:00"), SUN, NY)
    assert len(occ) == 1
    assert local_key(occ[0], NY) == "2027-03-14T03:30"


def test_dst_fall_back_runs_once() -> None:
    # 2026-11-01 01:30 happens twice in New York.
    r = routine({"type": "time", "time": "01:30", "days": [0, 1, 2, 3, 4, 5, 6]})
    start = ms("2026-11-01T00:00")
    occ = occurrences_between(r.trigger, start, start + 5 * 3600_000, SUN, NY)
    assert len(occ) == 1


def test_next_occurrence() -> None:
    r = routine({"type": "time", "time": "23:30", "days": [0, 1, 2, 3, 4, 5, 6]})
    n = next_occurrence(r, ms("2026-12-09T23:31"), SUN, NY)
    assert n is not None
    assert local_key(n, NY) == "2026-12-10T23:30"
    disabled = r.model_copy(update={"enabled": False})
    assert next_occurrence(disabled, ms("2026-12-09T12:00"), SUN, NY) is None


def test_sensor_crossing() -> None:
    r = routine({"type": "sensor", "metric": "temperature", "op": "above", "value": 24})
    assert sensor_crossed(r.trigger, 23.9, 24.1)
    assert not sensor_crossed(r.trigger, 24.1, 24.5)  # already above: no new crossing
    assert not sensor_crossed(r.trigger, None, 30)
    below = routine({"type": "sensor", "metric": "humidity", "op": "below", "value": 40})
    assert sensor_crossed(below.trigger, 41, 39)


def _conds(raw: list[dict[str, object]]) -> list[Condition]:
    return (
        routine({"type": "time", "time": "07:00", "days": [1]})
        .model_copy(
            update={
                "conditions": Routine.model_validate(
                    {
                        **routine({"type": "time", "time": "07:00", "days": [1]}).model_dump(
                            mode="json"
                        ),
                        "conditions": raw,
                    }
                ).conditions
            }
        )
        .conditions
    )


def test_conditions() -> None:
    at = datetime(2026, 12, 9, 23, 0, tzinfo=NY)
    window = _conds([{"type": "timeWindow", "from": "22:00", "to": "06:00"}])
    assert conditions_met(window, at, False, None) == (True, None)
    ok, why = conditions_met(window, at.replace(hour=12), False, None)
    assert not ok
    assert "Outside" in (why or "")
    any_on = _conds([{"type": "anyLightOn", "value": False}])
    assert not conditions_met(any_on, at, True, None)[0]
    temp = _conds([{"type": "temperature", "op": "above", "value": 22}])
    assert conditions_met(temp, at, False, 23.0)[0]
    assert not conditions_met(temp, at, False, None)[0]
