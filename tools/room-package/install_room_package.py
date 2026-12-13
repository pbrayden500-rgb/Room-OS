#!/usr/bin/env python3
"""Install the owner's private bedroom visualization into a local-only folder.

The B13 Blender export and the Dashboard runtime package show the owner's bedroom. They are never
committed. This tool copies ONLY the runtime files ROOM OS needs out of the two packages (ZIP files
or extracted folders) into a git-ignored destination, checks them, and records checksums:

    python3 tools/room-package/install_room_package.py \
        --dashboard ~/Downloads/Dashboard.zip --b13 ~/Downloads/B13.zip \
        --dest frontend/room-private/b13            # development machine
        # on the Pi: --dest /var/lib/room-os/room-private/b13

Copied (about 26 MB): dashboard.json, agx_lut.png, <view>/<size>/{layers,hits,ceiling}.png, and
from B13 the 480 px "all off" clean image per view as a static fallback (<view>/static.png) plus
the two manifests for cross-checks. With --with-references the Blender reference images used by
the picture check are copied too (reference/*.png). The original EXR passes are never copied:
keep the ZIPs themselves as the source archive (for example in room-private/source/, ignored).

Standard library only, so it runs on Raspberry Pi OS without extra packages. Nothing is uploaded.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import struct
import sys
import zipfile
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path, PurePosixPath

ZONES = [f"L{i:02d}" for i in range(1, 10)]
RETIRED = {"L10", "L11"}
VIEWS = ("main_iso", "poster_wall")
PRESETS = ("all_off", "all_on_default", "evening", "movie_night", "poster_showcase", "mixed_rgb")


class Source:
    """A package given as a ZIP file or a folder. Members are addressed relative to its top folder."""

    def __init__(self, path: Path, top: str) -> None:
        self.path = path
        self.top = top
        self.zip: zipfile.ZipFile | None = None
        self.names: dict[str, str] = {}
        if path.is_file():
            self.zip = zipfile.ZipFile(path)
            for n in self.zip.namelist():
                p = PurePosixPath(n)
                if n.endswith("/") or "__MACOSX" in p.parts or ".." in p.parts:
                    continue
                parts = p.parts[1:] if p.parts and p.parts[0] == top else p.parts
                self.names["/".join(parts)] = n
        elif path.is_dir():
            root = path / top if (path / top).is_dir() else path
            for f in root.rglob("*"):
                if f.is_file() and "__MACOSX" not in f.parts:
                    self.names[f.relative_to(root).as_posix()] = str(f)
        else:
            raise SystemExit(f"Not found: {path}")

    def has(self, rel: str) -> bool:
        return rel in self.names

    def read(self, rel: str) -> bytes:
        if rel not in self.names:
            raise SystemExit(f"{self.path.name}: missing {self.top}/{rel}")
        if self.zip is not None:
            return self.zip.read(self.names[rel])
        return Path(self.names[rel]).read_bytes()

    def glob(self, prefix: str, suffix: str) -> list[str]:
        return sorted(n for n in self.names if n.startswith(prefix) and n.endswith(suffix))


def png_size(data: bytes) -> tuple[int, int]:
    if data[:8] != b"\x89PNG\r\n\x1a\n" or data[12:16] != b"IHDR":
        raise ValueError("not a PNG file")
    w, h = struct.unpack(">II", data[16:24])
    return int(w), int(h)


@dataclass
class Report:
    errors: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)

    def check(self, ok: bool, message: str) -> None:
        if not ok:
            self.errors.append(message)


def validate_dashboard(dash: dict[str, object], r: Report) -> list[int]:
    r.check(dash.get("zone_order") == ZONES, "dashboard.json: zone_order must be L01…L09")
    retired = dash.get("retired_ids")
    r.check(isinstance(retired, dict) and set(retired) >= RETIRED, "L10 and L11 must be retired")
    zones = dash.get("zones")
    ids = [z.get("id") for z in zones if isinstance(z, dict)] if isinstance(zones, list) else []
    r.check(ids == ZONES, "zones must be exactly L01…L09, in order")
    layers = dash.get("layers")
    sizes: list[int] = []
    if isinstance(layers, dict):
        r.check(layers.get("atlas_grid") == [4, 3], "layers.atlas_grid must be [4, 3]")
        order = layers.get("order")
        r.check(
            isinstance(order, list) and order[:10] == ["Ambient", *ZONES] and len(order) == 12,
            "layers.order must be Ambient, L01…L09, unused, alpha",
        )
        raw = layers.get("sizes")
        sizes = [int(s) for s in raw] if isinstance(raw, list) else []
    r.check(bool(sizes), "layers.sizes missing")
    presets = dash.get("presets")
    r.check(
        isinstance(presets, dict) and all(p in presets for p in PRESETS),
        "presets must include " + ", ".join(PRESETS),
    )
    views = dash.get("views")
    r.check(isinstance(views, dict) and set(VIEWS) <= set(views), "views main_iso, poster_wall")
    return sizes


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("--dashboard", type=Path, required=True, help="Dashboard.zip or its folder")
    ap.add_argument(
        "--b13", type=Path, help="B13.zip or its folder (static fallback, cross-checks)"
    )
    ap.add_argument("--dest", type=Path, required=True, help="destination (must be git-ignored)")
    ap.add_argument("--with-references", action="store_true", help="also copy reference images")
    ap.add_argument("--check-only", action="store_true", help="validate, copy nothing")
    a = ap.parse_args(argv)

    dash_src = Source(a.dashboard.expanduser(), "Dashboard")
    b13 = Source(a.b13.expanduser(), "B13") if a.b13 else None
    r = Report()
    files: dict[str, bytes] = {}

    dash_bytes = dash_src.read("assets/dashboard.json")
    dash = json.loads(dash_bytes)
    sizes = validate_dashboard(dash, r)
    files["dashboard.json"] = dash_bytes
    lut = dash_src.read("assets/agx_lut.png")
    r.check(png_size(lut) == (512, 512), "agx_lut.png must be 512×512")
    files["agx_lut.png"] = lut
    for view in VIEWS:
        for s in sizes:
            for name in ("layers", "hits", "ceiling"):
                rel = f"assets/{view}/{s}/{name}.png"
                if name == "ceiling" and not dash_src.has(rel):
                    continue
                data = dash_src.read(rel)
                want = (4 * s, 3 * s) if name == "layers" else (s, s)
                r.check(png_size(data) == want, f"{rel}: expected {want[0]}×{want[1]}")
                files[f"{view}/{s}/{name}.png"] = data
    if a.with_references:
        for rel in dash_src.glob("tests/reference/", ".png"):
            files["reference/" + rel.rsplit("/", 1)[1]] = dash_src.read(rel)
        for rel in ("tests/browser_check_2026-12-12.json",):
            if dash_src.has(rel):
                files["reference/" + rel.rsplit("/", 1)[1]] = dash_src.read(rel)

    if b13 is not None:
        manifest = json.loads(b13.read("dashboard_manifest.json"))
        presets = json.loads(b13.read("lighting_presets.json"))
        r.check(manifest.get("zone_ids") == ZONES, "B13 manifest: zone_ids must be L01…L09")
        r.check(set(presets.get("retired_ids", [])) == RETIRED, "B13 presets: retired L10, L11")
        same = all(presets["presets"][p]["zones"] == dash["presets"][p]["zones"] for p in PRESETS)
        r.check(same, "presets differ between B13 and the Dashboard package")
        files["b13/dashboard_manifest.json"] = b13.read("dashboard_manifest.json")
        files["b13/lighting_presets.json"] = b13.read("lighting_presets.json")
        for view in VIEWS:
            rel = f"{view}/clean/dashboard_480/all_off.png"
            data = b13.read(rel)
            r.check(png_size(data) == (480, 480), f"{rel}: expected 480×480")
            files[f"{view}/static.png"] = data
    else:
        r.notes.append("No B13 package: the no-WebGL fallback image is not installed.")

    if r.errors:
        print("Package check FAILED:", *r.errors, sep="\n  - ", file=sys.stderr)
        return 1
    print(f"Package check passed: {len(files)} files, sizes {sizes}.")
    for n in r.notes:
        print("Note:", n)
    if a.check_only:
        return 0

    dest = a.dest.expanduser().resolve()
    if dest.exists():
        shutil.rmtree(dest)
    for rel, data in files.items():
        out = dest / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(data)
    info = {
        "format": "room-os-private-room-package",
        "formatVersion": 1,
        "installedAt": datetime.now(UTC).isoformat(timespec="seconds"),
        "private": True,
        "files": {k: hashlib.sha256(v).hexdigest() for k, v in sorted(files.items())},
    }
    (dest / "package-info.json").write_text(json.dumps(info, indent=1) + "\n", encoding="utf-8")
    total = sum(len(v) for v in files.values())
    print(f"Installed {len(files)} files ({total / 1e6:.1f} MB) into {dest}.")
    print("This folder is private: never commit it or copy it into a public build.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
