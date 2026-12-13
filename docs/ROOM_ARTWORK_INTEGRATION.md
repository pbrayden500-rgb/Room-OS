# ROOM OS — Room artwork integration

| | |
|---|---|
| Status | Phase 4, written in milestone M3. The renderer, manifest and placeholder package exist; the room editor import arrives in M7 (marked below) |
| Related | `ROOM_VISUALIZATION_PLAN.md` (design), `RESPONSIVE_LAYOUTS.md` §6 (fit rule), `API_CONTRACT.md` (room methods), `frontend/src/contracts/room.ts` (schema), `docs/api/RoomManifest.schema.json` |

This document explains how room artwork reaches the screen and how the owner's own artwork replaces the placeholder later. ROOM OS does not create the final artwork, and nothing here recreates the real bedroom.

## 0. The B13 bedroom lighting package (2026-12-13)

The bedroom now uses the owner's finished Blender export (B13) through the Dashboard's runtime
package, drawn by the WebGL compositor in `frontend/src/room/lit/`. The placeholder package and
the CSS compositor described below remain for manifests without a lighting package. Background
and results: `docs/phases/PHASE-05-ROOM-INTEGRATION.md`.

| Item | Where | In Git? |
|---|---|---|
| Room manifest (nine zones, two views, zone→light mapping, package path) | `config/room/bedroom.json` (service), `frontend/src/room/bedroom-room.json` (simulator) | Yes (no artwork) |
| Installer and checker | `tools/room-package/install_room_package.py` (standard library only) | Yes |
| Synthetic test package (abstract shapes, own tone curve) | `frontend/public/room/synthetic/`, references in `frontend/e2e/fixtures/synthetic-reference/`, generator `tools/room-package/make_synthetic_package.py` | Yes |
| Private runtime package (about 26 MB) | `frontend/room-private/b13/` (development), `/var/lib/room-os/room-private/b13/` (Pi) | **No** (ignored) |
| Source archive (`B13.zip` with the EXR passes, `Dashboard.zip`) | `room-private/source/` or anywhere outside the repository | **No** (ignored) |

### 0.1 Installing the private package

```sh
# development machine (from the repository root)
python3 tools/room-package/install_room_package.py \
  --dashboard /path/to/Dashboard.zip --b13 /path/to/B13.zip \
  --dest frontend/room-private/b13 --with-references

# Raspberry Pi (Phase 6; the service reads ROOMOS_ROOM_ASSETS_DIR)
python3 tools/room-package/install_room_package.py \
  --dashboard Dashboard.zip --b13 B13.zip --dest /var/lib/room-os/room-private/b13
```

The installer copies only `dashboard.json`, the lookup, each view's `layers`/`hits`/`ceiling`
images at 480 and 960 px, one static "all off" picture per view and the two B13 manifests; it
checks the zones (L01–L09, L10/L11 retired), views, poster order and image sizes, and writes
`package-info.json` with checksums. `--check-only` validates without copying. EXR files are never
copied. Settings → Room view shows whether the package is installed and valid ("Check again"
re-reads it after an install).

The service serves the package at `/room-private/…` from `ROOMOS_ROOM_ASSETS_DIR` (only `.png`,
`.webp` and `.json`, no caching, local network only). It is never bundled into a build.

### 0.2 Reviewing the real artwork locally (private preview)

```sh
cd frontend
VITE_ROOM_PACKAGE=room-private/b13 npm run dev        # simulator + real artwork, http://localhost:5173
# or against the real service:
npm run build:pi && (cd ../backend && uv run room-os)  # serves frontend/room-private by default
# picture check against the Blender references (needs --with-references):
#   http://localhost:5173/room-verify.html?base=room-private/b13&refs=room-private/b13/reference&ceiling=1
```

This runs only on the machine that holds the package. The artifact build (`npm run
build:artifact`, the hosted Claude preview) refuses `VITE_ROOM_PACKAGE=room-private/…` and always
uses the synthetic package. Do not publish screenshots of the private preview.

