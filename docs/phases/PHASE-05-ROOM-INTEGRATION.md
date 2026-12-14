# Phase 5: Bedroom visualization integration (B13 + Dashboard renderer)

Branch `phase-5/room-integration`, from `5f544c2` (the feature-frozen software the owner approved
on `phase-5/lan-simplification`). Requested 2026-12-13 ("ROOM OS — Final Bedroom Visualization
Integration"). Scope: put the finished Blender visualization (B13) and the Dashboard prototype's
WebGL compositor into the existing app. No redesign and no hardware work.

**Status: approved by the owner on 2026-12-13** (Milestones A–E, including the backend
shutdown fix). Merged into `main` on 2026-12-14 (fast-forward, owner approval); physical deployment not
started.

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

## Milestone B: renderer and private assets (commit `4330e15`)

- `frontend/src/room/lit/`: a TypeScript port of the Dashboard's `renderer.js`
  (`AtlasRenderer`, `rgbe.ts`, `gains.ts`, `pickSize`, `loadPackage`). The maths is unchanged:
  RGBE atlas decoded in the shader, `ambient + Σ gain·pass` in linear Rec.709, one 3D AgX LUT
  after the sum, alpha from the package. No glow overlays, no whole-image brightening, no
  Three.js.
- `tools/room-package/install_room_package.py` copies only the runtime files (atlases, LUT,
  `dashboard.json`, unlit background, hit masks), checks sizes and records SHA-256s.
- `tools/room-package/make_synthetic_package.py` writes the committed synthetic package
  (`frontend/public/room/synthetic/`) and its shader-twin references.
- `room-verify.html`: the picture check, using the app's renderer and gain maths.
- Backend `GET /room-private/{path}` serves `ROOMOS_ROOM_ASSETS_DIR` (path-checked, allowlisted
  extensions, read-only); the dev and preview servers do the same through a Vite plugin.

## Milestone C: state and zone mapping (commit `ea73b05`)

- Nine simulated lights `L01`…`L09`; L10/L11 retired. `legacyIds` rewrites stored groups,
  scenes and routines once on load (tested in `backend/tests/test_zone_migration.py`).
- `config/room/bedroom.json` (schema 2) names one device per zone; Settings can change it. A
  stored room without a lighting package adopts it once, keeping the old layout in history.
- The compositor reads only the `useRoom` store fed by `RoomApi`; gains come from each light's
  shown state (requested while pending, otherwise assumed/confirmed). An `unknown` light draws as
  off and its marker or tag says "Unknown".

## Milestone D: viewpoints, targets and controls (commit `8b26d49`)

- **Room** (`main_iso`) and **Posters** (`poster_wall`) selector above the room on Home.
- Room view: L01–L04 status markers; L05/L06 picked through the package hit masks; the poster
  wall is one compact group (L09, L08, L07) that opens the Posters view. No per-poster markers.
- Posters view: one tag per poster, left to right L09, L08, L07; tapping opens the existing light
  sheet. Every zone also has an invisible, focusable target (keyboard and screen readers).
- Target placement (`placeTargets`) keeps markers ≥ 24 px apart and as large as the gap allows;
  the poster group hides below 300 px (scene previews).
- Home: the room stays still; the light list scrolls on its own with a fade at the edge; poster
  lights are listed left to right; a light picked in the room scrolls into view.
- Settings → Room view: package status and "Check again", drawing mode, default view, ceiling
  guide, and the light for each zone (saved through `PUT /room`).

## Milestone E: performance, accuracy and regressions (2026-12-13)

### Changes

- GPU memory bound: `AtlasRenderer` keeps at most `atlasBudget(sizes)` texels (one view at the
  largest size plus one at the smallest); switching views evicts the oldest atlas. Before, both
  views could stay resident at 960 px (2 × 11 MP RGBA8).
- Draw counters (`data-draws`, `data-decodes`, `data-atlases` on `.lit-room`) so tests can prove
  there is no idle redraw and no re-decode during a slider drag.
- Home no longer scrolls by the height of the hidden light-row text (it escaped the list's
  clipping because the list was not a positioned box).
- **Backend shutdown hang (found during this verification, pre-existing):** under CPU load,
  `pytest` hung in `test_everything_works_without_internet`. An asyncio task dump showed the
  command lanes "cancelling" but waiting on their queue again: on Python 3.11
  `asyncio.wait_for` can swallow a cancellation that arrives as the wrapped call finishes, so
  `CommandService.stop()` waited forever. The same race could stall a real service stop until
  systemd kills it. All four `wait_for` uses (command send, read-back, routine sleep, WebSocket
  idle) now use `asyncio.timeout()`. Six parallel suites: 4–6 of 6 hung per round before the
  fix; 18 of 18 passed after it.

### Verification on the development machine (headless Chromium, SwiftShader software GL)

| Check | Result |
|---|---|
| Dashboard baseline with the **private** B13 package, `room-verify.html`, 2 views × 2 sizes × 4 presets (`all_off`, `all_on_default`, `mixed_rgb`, `dimmed`) | **16/16 pass**; worst mean error 0.178/255 (poster_wall 480, all off); max 1/255; 0 % of pixels > 8/255 (tolerance: mean < 1/255, ≤ 0.1 % > 8/255) |
| Same check, synthetic package (committed, `e2e/room-verify.spec.ts`) | 16/16 pass |
| Home's live canvas vs the private `all_off` reference (master Off) | main_iso 960: mean 0.431/255, max 3, 0 % > 8; poster_wall 960: mean 0.207/255, max 1, 0 % > 8 |
| Home's live canvas vs the synthetic all-off reference (`e2e/lit-room.spec.ts`) | pass |
| Decode / draw time, SwiftShader (CPU), private package | main 480: 56 ms / 20.8 ms; main 960: 204 / 70.9; poster 480: 74 / 20.0; poster 960: 225 / 71.7 |
| Backend: pytest, ruff, mypy `--strict` | 163 passed, 1 skipped, 1 deselected (hardware); ruff and mypy clean (36 files); 18/18 parallel stress runs pass |
| Frontend: ESLint, `tsc`, Prettier, Vitest | clean; 38 files, 272 tests |
| Playwright, all five projects | 559 passed, 25 skipped (project-specific), 0 failed after the GPU-test race fix (rerun of that test: 21/21) |
| Playwright against the real service (`e2e:backend`) | 7/7 passed, including phone↔panel sync across both views, a scene and a routine |

SwiftShader numbers are software rendering on an x86 dev container: they are an upper bound for
shader cost on this machine, **not** a prediction for the Pi 5's VideoCore VII. All Pi figures
remain `[NEEDS-TEST]` (`docs/PERFORMANCE_BUDGET.md` §11c).

### Private review (local only)

Screenshots of the real bedroom art were taken from a local dev server
(`VITE_ROOM_PACKAGE=room-private/b13`, `docs/ROOM_ARTWORK_INTEGRATION.md` §0.2). They are kept in
the session scratch folder and given to the owner directly; none is committed, published or
embedded in the hosted preview, which uses the synthetic package only.

### Limitations and open items

- No physical light is controlled; all nine lights are `simulated: true`.
- The zone→device mapping is a software default. Only L01–L07 have a plausible existing fixture;
  L08 (middle poster) and L09 (left poster) have **no known device** yet (`[NEEDS-TEST]`,
  `docs/HARDWARE_INVENTORY.md`).
- IR toggle-power poster lights (L07–L09) can only be *assumed*; after a restart their state may
  be `unknown` until corrected with "It is on / It is off".
- Pi frame times, texture-size choice (960 vs 480) and context-loss behaviour under the real
  GPU driver are `[NEEDS-TEST]`.

## Follow-up: Home's room is a picture only (owner request 2026-12-14)

"Have the left preview just be a preview … you control everything from the right side."

- `RoomView`/`LitRoomPanel`/`LitRoom` take `displayOnly`; Home sets it. The room keeps its markers,
  poster group and poster tags (as plain labels) and the frame is one `role="img"` with a short
  label. No pointer handler, no hotspots, no list toggle. Room/Posters stays.
- The scene editor's preview is unchanged (tap or keyboard picks the light being edited).
- Appearance: "Light markers on the room", "Start with" and "Press and hold a light to switch
  it" removed (they only affected tapping Home's room); stored values kept.
- Static mode: the poster group sits below the "lighting is not shown" note.
- Tests: Home taps open nothing; scene-editor picking by marker, hit mask and keyboard; hotspot
  geometry tests moved to the scene editor; press-and-hold test removed. Vitest 272/272,
  Playwright 556 passed / 25 skipped, `e2e:backend` 7/7.
