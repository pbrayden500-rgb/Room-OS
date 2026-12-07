#!/usr/bin/env python3
"""Generate the TEMPORARY placeholder room artwork used by the Phase 3B wireframes.

This is NOT the bedroom artwork. It is a generic, not-to-scale perspective room
that lets the wireframes demonstrate the hybrid image-based visualization
(unlit background + independent light overlays + hotspots). The final artwork
is created separately by the owner (see docs/ROOM_VISUALIZATION_PLAN.md).

Outputs (3:2, 1536x1024 viewBox — the recommended artwork aspect ratio):
  design/assets/placeholder-room-night.svg   unlit / neutral night background
  design/assets/placeholder-room-day.svg     neutral day background
and prints the normalized coordinates of the placeholder light positions.

Usage:  python3 design/scripts/make_placeholder_art.py
"""
from __future__ import annotations

from pathlib import Path

W, H = 1536, 1024
BX0, BY0, BX1, BY1 = 420, 236, 1116, 690  # back wall rectangle (one-point perspective)


def floor_pt(u: float, d: float, h: float = 0.0) -> tuple[float, float]:
    """Room point: u = left(0)..right(1), d = front(0)..back(1), h = floor(0)..ceiling(1)."""
    left, right = BX0 * d, W - (W - BX1) * d
    y_floor = H - (H - BY1) * d
    y_ceil = BY0 * d
    return left + u * (right - left), y_floor - h * (y_floor - y_ceil)


def poly(points: list[tuple[float, float]], fill: str, extra: str = "") -> str:
    pts = " ".join(f"{x:.1f},{y:.1f}" for x, y in points)
    return f'<polygon points="{pts}" fill="{fill}" {extra}/>'


def box(u0, u1, d0, d1, h0, h1, top, front, side) -> list[str]:
    """Axis-aligned box: top face, front face (d0), and the visible side face."""
    p = floor_pt
    out = [
        poly([p(u0, d0, h1), p(u1, d0, h1), p(u1, d1, h1), p(u0, d1, h1)], top),
        poly([p(u0, d0, h0), p(u1, d0, h0), p(u1, d0, h1), p(u0, d0, h1)], front),
    ]
    # Show the side facing the room centre.
    if (u0 + u1) / 2 < 0.5:
        out.append(poly([p(u1, d0, h0), p(u1, d1, h0), p(u1, d1, h1), p(u1, d0, h1)], side))
    else:
        out.append(poly([p(u0, d0, h0), p(u0, d1, h0), p(u0, d1, h1), p(u0, d0, h1)], side))
    return out


def wall_rect_left(d0, d1, h0, h1, fill) -> str:
    p = floor_pt
    return poly([p(0, d0, h0), p(0, d1, h0), p(0, d1, h1), p(0, d0, h1)], fill)


def wall_rect_right(d0, d1, h0, h1, fill) -> str:
    p = floor_pt
    return poly([p(1, d0, h0), p(1, d1, h0), p(1, d1, h1), p(1, d0, h1)], fill)


PALETTES = {
    "night": dict(
        ceiling="#2a241f", ceiling_line="#231e1a", beam="#211c18",
        pine="#2c251f", pine_line="#241f1a", drywall="#262523",
        back="#29231e", floor_a="#1d1d1b", floor_b="#141413",
        rug="#2e271f", dark="#121211", dark2="#191918", soft="#34332f",
        door="#33322f", door_line="#262523", glass="#1c2324", fixture="#3b3a37",
        fixture_rim="#4a4844", poster="#1a1918", poster_frame="#0f0f0e", label="#4a4741",
    ),
    "day": dict(
        ceiling="#8c7458", ceiling_line="#7d664c", beam="#6f5a43",
        pine="#94785a", pine_line="#7f664c", drywall="#b9b6ae",
        back="#8f7457", floor_a="#8a8a86", floor_b="#6d6d69",
        rug="#8b7556", dark="#2a2a29", dark2="#3a3a38", soft="#d8d5cd",
        door="#cfcbc2", door_line="#aaa69d", glass="#7f9a9c", fixture="#e6e3dc",
        fixture_rim="#bdb9b0", poster="#4a4744", poster_frame="#1d1c1b", label="#5d5850",
    ),
}

CEILING_LIGHTS = {  # placeholder positions (u, d) on the ceiling plane
    "L-04": (0.33, 0.50),
    "L-05": (0.67, 0.50),
    "L-06": (0.33, 0.80),
    "L-07": (0.67, 0.80),
}


