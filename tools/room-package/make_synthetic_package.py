#!/usr/bin/env python3
"""Generate the SYNTHETIC room lighting package used by tests and the hosted preview.

It has the same format as the owner's private Dashboard package (RGBE 4x3 atlas, hit masks,
display lookup, dashboard.json), so the WebGL compositor, hit testing, markers and the poster view
can be tested without any bedroom pixels. Everything here is abstract: a flat isometric box, round
glows and three plain rectangles for posters. Positions are invented. The display lookup is a
simple Reinhard curve with the sRGB transfer function, NOT Blender's AgX.

    python3 tools/room-package/make_synthetic_package.py            # writes the files below

Writes frontend/public/room/synthetic/ (committed) and the expected images for the browser
accuracy test, frontend/e2e/fixtures/synthetic-reference/ (committed). Needs numpy (development
machines only; the Pi never runs this).
"""

from __future__ import annotations

import json
import struct
import sys
import zlib
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend" / "public" / "room" / "synthetic"
REF = ROOT / "frontend" / "e2e" / "fixtures" / "synthetic-reference"
ZONES = [f"L{i:02d}" for i in range(1, 10)]
MULTI = ["L05", "L06", "L07", "L08", "L09"]
SIZES = (240, 480)
LUT_N, LUT_LO, LUT_HI = 64, -12.5, 7.0
BG = (0.06, 0.06, 0.06)
DEFAULT_COLOR = {
    "L01": [1.0, 0.81, 0.62],
    "L02": [1.0, 0.81, 0.62],
    "L03": [1.0, 0.81, 0.62],
    "L04": [1.0, 0.81, 0.62],
    "L05": [0.97, 0.98, 1.0],
    "L06": [1.0, 0.75, 0.5],
    "L07": [1.0, 0.7, 0.42],
    "L08": [1.0, 0.7, 0.42],
    "L09": [1.0, 0.7, 0.42],
}
NAMES = {
    "L01": "Entrance ceiling light",
    "L02": "Suspended desk light",
    "L03": "Suspended aquarium light",
    "L04": "Middle ceiling light",
    "L05": "Monitor LED bars",
    "L06": "Under-bed LED strip",
    "L07": "Right poster light",
    "L08": "Middle poster light",
    "L09": "Left poster light",
}

# --- PNG ------------------------------------------------------------------------------------------


def write_png(path: Path, rgba: np.ndarray) -> None:
    """8-bit RGBA PNG, no colour profile (the renderer reads raw values)."""
    h, w = rgba.shape[:2]
    raw = b"".join(b"\x00" + rgba[y].astype(np.uint8).tobytes() for y in range(h))

    def chunk(kind: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
        )

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


# --- scene ----------------------------------------------------------------------------------------


def grid(s: int) -> tuple[np.ndarray, np.ndarray]:
    y, x = np.mgrid[0:s, 0:s].astype(np.float64)
    return (x + 0.5) / s, (y + 0.5) / s


def glow(x: np.ndarray, y: np.ndarray, cx: float, cy: float, r: float) -> np.ndarray:
    g = np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r))
    return np.where(g < 0.01, 0.0, np.round(g * 64) / 64)  # finite, banded: keeps the PNGs small


def main_iso(s: int) -> tuple[np.ndarray, dict[str, np.ndarray], np.ndarray, np.ndarray]:
    """Alpha, linear passes per layer, hit ids, ceiling overlay (RGBA 8-bit)."""
    x, y = grid(s)
    # an isometric box: a hexagon-like silhouette with a floor and two back walls
    inside = (np.abs(x - 0.5) * 0.58 + np.abs(y - 0.52) * 1.0 < 0.42) & (y > 0.12) & (y < 0.9)
    alpha = inside.astype(np.float64)
    floor = inside & (y > 0.5 - 0.55 * np.abs(x - 0.5))
    wall_l = inside & ~floor & (x < 0.5)
    wall_r = inside & ~floor & (x >= 0.5)
    amb = np.zeros((s, s, 3))
    amb[floor] = (0.030, 0.028, 0.026)
    amb[wall_l] = (0.020, 0.020, 0.022)
    amb[wall_r] = (0.014, 0.014, 0.016)
    passes = {"Ambient": amb}
    spots = {  # zone: (cx, cy, radius, strength)
        "L01": (0.30, 0.47, 0.10, 1.4),
        "L02": (0.72, 0.40, 0.09, 1.6),
        "L03": (0.40, 0.30, 0.08, 1.2),
        "L04": (0.53, 0.37, 0.12, 1.8),
        "L05": (0.80, 0.44, 0.06, 2.2),
        "L06": (0.37, 0.61, 0.10, 1.6),
        "L07": (0.20, 0.42, 0.06, 0.8),
        "L08": (0.18, 0.47, 0.06, 0.8),
        "L09": (0.16, 0.52, 0.06, 0.8),
    }
    for z, (cx, cy, r, k) in spots.items():
        tint = np.array([1.0, 1.0, 1.0]) if z in MULTI else np.array(DEFAULT_COLOR[z])
        passes[z] = (glow(x, y, cx, cy, r) * k * alpha)[..., None] * tint
    hits = np.zeros((s, s), np.uint8)
    for z in ("L05", "L06"):  # the "fixtures" you tap in this view
        cx, cy, r, _ = spots[z]
        hits[((x - cx) ** 2 + (y - cy) ** 2 < (r * 0.9) ** 2) & inside] = ZONES.index(z) + 1
    ceiling = np.zeros((s, s, 4))
    band = inside & (np.abs(y - 0.2 - 0.0 * x) < 0.015)
    ceiling[band] = (200, 200, 210, 60)
    return alpha, passes, hits, ceiling