## 1. What is in the repository today

| Item | Where | Status |
|---|---|---|
| Placeholder room package | `frontend/public/room/placeholder/` (2 viewpoints × night/day backgrounds, 70 surface masks: 35 per viewpoint) | **Placeholder.** Generic box room with invented furniture positions, not to scale. Every background image says "PLACEHOLDER ROOM" |
| Placeholder manifest | `frontend/src/room/placeholder-room.json` | Generated, `placeholder: true` everywhere |
| Generator | `frontend/tools/placeholder-room/` (`npm run room:placeholder`) | Deterministic CPU renderer; about 45 s on the development machine |
| Renderers | `frontend/src/room/renderers/` | CSS compositor (default) and static canvas |
| Personal artwork | Git-ignored folders `frontend/room-private/` and `room-private/` | Empty. Personal artwork is never committed without explicit owner approval (Q-27) |

## 2. The room package

A room is one **manifest** (JSON, schema 2) plus image files. The manifest is validated by strict Zod schemas in Phase 4 and by Pydantic from Phase 5. Unknown keys and out-of-range numbers are rejected.

```text
RoomManifest
├── viewpoints[]            1–8 camera views
│   ├── artwork             aspect, focal point, safe area, opaque|transparent,
│   │                       edgeFade, variants { night, day? }
│   ├── hotspots[]          one per device (or per element): normalized x, y
│   └── layers[]            per light element: up to 4 overlays
│       └── overlays[]      mask (image + box) or radial (procedural)
├── elements[]              visual light sources; several can belong to one device
├── model3d                 reserved for a future glTF/GLB model (§8); null today
└── version                 n, savedAt, by (the last 5 versions are kept)
```

**Devices and elements are separate.** A device is what ROOM OS controls (for example "Accent B", one IR receiver). An element is something that lights up on the picture (for example each of three picture lights). Accent B drives three elements, and Accent A drives two monitor light bars. Changing the artwork never changes devices, scenes or routines.

### 2.1 Coordinates

All positions are normalized to the artwork: x and y in [0, 1] from the top-left corner. The same numbers work at every screen size. `frontend/src/room/fit.ts` converts them to screen pixels for the renderers, the hotspots and the editor, so everything stays aligned when the window changes size (tested in `e2e/room.spec.ts`).

### 2.2 Asset paths

`src` is either a relative path inside the app (`room/placeholder/front-night.webp`) or `local:<id>` for an image imported into this browser (M7). Remote URLs and data URIs are rejected by the schema: artwork never loads from the internet.

## 3. Images

| Image | Required | Format |
|---|---|---|
| Night background (every light off) | Yes | 3 : 2, at least 1536 × 1024, sRGB, WebP or PNG. No text, logos or people. Fixtures visible but off; faint ambient light |
| Day background | Recommended | Same framing; daylight; lamps off |
| Masks, one per element and surface | Recommended | White RGB with the light in the **alpha** channel, cropped to its bounding box, half resolution or less |
| Transparent render | Optional | PNG or WebP with alpha; set `artwork.background: "transparent"` (§6) |

Full artwork guidance (viewpoint, composition, lit passes, what waits for measurements): `ROOM_VISUALIZATION_PLAN.md` §9.

### 3.1 Masks are surfaces, not blobs

A light is drawn as the light it throws on **surfaces**: the ceiling around a fixture, the wall behind the bed, the floor under the desk, the furniture it reaches. The manifest records each mask's surface (`ceiling`, `wall`, `floor`, `furniture`, `fixture`, `other`), so the editor can show and adjust them separately. The placeholder masks were computed this way (§4); the owner's masks can be painted or derived from lit passes.

Radial overlays (`type: "radial"`) remain for quick placement before a mask exists. They are marked placeholders and should be replaced by masks.

### 3.2 How the picture is composed

