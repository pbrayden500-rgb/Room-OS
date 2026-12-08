#!/usr/bin/env python3
"""Losslessly recompress the rendered previews (design/previews/**/*.png).

Playwright writes unoptimised PNGs. This re-encodes them with zlib level 9
and adaptive filtering via Pillow. Pixels are unchanged (verified below).
Optional: previews are valid without this step.

Usage:  python3 design/scripts/optimize_previews.py
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageChops

PREVIEWS = Path(__file__).resolve().parent.parent / "previews"


def main() -> None:
    before = after = 0
    for png in sorted(PREVIEWS.rglob("*.png")):
        size = png.stat().st_size
        with Image.open(png) as im:
            im.load()
            original = im.copy()
        tmp = png.with_suffix(".tmp.png")
        original.save(tmp, optimize=True)
        with Image.open(tmp) as check:
            same = check.size == original.size and ImageChops.difference(check.convert("RGBA"), original.convert("RGBA")).getbbox() is None
        if same and tmp.stat().st_size < size:
            tmp.replace(png)
        else:
            tmp.unlink()
        before += size
        after += png.stat().st_size
    print(f"previews: {before / 1e6:.1f} MB -> {after / 1e6:.1f} MB (lossless)")


if __name__ == "__main__":
    main()