POSTERS = {"L09": 0.19, "L08": 0.5, "L07": 0.81}


def poster_wall(s: int) -> tuple[np.ndarray, dict[str, np.ndarray], np.ndarray, None]:
    x, y = grid(s)
    alpha = (y > 0.06).astype(np.float64)
    amb = np.zeros((s, s, 3))
    amb[...] = (0.045, 0.042, 0.038)
    frames = np.zeros((s, s), bool)
    for cx in POSTERS.values():
        frames |= (np.abs(x - cx) < 0.1) & (np.abs(y - 0.5) < 0.15)
    amb[frames] = (0.012, 0.012, 0.014)
    amb[y <= 0.1] = (0.01, 0.01, 0.012)
    passes = {"Ambient": amb * alpha[..., None]}
    for z in ZONES:
        if z in POSTERS:
            g = glow(x, y, POSTERS[z], 0.42, 0.09) * 2.0
        elif z == "L01":
            g = glow(x, y, 0.43, 0.08, 0.25) * 1.2
        else:  # out of view, still a faint contribution
            g = glow(x, y, 0.5, 1.0, 0.25) * 0.15
        tint = np.array([1.0, 1.0, 1.0]) if z in MULTI else np.array(DEFAULT_COLOR[z])
        passes[z] = (g * alpha)[..., None] * tint
    hits = np.zeros((s, s), np.uint8)
    for z, cx in POSTERS.items():
        hits[(np.abs(x - cx) < 0.1) & (np.abs(y - 0.45) < 0.2)] = ZONES.index(z) + 1
    hits[((x - 0.43) ** 2 + (y - 0.07) ** 2 < 0.03**2)] = ZONES.index("L01") + 1
    return alpha, passes, hits, None


# --- encoding -------------------------------------------------------------------------------------


def rgbe(v: np.ndarray) -> np.ndarray:
    m = v.max(axis=-1)
    out = np.zeros((*v.shape[:-1], 4), np.uint8)
    ok = m > 1e-30
    e = np.floor(np.log2(np.where(ok, m, 1.0))) + 1
    scale = np.where(ok, 256.0 / np.exp2(e), 0.0)
    out[..., :3] = np.clip(np.floor(v * scale[..., None]), 0, 255)
    out[..., 3] = np.where(ok, e + 128, 0)
    return out


def decode(t: np.ndarray) -> np.ndarray:
    a = t[..., 3].astype(np.float64)
    v = (t[..., :3].astype(np.float64) + 0.5) / 256.0 * np.exp2(a - 128)[..., None]
    return np.where((a > 0)[..., None], v, 0.0)


def atlas(alpha: np.ndarray, passes: dict[str, np.ndarray], s: int) -> np.ndarray:
    out = np.zeros((3 * s, 4 * s, 4), np.uint8)
    tiles = [passes["Ambient"], *[passes[z] for z in ZONES], None, None]
    for i, p in enumerate(tiles):
        r, c = divmod(i, 4)
        if i == 11:
            a = np.round(alpha * 255).astype(np.uint8)
            out[r * s : (r + 1) * s, c * s : (c + 1) * s] = np.stack(
                [a, a, a, np.full_like(a, 255)], -1
            )
        elif p is not None:
            out[r * s : (r + 1) * s, c * s : (c + 1) * s] = rgbe(p)
    return out


def tone(x: np.ndarray) -> np.ndarray:
    """Synthetic display transform: Reinhard, then the sRGB transfer function."""
    y = x / (1.0 + x)
    return np.where(y <= 0.0031308, 12.92 * y, 1.055 * np.power(np.maximum(y, 0), 1 / 2.4) - 0.055)