```text
picture = background + Σ elements ( colour × intensity × weight × mask )
```

- **Colour** comes from the device state (RGB, colour temperature or a static colour for effects; animated effects are never animated on the picture).
- **Intensity** is `0.15 + 0.85 × (brightness / 100)^0.75`, × 0.85 when the state is only assumed, × 0.35 on the day background. Off, unknown and offline lights add nothing; their hotspots show the state instead.
- While a command is in flight the picture moves towards the requested state, and the hotspot marker is dashed until the command finishes.
- **CSS renderer** (default): the background `<img>`, then one `<div>` per element with `background-color` = colour, the element's masks as a `mask-image` list and `opacity` = intensity. The lights group and each element use `mix-blend-mode: plus-lighter` (additive; `screen` where unsupported). Changes animate with a CSS transition (`--dur-light`) and then nothing runs.
- **Static renderer** (`Room quality: static`): one 2D canvas drawn with `globalCompositeOperation = "lighter"` only when something changes. No transitions, one layer for the compositor, no WebGL.

## 4. The placeholder generator

`frontend/tools/placeholder-room/` shows what a complete package looks like and keeps the masks exactly aligned with the backgrounds, because both come from the same geometry and camera.

- `scene.ts`: a 4 × 2.5 × 4.6 m box room with invented furniture boxes, ten light elements for the seven simulated devices, and two cameras (`front`, `corner`). None of it is a measurement of the real room.
- `generate.ts`: ray caster with ambient occlusion, a window light source and a sun patch for the day variant; ACES tone mapping; anti-aliased edges. For every element and surface it renders the light's contribution, blurs it within that surface only, converts it to alpha (`coverage × (1 − e^(−radiance × exposure))`), crops it to its bounding box and encodes WebP through the pre-installed Chromium.
- Output: about 640 KB of WebP for two viewpoints (backgrounds and masks). It also prints hotspot positions and checks that they are inside the safe area (`--check`).

Regenerate with `npm run room:placeholder` from `frontend/`. Output is deterministic.

## 5. Replacing the placeholder with the owner's artwork

Order of work (nothing here needs the real room measurements until step 4):

1. **Prepare the images** (§3) outside ROOM OS. Keep them private.
2. **Import** in the room editor (**M7**): *More › Room editor › Replace artwork*. Images are stored in this browser only (IndexedDB) and referenced as `local:<id>`. They are not uploaded anywhere. From Phase 5 the backend stores them under `/var/lib/room-os/room/` on the Pi.
3. **Developer route** (optional): put files in the git-ignored `frontend/room-private/` folder. That folder must never be committed or published. A dev-server route for it is added with the editor (**M7**).
4. **Place hotspots and masks** in the editor (**M7**): drag hotspots, assign each element's masks and surfaces, set weights, check the safe area. Final positions depend on the room survey (`ROOM_SURVEY_GUIDE.md`, Q-05 to Q-08); until then they stay labelled placeholders.
5. **Validate**: the editor refuses to save errors (unknown elements, hotspots outside the artwork, missing images) and warns about hotspots outside the safe area, overlapping touch targets at panel size and lights without overlays.
6. **Save**: each save is a new version; the last five can be restored. The manifest can be exported and imported as JSON (no images inside).
7. **Check** on the panel, a phone and a desktop: every light reachable, the list view still works, nothing flickers.

The image is never required. If artwork is missing or fails to load, the room view falls back to the list automatically, and the list view is always one tap away.

### 5.1 Exporting from Blender (owner's model, in progress)

The owner is building the room in Blender (2026-12-08). A 3D model is the best source for this package, because every image comes from one camera and lines up exactly, as with the placeholder generator (§4). Suggested export, per viewpoint:

