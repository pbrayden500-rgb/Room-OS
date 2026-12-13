# Phase 5: Bedroom visualization integration (B13 + Dashboard renderer)

Branch `phase-5/room-integration`, from `5f544c2` (the feature-frozen software the owner approved
on `phase-5/lan-simplification`). Requested 2026-12-13 ("ROOM OS — Final Bedroom Visualization
Integration"). Scope: put the finished Blender visualization (B13) and the Dashboard prototype's
WebGL compositor into the existing app. No redesign and no hardware work.

## Milestone A: inspection (2026-12-13)

### Inputs (owner uploads, inspected in this session)

Both ZIPs opened and extracted into the session scratch area (outside the repository). Nothing
from them is committed.

| Package | Contents used | Notes |
|---|---|---|
| `Dashboard.zip` (32 MB) | `renderer.js`, `app.js`, `index.html`, `assets/dashboard.json`, `assets/agx_lut.png`, `assets/{main_iso,poster_wall}/{480,960}/{layers,hits}.png`, `assets/main_iso/*/ceiling.png`, `tests/verify.html`, `tests/reference/*.png` (16), `tests/browser_check_2026-12-12.json` | `adapters.js` and `config.js` hold the Home Assistant adapter and a token field: **not copied**. `tools/build_assets.py` contains a local path with a personal name: **not copied**. |
| `B13.zip` (275 MB) | `dashboard_manifest.json`, `lighting_presets.json`, `verification/*.json`, `*/clean/dashboard_480/all_off.png` (static fallback) | `*/linear/*.exr` (234 MB) are the source archive for regeneration, not runtime assets. |

`[VERIFIED]` by reading the files:

- **Zones.** `L01`–`L09` only. `L10` (nightstand lamp, decor) and `L11` (the aquarium has no light
  of its own) are listed under `retired_ids` and have no pass, hotspot or preset. L01–L04 are
  `fixed_color` (colour baked into the pass, multiply by brightness only); L05–L09 are
  `multicolor_led` (pass calibrated to neutral white, multiply by linear RGB).
- **Views.** `main_iso` ("Room", orthographic, ceiling and two walls cut away) and `poster_wall`
  ("Poster wall"). Both are **square** (1280 px renders; runtime tiles 480 and 960 px).
- **Atlas.** `layers.png` is 4×3 tiles (1920×1440 at 480, 3840×2880 at 960): Ambient, L01–L09,
  one unused tile, alpha (coverage in red). Light tiles are RGBE (RGB mantissa, A = exponent + 128).
- **Display transform.** Blender AgX, look "Medium High Contrast", sRGB, baked into a 64³ lookup
  (`agx_lut.png`, 512×512, 8×8 tiles) over log2(x / 0.18) ∈ [−12.5, 7.0].
- **Compositing.** `image = Ambient + Σ on · brightness · colour · pass`, unpremultiplied by alpha,
  AgX lookup, then over the background (`[0.06, 0.06, 0.06]`).
- **Hit masks.** `hits.png` red channel = 1 + index into `zone_order` (masks already resolved by
  priority); 0 = nothing.
- **Main view policies.** L01–L04 `status_marker` (dot at the projected fixture, radius 0.018);
  L05 and L06 `light` (tap the fixture: hit mask); L07–L09 `poster_wall_group` (shown as a group
  outside the room image, never as dots over the bed). Their true projection falls over the
  nightstand and is reference-only.
- **Poster view.** L09 left, L08 middle, L07 right (facing the posters), each with a tag beside the
  light; L01 visible as a light; L02–L06 out of view (they still contribute).
- **Presets.** `all_off`, `all_on_default`, `evening`, `movie_night`, `poster_showcase`,
  `mixed_rgb`; per zone `{on, brightness 0–1, color_linear | null}`.
- **Baseline.** `browser_check_2026-12-12.json`: 16/16 pass in the owner's Chromium (macOS GPU,
  max texture 16384); worst mean 0.179/255, max 8/255, 0 pixels over 8/255. Not run on a Pi.
- **B13 export checks.** `b13_export_checks.json`: PASS (passes byte-identical to B11/B12, poster
  order L09/L08/L07, every hotspot selects its own light).

### Existing app (what is reused)

- The room manifest (schema 2, `contracts/room.ts`, `models/room.py`) already separates devices
  from **elements** (visual light sources), with `element.deviceId` as the mapping, and several
  elements may share one device. Elements become the nine zones; the mapping stays configurable
  and is saved through the existing `PUT /room` (versioned, broadcast over WebSocket).
- `RoomView` already has a viewpoint selector, list-view fallback and artwork-failure handling.
  The WebGL compositor plugs in as a renderer for manifests that name a lighting package.
- Device state (`requested`/`assumed`/`confirmed`/`unknown`, pending commands, offline) comes from
  the one `useRoom` store fed by `RoomApi` (simulator or backend). The renderer only reads it.
- Home = room view + right column (master power + one row per light with slider and switch).
  The panel's touch minimum is 60 CSS px (9.1 mm at scale 1.25); nine rows need about 540 px,
  more than the column's height, so the control list scrolls on its own while the room stays put.

### Conflicts found and how they are resolved (B13 manifest wins)

| Conflict | Resolution |
|---|---|
| Seven provisional devices `L-01`…`L-07` (Accent A/B, Bed strip, Ceiling 1/2, Desk, Fish tank) vs nine B13 zones | Nine simulated devices `L01`…`L09` named as in B13, one per zone by default. Old IDs are kept as `legacyIds` in the inventory so stored scenes, groups and routines are rewritten on load instead of being dropped. |
| Old RF profile offered colour temperature; B13 L01–L04 are brightness only | L01–L04 get power and brightness only. |
| Old IR accents used preset colours; B13 L05–L09 are RGB | L05–L09 get RGB colour. All profiles stay `provisional`: nothing is physically verified. |
| "Eleven zones" in active docs and the placeholder room | Updated to nine zones; L10/L11 recorded as retired. |
| CSS glow compositor for the placeholder room | Kept only for manifests without a lighting package (the old placeholder room). The bedroom uses the WebGL compositor exclusively: no glow overlays. |

### Privacy plan

- Runtime package (about 26 MB) is installed into the git-ignored `frontend/room-private/b13/` on
  a development machine, or `/var/lib/room-os/room-private/b13/` on the Pi, by a committed
  installer that copies only the files listed above. The original ZIPs and EXRs stay outside the
  repository (`room-private/source/`, ignored).
- `.gitignore` now also ignores `*.zip`, `*.exr`, `**/B13/`, `**/Dashboard/` and
  `**/room-private/`. Builds (`dist-*/`) were already ignored, and private files are served at
  runtime, never copied into a build.
- The hosted Claude preview and every committed test use a **synthetic** package generated by a
  committed script (abstract shapes, own tone curve): no bedroom pixels.