def make_lut() -> np.ndarray:
    i = np.arange(LUT_N) / (LUT_N - 1)
    vals = tone(0.18 * np.exp2(LUT_LO + i * (LUT_HI - LUT_LO)))
    q = np.round(np.clip(vals, 0, 1) * 255).astype(np.uint8)
    lut = np.zeros((512, 512, 4), np.uint8)
    lut[..., 3] = 255
    for b in range(LUT_N):
        ty, tx = divmod(b, 8)
        tile = lut[ty * 64 : (ty + 1) * 64, tx * 64 : (tx + 1) * 64]
        tile[..., 0] = q[None, :]
        tile[..., 1] = q[:, None]
        tile[..., 2] = q[b]
    return lut


def shader_twin(at: np.ndarray, lut: np.ndarray, s: int, gains: list[list[float]]) -> np.ndarray:
    """The fragment shader in numpy (same decode, lookup and blend), 8-bit output."""
    tile = lambda i: at[(i // 4) * s : (i // 4 + 1) * s, (i % 4) * s : (i % 4 + 1) * s]  # noqa: E731
    lin = np.zeros((s, s, 3))
    for i, g in enumerate(gains):
        if sum(g) > 0:
            lin += np.array(g) * decode(tile(i))
    a = tile(11)[..., 0].astype(np.float64) / 255
    c = lin / np.maximum(a, 1e-4)[..., None]
    t = np.clip((np.log2(np.maximum(c, 1e-10) / 0.18) - LUT_LO) / (LUT_HI - LUT_LO), 0, 1)
    lf = lut.astype(np.float64) / 255

    def at_b(rg: np.ndarray, b: np.ndarray) -> np.ndarray:
        ty, tx = b // 8, b % 8
        u = tx * 64 + rg[..., 0] * 63
        v = ty * 64 + rg[..., 1] * 63
        u0, v0 = np.floor(u).astype(int), np.floor(v).astype(int)
        fu, fv = (u - u0)[..., None], (v - v0)[..., None]
        u1, v1 = np.minimum(u0 + 1, 511), np.minimum(v0 + 1, 511)
        top = lf[v0, u0, :3] * (1 - fu) + lf[v0, u1, :3] * fu
        bot = lf[v1, u0, :3] * (1 - fu) + lf[v1, u1, :3] * fu
        return top * (1 - fv) + bot * fv

    bb = t[..., 2] * 63
    b0 = np.floor(bb).astype(int)
    b1 = np.minimum(b0 + 1, 63)
    d = at_b(t, b0) * (1 - (bb - b0))[..., None] + at_b(t, b1) * (bb - b0)[..., None]
    out = np.array(BG) * (1 - a[..., None]) + d * a[..., None]
    rgb = np.round(np.clip(out, 0, 1) * 255).astype(np.uint8)
    return np.concatenate([rgb, np.full((s, s, 1), 255, np.uint8)], -1)


def gains_for(zones: dict[str, dict[str, object]]) -> list[list[float]]:
    g = [[1.0, 1.0, 1.0]]
    for z in ZONES:
        st = zones[z]
        col = st["color_linear"] if z in MULTI else [1.0, 1.0, 1.0]
        b = float(st["brightness"])  # type: ignore[arg-type]
        g.append([b * float(c) for c in col] if st["on"] else [0.0, 0.0, 0.0])  # type: ignore[union-attr]
    return g


def preset(on: bool, color: dict[str, list[float]] | None = None, b: float = 1.0) -> dict:
    return {
        z: {
            "on": on,
            "brightness": b,
            "color_linear": (color or {}).get(z, DEFAULT_COLOR[z]) if z in MULTI else None,
        }
        for z in ZONES
    }


def presets() -> dict[str, dict]:
    mixed = preset(True)
    for z, c in {
        "L05": [0.1, 1, 0.15],
        "L06": [1, 0.05, 0.7],
        "L07": [1, 0.04, 0.02],
        "L08": [0.05, 1, 0.1],
        "L09": [0.04, 0.12, 1],
    }.items():
        mixed[z]["color_linear"] = c
    for z in ("L02", "L03"):
        mixed[z]["on"] = False
    for z in ("L01", "L04"):
        mixed[z]["brightness"] = 0.5
    dim = preset(True, b=0.35)
    return {
        "all_off": {"description": "Every light off", "zones": preset(False)},
        "all_on_default": {"description": "Every light on, default colours", "zones": preset(True)},
        "mixed_rgb": {"description": "Mixed colours", "zones": mixed},
        "dimmed": {"description": "Every light at 35 %", "zones": dim},
    }


def main() -> int:
    lut = make_lut()
    write_png(OUT / "display_lut.png", lut)
    views: dict[str, dict] = {}
    pre = presets()
    for view, build in (("main_iso", main_iso), ("poster_wall", poster_wall)):
        for s in SIZES:
            alpha, passes, hits, ceiling = build(s)
            at = atlas(alpha, passes, s)
            write_png(OUT / view / str(s) / "layers.png", at)
            h = np.zeros((s, s, 4), np.uint8)
            h[..., 0] = hits
            h[..., 3] = 255
            write_png(OUT / view / str(s) / "hits.png", h)
            if ceiling is not None:
                write_png(OUT / view / str(s) / "ceiling.png", ceiling.astype(np.uint8))
            for name, p in pre.items():
                write_png(
                    REF / f"{view}_{s}_{name}.png", shader_twin(at, lut, s, gains_for(p["zones"]))
                )
            if s == SIZES[-1]:
                static = shader_twin(at, lut, s, gains_for(pre["all_off"]["zones"]))
                static[..., 3] = np.round(alpha * 255).astype(np.uint8)
                write_png(OUT / view / "static.png", static)
    main_zones = {
        "L01": {
            "policy": "status_marker",
            "hotspot_norm": [0.30, 0.47],
            "marker": {"anchor_norm": [0.30, 0.47], "radius_norm": 0.018},
        },
        "L02": {
            "policy": "status_marker",
            "hotspot_norm": [0.72, 0.40],
            "marker": {"anchor_norm": [0.72, 0.40], "radius_norm": 0.018},
        },
        "L03": {
            "policy": "status_marker",
            "hotspot_norm": [0.40, 0.30],
            "marker": {"anchor_norm": [0.40, 0.30], "radius_norm": 0.018},
        },
        "L04": {
            "policy": "status_marker",
            "hotspot_norm": [0.53, 0.37],
            "marker": {"anchor_norm": [0.53, 0.37], "radius_norm": 0.018},
        },
        "L05": {"policy": "light", "hotspot_norm": [0.80, 0.44]},
        "L06": {"policy": "light", "hotspot_norm": [0.37, 0.61]},
        **{z: {"policy": "poster_wall_group"} for z in ("L07", "L08", "L09")},
    }
    poster_zones: dict[str, dict] = {
        "L01": {"policy": "light", "hotspot_norm": [0.43, 0.07]},
        **{z: {"policy": "out_of_view"} for z in ("L02", "L03", "L04", "L05", "L06")},
    }
    for z, cx in POSTERS.items():
        poster_zones[z] = {
            "policy": "light",
            "hotspot_norm": [cx, 0.42],
            "label": z,
            "label_norm": [cx + 0.03, 0.25],
        }
    views = {
        "main_iso": {"title": "Room", "zones": main_zones, "has_ceiling_overlay": True},
        "poster_wall": {
            "title": "Poster wall",
            "zones": poster_zones,
            "has_ceiling_overlay": False,
        },
    }
    dash = {
        "source": "SYNTHETIC test package (tools/room-package/make_synthetic_package.py): "
        "abstract shapes, invented positions, Reinhard tone curve instead of AgX.",
        "synthetic": True,
        "zones": [
            {
                "id": z,
                "name": NAMES[z],
                "kind": "multicolor_led" if z in MULTI else "fixed_color",
                "capabilities": {"on_off": True, "brightness": True, "color": z in MULTI},
                "default_color_linear": DEFAULT_COLOR[z],
            }
            for z in ZONES
        ],
        "zone_order": ZONES,
        "multicolor": MULTI,
        "presets": pre,
        "views": views,
        "poster_group": {
            "title": "Poster wall",
            "subtitle": "Facing the posters",
            "order_left_to_right": ["L09", "L08", "L07"],
            "position_labels": {"L09": "Left", "L08": "Middle", "L07": "Right"},
            "opens_view": "poster_wall",
        },
        "retired_ids": {
            "L10": "nightstand lamp is decor (retired)",
            "L11": "the aquarium has no light of its own (retired)",
        },
        "layers": {
            "atlas_grid": [4, 3],
            "order": ["Ambient", *ZONES, "(unused)", "alpha"],
            "encoding": "RGBE, alpha tile in red",
            "lut": {
                "file": "display_lut.png",
                "size": LUT_N,
                "tiles": [8, 8],
                "log2_lo": LUT_LO,
                "log2_hi": LUT_HI,
                "mid_grey": 0.18,
            },
            "sizes": list(SIZES),
        },
        "background": list(BG),
    }
    (OUT / "dashboard.json").write_text(json.dumps(dash, indent=1) + "\n", encoding="utf-8")
    (OUT / "README.md").write_text(
        "# Synthetic room package\n\nGenerated by `tools/room-package/make_synthetic_package.py`. "
        "Abstract shapes in the private package's format, for tests and the hosted preview. "
        "Not the owner's room, not to scale, and the tone curve is not Blender's AgX.\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUT.relative_to(ROOT)} and {REF.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