1. **Camera:** 3 : 2 (e.g. 2400 × 1600, downscaled for the app; budget in `PERFORMANCE_BUDGET.md`), eye height and position as chosen in Q-23. Keep the important parts inside the safe area (x 15–85 %, y 10–90 %).
2. **Night background:** every light that ROOM OS controls is **off**; only faint ambient light (moon, standby LEDs) remains. Fixtures stay visible. A **day background** from the same camera is optional (Q-24).
3. **One pass per light element:** render each controllable light on its own, at a fixed reference colour (white) and brightness, with every other light off. In Cycles, **light groups** produce one pass per group from a single render `[REPORTED: Cycles light groups, Blender 3.2+; check in your version]`; rendering each light separately (the others hidden) gives the same result in any version. A strip that should glow on several surfaces can be split by surface (ceiling, wall, floor, furniture), as in §3.1.
4. **Convert each pass to a mask:** the light's contribution becomes the alpha channel (white RGB). The converter for this step is built when the renders exist, so it can be checked against them; the placeholder generator's formula (§4) is the starting point.
5. **Hotspots:** the projected 2D position of each fixture, normalized 0–1. Blender can export these from the camera, or they can be placed in the room editor.
6. **Optional GLB:** export the model as `.glb` and keep it with the renders. It is the source for the optional future 3D view (§8) and is not loaded by the app today.

Keep all of it outside Git (Q-27): the renders show the real room. The room editor and import (M7) are on hold until these files exist, so the tools match what Blender actually produces.

## 6. Transparent renders and multiple viewpoints

- **Transparent background:** with `background: "transparent"` the dashboard shows through the empty parts of the image, and the light layers are masked by the background's alpha so light never spills outside the room. `edgeFade` (0–0.3) softens the edges of opaque artwork into the dashboard instead.
- **Viewpoints:** up to eight. Each has its own artwork, hotspots and masks; devices and scenes are shared. The viewer switches with a segmented control; the choice is remembered per screen.
- **Fit:** the artwork is cover-fitted when the view's aspect ratio is between 1.05 and 1.875 and contain-fitted outside it, keeping the focal point in view (`RESPONSIVE_LAYOUTS.md` §6). Hotspots that end up outside the visible part are pinned to the edge; hotspots closer than one touch target merge into a cluster with a picker.

## 7. Privacy and storage

- Artwork derived from the private bedroom photographs is private. ROOM OS never uploads it.
- The repository contains placeholder art only. Committing personal artwork needs explicit owner approval (Q-27); the git-ignored folders exist so it cannot be added by accident.
- The private Claude preview (M9) is built with placeholder or synthetic art only; the build refuses a private package.
- The B13 package and its source archive stay outside Git (§0); `.gitignore` covers `*.zip`, `*.exr`, `**/B13/`, `**/Dashboard/` and `**/room-private/`.

## 8. Future 3D model (optional, not built)

The image renderer stays the primary view. A 3D view, if built later (Phase 9), plugs in without changing controls or state:

- **Same input.** A 3D renderer implements the same `RoomRenderProps` (`frontend/src/room/renderers/types.ts`): it receives one `DeviceLook` per device and never reads or changes device state. Hotspots, sheets and the list view are shared.
- **Manifest hook.** `model3d` (validated today, never loaded) holds the GLB/glTF path, a scale to metres, one camera per viewpoint (position, target, field of view) and light bindings from element ids to node names in the model. Element ids are the same as in the 2D layers, so scenes and devices need no changes.
- **Loading.** The 3D code and model are loaded lazily only when the 3D view is chosen; the default bundle never includes a 3D library. Target model budget: one optimized GLB (Draco or Meshopt), compressed textures, about 10 MB or less. `[ESTIMATE]`
- **Fallbacks.** If WebGL is unavailable, too slow on the Pi, or the model fails to load, the image view is used. The list view is always available.
- **2D from 3D.** A Blender model of the room would also be the best source of pixel-aligned lit passes for the 2D masks (`ROOM_MODEL_SPECIFICATION.md`).

Nothing in Phase 4 adds a 3D dependency.
