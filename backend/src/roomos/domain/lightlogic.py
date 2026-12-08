"""
Pure light-state rules shared by every adapter: capability checks, snapping requested values to
what a device can actually do, and applying patches to believed state or simulated values.

Port of `frontend/src/sim/lightLogic.ts`; the two must agree (tests check the same cases).
"""

from __future__ import annotations

import math
from dataclasses import dataclass, replace
from typing import Any

from ..models.contracts import ApiErrorBody, Device, DeviceState, Rgb, StatePatch


def js_round(x: float) -> int:
    """JavaScript's Math.round (halves round up), unlike Python's banker's rounding."""
    return math.floor(x + 0.5)


def color_distance(a: Rgb, b: Rgb) -> float:
    """Weighted Euclidean ("redmean") approximation of perceived difference."""
    rm = (a.r + b.r) / 2
    dr, dg, db = a.r - b.r, a.g - b.g, a.b - b.b
    return math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db)


@dataclass(frozen=True)
class LightValues:
    """Physical values of a light (the simulator's truth; never shown as confirmed by itself)."""

    power: bool
    brightness: int
    mode: str
    color: Rgb
    colorTemp: int
    effect: str | None

    def state_fields(self) -> dict[str, Any]:
        return {
            "power": self.power,
            "brightness": self.brightness,
            "mode": self.mode,
            "color": self.color.model_copy(),
            "colorTemp": self.colorTemp,
            "effect": self.effect,
        }


@dataclass(frozen=True)
class Normalized:
    patch: StatePatch
    notes: list[str]


class PatchRejected(Exception):
    def __init__(self, error: ApiErrorBody) -> None:
        super().__init__(error.message)
        self.error = error


def _unsupported(message: str) -> PatchRejected:
    return PatchRejected(ApiErrorBody(code="unsupported", message=message[:240]))


def stepped_values(lo: int, hi: int, steps: int) -> list[int]:
    if steps <= 1 or hi <= lo:
        return [hi]
    return [js_round(lo + (hi - lo) * i / (steps - 1)) for i in range(steps)]


def _nearest(values: list[int], v: int) -> int:
    best = values[0]
    for x in values:
        if abs(x - v) < abs(best - v):
            best = x
    return best


def normalize_patch(device: Device, patch: StatePatch) -> Normalized:
    """
    Validates a patch against the device's capabilities and snaps values to what it supports.
    Setting brightness, colour, white or an effect implies power on. Raises PatchRejected.
    """
    caps = device.capabilities
    given = patch.model_fields_set
    out: dict[str, Any] = {}
    notes: list[str] = []

    if patch.color is not None and patch.colorTemp is not None:
        raise PatchRejected(
            ApiErrorBody(code="invalid", message="Choose a colour or a white, not both.")
        )

    if patch.brightness is not None:
        b = caps.brightness
        if b is None:
            raise _unsupported(f"{device.name} has no brightness control.")
        v = min(b.max, max(b.min, patch.brightness))
        if b.mode == "stepped":
            steps = b.steps or 5
            snapped = _nearest(stepped_values(b.min, b.max, steps), v)
            if snapped != v:
                notes.append(f"Brightness rounded to {snapped}% (remote has {steps} steps).")
            v = snapped
        out["brightness"] = v

    if patch.color is not None:
        c = caps.color
        if c is None:
            raise _unsupported(f"{device.name} cannot show colours.")
        if c.mode == "presets":
            presets = c.presets or []
            if not presets:
                raise _unsupported(f"{device.name} has no colour presets.")
            target = patch.color
            best = presets[0]
            for p in presets:
                if color_distance(p.rgb, target) < color_distance(best.rgb, target):
                    best = p
            if color_distance(best.rgb, target) > 1:
                notes.append(f"Colour set to the nearest remote colour: {best.name}.")
            out["color"] = best.rgb.model_dump()
        else:
            out["color"] = patch.color.model_dump()

    if patch.colorTemp is not None:
        t = caps.colorTemp
        if t is None:
            raise _unsupported(f"{device.name} has no white-temperature control.")
        k = min(t.maxK, max(t.minK, patch.colorTemp))
        if t.mode == "presets":
            presets_k = list(t.presets) if t.presets else [t.minK, t.maxK]
            snapped_k = _nearest(presets_k, k)
            if snapped_k != k:
                notes.append(f"White set to the nearest preset: {snapped_k} K.")
            k = snapped_k
        out["colorTemp"] = k

    if "effect" in given:
        if patch.effect is None:
            out["effect"] = None
        else:
            effects = caps.effects.list if caps.effects else []
            match = next((e for e in effects if e.id == patch.effect), None)
            if match is None:
                raise _unsupported(f"{device.name} does not support that effect.")
            out["effect"] = match.id

    implied = (
        "brightness" in out
        or "color" in out
        or "colorTemp" in out
        or ("effect" in out and out["effect"] is not None)
    )
    if patch.power is not None:
        out["power"] = patch.power
    elif implied:
        out["power"] = True

    if not out:
        raise PatchRejected(ApiErrorBody(code="invalid", message="Nothing to change."))
    return Normalized(patch=StatePatch.model_validate(out), notes=notes)