def render(pal: dict[str, str]) -> str:
    p = floor_pt
    s: list[str] = []
    s.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">')
    s.append("<!-- ROOM OS PLACEHOLDER ARTWORK. Generic, not to scale, not the owner's room. -->")
    s.append(
        f'<defs><linearGradient id="fl" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{pal["floor_b"]}"/><stop offset="1" stop-color="{pal["floor_a"]}"/>'
        f'</linearGradient><radialGradient id="vig" cx="0.5" cy="0.45" r="0.75">'
        f'<stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/>'
        f"</radialGradient></defs>"
    )
    # Planes
    s.append(poly([(0, 0), (W, 0), (BX1, BY0), (BX0, BY0)], pal["ceiling"]))
    s.append(poly([(0, 0), (BX0, BY0), (BX0, BY1), (0, H)], pal["pine"]))
    s.append(poly([(W, 0), (BX1, BY0), (BX1, BY1), (W, H)], pal["drywall"]))
    s.append(poly([(BX0, BY0), (BX1, BY0), (BX1, BY1), (BX0, BY1)], pal["back"]))
    s.append(poly([(BX0, BY1), (BX1, BY1), (W, H), (0, H)], "url(#fl)"))
    # Ceiling planks (converging) and beams (across)
    for i in range(1, 16):
        t = i / 16
        s.append(f'<line x1="{W*t:.1f}" y1="0" x2="{BX0+(BX1-BX0)*t:.1f}" y2="{BY0}" stroke="{pal["ceiling_line"]}" stroke-width="2"/>')
    for d in (0.2, 0.45, 0.7, 0.92):
        a, b = p(0, d, 1), p(1, d, 1)
        a2, b2 = p(0, d + 0.035, 1), p(1, d + 0.035, 1)
        s.append(poly([a, b, b2, a2], pal["beam"]))
    # Left wall pine planks and back wall planks
    for i in range(1, 22):
        f = i / 22
        s.append(f'<line x1="0" y1="{H*f:.1f}" x2="{BX0}" y2="{BY0+(BY1-BY0)*f:.1f}" stroke="{pal["pine_line"]}" stroke-width="2"/>')
    for i in range(1, 16):
        y = BY0 + (BY1 - BY0) * i / 16
        s.append(f'<line x1="{BX0}" y1="{y:.1f}" x2="{BX1}" y2="{y:.1f}" stroke="{pal["pine_line"]}" stroke-width="1.5"/>')
    # Back wall: closet double door + single door
    s.append(f'<rect x="633" y="384" width="193" height="306" fill="{pal["door"]}"/>')
    s.append(f'<line x1="729" y1="384" x2="729" y2="690" stroke="{pal["door_line"]}" stroke-width="3"/>')
    for x in (647, 744):
        s.append(f'<rect x="{x}" y="406" width="68" height="114" fill="none" stroke="{pal["door_line"]}" stroke-width="2"/>')
        s.append(f'<rect x="{x}" y="542" width="68" height="125" fill="none" stroke="{pal["door_line"]}" stroke-width="2"/>')
    s.append(f'<rect x="865" y="401" width="92" height="289" fill="{pal["door"]}"/>')
    # Right wall: three framed posters (placeholder rectangles)
    for d0 in (0.30, 0.42, 0.54):
        s.append(wall_rect_right(d0, d0 + 0.09, 0.50, 0.74, pal["poster_frame"]))
        s.append(wall_rect_right(d0 + 0.01, d0 + 0.08, 0.52, 0.72, pal["poster"]))
    # Rug
    s.append(poly([p(0.25, 0.10), p(0.80, 0.10), p(0.80, 0.55), p(0.25, 0.55)], pal["rug"]))
    # Dresser along right wall
    s += box(0.86, 1.0, 0.22, 0.62, 0.0, 0.30, pal["dark2"], pal["dark"], pal["dark2"])
    # Desk in back-right corner + monitor
    s += box(0.70, 1.0, 0.80, 0.96, 0.26, 0.28, pal["dark2"], pal["dark"], pal["dark"])
    for u in (0.72, 0.98):
        s += box(u, u + 0.01, 0.80, 0.81, 0.0, 0.26, pal["dark"], pal["dark"], pal["dark"])
    mon = [p(0.78, 0.92, 0.29), p(0.90, 0.92, 0.29), p(0.90, 0.92, 0.43), p(0.78, 0.92, 0.43)]
    s.append(poly(mon, pal["dark"]))
    # Fish tank on stand, back-left
    s += box(0.0, 0.10, 0.80, 0.96, 0.0, 0.20, pal["dark"], pal["dark"], pal["dark2"])
    s += box(0.0, 0.10, 0.81, 0.95, 0.20, 0.34, pal["glass"], pal["glass"], pal["glass"])
    # Bed: headboard on left wall, frame box, duvet
    s.append(wall_rect_left(0.50, 0.78, 0.10, 0.36, pal["dark"]))
    s += box(0.0, 0.36, 0.50, 0.78, 0.0, 0.13, pal["dark2"], pal["dark"], pal["dark"])
    s += box(0.06, 0.36, 0.505, 0.775, 0.13, 0.17, pal["soft"], pal["soft"], pal["soft"])
    s += box(0.005, 0.07, 0.53, 0.75, 0.13, 0.20, pal["soft"], pal["soft"], pal["soft"])
    # Ceiling fixtures (bar lights), unlit
    for (u, d) in CEILING_LIGHTS.values():
        q = [p(u - 0.07, d - 0.025, 1), p(u + 0.07, d - 0.025, 1), p(u + 0.07, d + 0.025, 1), p(u - 0.07, d + 0.025, 1)]
        s.append(poly(q, pal["fixture"], f'stroke="{pal["fixture_rim"]}" stroke-width="2"'))
    # Vignette + label
    s.append(f'<rect width="{W}" height="{H}" fill="url(#vig)"/>')
    s.append(
        f'<text x="{W-24}" y="{H-22}" text-anchor="end" font-family="Inter, sans-serif" font-size="20" '
        f'letter-spacing="4" fill="{pal["label"]}">PLACEHOLDER ARTWORK · NOT TO SCALE</text>'
    )
    s.append("</svg>")
    return "\n".join(s)


def main() -> None:
    out = Path(__file__).resolve().parent.parent / "assets"
    out.mkdir(parents=True, exist_ok=True)
    for name, pal in PALETTES.items():
        (out / f"placeholder-room-{name}.svg").write_text(render(pal) + "\n")
    print("Normalized placeholder light positions (x, y) in [0,1]:")
    for dev, (u, d) in CEILING_LIGHTS.items():
        x, y = floor_pt(u, d, 1)
        print(f"  {dev}: ({x / W:.3f}, {y / H:.3f})")


if __name__ == "__main__":
    main()