def merge_patches(older: StatePatch, newer: StatePatch) -> StatePatch:
    merged = {**older.fields(), **newer.fields()}
    # A colour and a white cannot both apply: the newer choice wins.
    if "color" in newer.model_fields_set:
        merged.pop("colorTemp", None)
    if "colorTemp" in newer.model_fields_set:
        merged.pop("color", None)
    return StatePatch.model_validate(merged)


def apply_to_values(v: LightValues, patch: StatePatch) -> LightValues:
    nxt = v
    if patch.power is not None:
        nxt = replace(nxt, power=patch.power)
    if patch.brightness is not None:
        nxt = replace(nxt, brightness=patch.brightness)
    if patch.color is not None:
        nxt = replace(nxt, color=patch.color.model_copy(), mode="color", effect=None)
    if patch.colorTemp is not None:
        nxt = replace(nxt, colorTemp=patch.colorTemp, mode="white", effect=None)
    if "effect" in patch.model_fields_set:
        if patch.effect is None:
            nxt = replace(nxt, effect=None, mode="color" if nxt.mode == "effect" else nxt.mode)
        else:
            nxt = replace(nxt, effect=patch.effect, mode="effect")
    return nxt


def apply_to_state(s: DeviceState, patch: StatePatch) -> DeviceState:
    """Applies a patch to believed state, keeping unknown fields unknown."""
    upd: dict[str, Any] = {}
    if patch.power is not None:
        upd["power"] = patch.power
    if patch.brightness is not None:
        upd["brightness"] = patch.brightness
    if patch.color is not None:
        upd.update(color=patch.color.model_copy(), mode="color", effect=None)
    if patch.colorTemp is not None:
        upd.update(colorTemp=patch.colorTemp, mode="white", effect=None)
    if "effect" in patch.model_fields_set:
        if patch.effect is None:
            upd["effect"] = None
            mode = upd.get("mode", s.mode)
            if mode == "effect":
                color = upd.get("color", s.color)
                upd["mode"] = "color" if color is not None else "white"
        else:
            upd.update(effect=patch.effect, mode="effect")
    return s.model_copy(update=upd)


def differs(s: DeviceState, v: LightValues) -> bool:
    """True when believed state and physical values disagree (read-back drift detection)."""
    if s.power is None or s.power != v.power:
        return True
    if not v.power:
        return False
    if s.brightness is not None and abs(s.brightness - v.brightness) > 2:
        return True
    if s.mode is not None and s.mode != v.mode:
        return True
    if v.mode == "color" and s.color is not None and color_distance(s.color, v.color) > 12:
        return True
    if v.mode == "white" and s.colorTemp is not None and abs(s.colorTemp - v.colorTemp) > 100:
        return True
    return v.mode == "effect" and s.effect != v.effect
