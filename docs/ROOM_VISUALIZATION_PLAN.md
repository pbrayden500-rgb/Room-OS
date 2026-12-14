# ROOM OS — Room Visualization Plan (hybrid image-based)

| | |
|---|---|
| Document version | 1.0 (Phase 3B) |
| Status | **PROPOSED, pending owner approval.** Approved direction: image-based hybrid visualization is the primary room view (Phase 3B directive §3) |
| Supersedes | The 3D-first plan in `ROOM_MODEL_SPECIFICATION.md`, which is kept as an **optional future** feature and as a record of room observations |
| Wireframes | `design/previews/viz-01-layers.png`, `viz-02-states.png`, `viz-03-responsive.png`, `panel-01-home.png`, `panel-11-room-editor.png`, `phone-01-home.png` |
| Last updated | 2026-12-13 (§0 added: B13 bedroom package) |

---

## 0. Update 2026-12-13: the B13 bedroom package

The owner's finished Blender visualization (B13) replaces the placeholder art for the bedroom.
Where this plan conflicts with B13, B13 wins (record: `docs/phases/PHASE-05-ROOM-INTEGRATION.md`).

- **Nine permanent zones, L01–L09** (not eleven). L01 entrance ceiling, L02 suspended desk,
  L03 suspended aquarium, L04 middle ceiling: brightness only. L05 monitor LED bars, L06 under-bed
  strip, L07 right / L08 middle / L09 left poster lights: brightness and RGB. L10 and L11 are
  **retired** (no light, marker, control or scene entry).
- **Two views**: `main_iso` ("Room", default) and `poster_wall` ("Posters"). Out-of-view lights
  still contribute. In the room view the poster wall is cut away, so the poster lights appear as a
  group (L09, L08, L07, left to right), never as markers.
- **Rendering**: one WebGL 1 pass per frame over a pre-rendered RGBE atlas (ambient plus one pass
  per zone), combined in linear Rec.709 as `ambient + Σ on · brightness · colour · pass`, then the
  AgX "Medium High Contrast" lookup. No glow overlays and no whole-image brightening. The CSS layer
  compositor below remains only for manifests without a lighting package (the old placeholder).
- **Fallbacks**: without the package, Home shows the light list and says the artwork is not
  installed; without WebGL, a static unlit picture with a note that it does not show lighting.
- The package is **private** and lives outside the repository (§9.5); tests and the hosted preview
  use a synthetic package with abstract shapes.

## 1. Decision summary

The Home screen shows the bedroom as a **high-quality architectural illustration** with live lighting painted on top of it. It is made from independent layers:

1. **Background artwork**: the room with every light **off**, in neutral or night illumination. One image per time-of-day variant.
2. **Light overlays**: one or more per light, each defined as *colour × mask × intensity* and added on top of the background at runtime.
3. **Hotspots**: one touch target per light, positioned with normalized coordinates.
4. **Chrome**: labels, summary text, sheets and badges, outside the image layers.

Each layer can be replaced without touching the others. The background is never "baked" with lights on, so any combination of lights, colours and brightness can be shown from one image. `[PROPOSED]`

Why this replaces the 3D-first plan:

| Concern | 3D room (previous plan) | Hybrid image (this plan) |
|---|---|---|
| Visual quality | Limited by modelling skill and Pi GPU; realistic lighting needs baking per light | As good as the artwork; illustration quality is decided by the owner's art |
| Pi 5 cost | WebGL scene, shadow/light maps, risk to frame rate and thermals (U-10) | A few composited image layers; can be pre-composited when idle |
| Owner control | Needs Blender skills | The owner and ChatGPT create the art; ROOM OS only needs the layers |
| Responsiveness | Camera framing per layout | Cover/contain fitting with a safe area (§7) |
| Risk | High (new pipeline, performance unknown) | Low; plain web technology |

3D stays possible later (§13).

## 2. Requirements covered

| Directive requirement | Where |
|---|---|
| High-quality architectural background images | §9 artwork specification |
| Replaceable artwork | §8 editor "Replace artwork", §10 manifest |
| Normalized hotspot coordinates | §3 |
| Individually selectable fixtures | §6 hotspots, clustering |
| Separate transparent lighting masks or overlays | §4 |
| Dynamic RGB, brightness, warm/cool white | §5 |
| Smooth transitions | §5.4 |
| Day/night appearance | §5.5 |
| Responsive scaling | §7 |
| Editable placement mode | §8 |
| Accessible alternative controls | §11 and `ACCESSIBILITY_SPECIFICATION.md` |
| Unlit/neutral background, lights not baked in | §1, §9 |
| Geometry and coordinates not finalized until measured | §9.4, `ROOM_SURVEY_GUIDE.md` |
| Placeholder assets clearly labelled | `design/assets/`, "PLACEHOLDER ART" tag on every room view |

## 3. Coordinate system

- All layers share one **artwork space**: `x` from 0 (left edge of the background) to 1 (right edge), `y` from 0 (top) to 1 (bottom). Coordinates are independent of pixel size, so a higher-resolution replacement image with the same framing keeps every hotspot and overlay in place.
- The artwork's aspect ratio is stored in the manifest (recommended **3:2**, see §9). Overlay sizes `w` and `h` are fractions of the artwork's width and height.
- Rotation is in degrees, clockwise, around the overlay's centre.
- Coordinates are stored with **4 decimal places** (0.1 px precision on a 1536 px-wide image, finer than any touch).
- When artwork is replaced with **different framing**, the editor flags every hotspot and overlay as "needs review" (§8.3) rather than silently keeping misplaced positions.

Mapping to the screen (cover fit, centred on the focal point `fx, fy`):

```text
scale  = max(containerW / artW, containerH / artH)        // cover; min(...) for contain
stageW = artW * scale ; stageH = artH * scale
offX   = clamp(containerW/2 - fx*stageW, containerW - stageW, 0)
offY   = clamp(containerH/2 - fy*stageH, containerH - stageH, 0)
screenX = offX + x * stageW ; screenY = offY + y * stageH
```

The wireframes implement the centred case in pure CSS (`aspect-ratio` plus container query units). Phase 4 implements the formula above in one tested utility so hotspots, overlays and the editor share it.

## 4. Light overlays

### 4.1 Overlay types

| Type | Source | Quality | Cost to produce | Use |
|---|---|---|---|---|
| **Procedural** | Parameters only: shape (ellipse), size, rotation, falloff curve | Good for soft pools and halos | None; edited in the room editor | **Default** for every light; works before any art exists |
| **Painted mask** | Greyscale image (white = full light), placed by a bounding box | Very good; follows furniture and walls | Low to medium; can be painted over the background | Strip wash along a wall, light cut off by furniture |
| **Light pass** | Derived from a "lit" image of the same scene: `mask = luminance(lit) − luminance(unlit)`, normalized | Best; true shading | High; needs pixel-consistent lit/unlit pairs | Only if the artwork tool can produce consistent pairs (§9.3) |

A light can have several overlays, each with its own type and weight. Example for a ceiling fixture: a bright **fixture core**, a **halo** on the ceiling and a soft **pool** on the floor and walls (as in the wireframes).

### 4.2 Compositing model

```text
final = background + Σ over lights i, overlays j of ( colour_i × intensity_i × weight_ij × mask_ij )
```

Light adds up, so blending is **additive**. Two lights on the same wall get brighter and mix colours, as real light does.

**Primary implementation (CSS, Phase 4):**

- Each overlay is an absolutely positioned element in artwork space.
- Procedural overlays: `background: radial-gradient(closest-side, rgb(c / a0), … , transparent)`.
- Mask overlays: `background-color: rgb(c)` with `mask-image: url(mask.webp)`. Masks are stored with the light in the **alpha channel** (white RGB, alpha = intensity), because alpha masks work in every target browser without `mask-mode: luminance`. The import tool converts greyscale masks to alpha. `[PROPOSED]`
- Every overlay uses `mix-blend-mode: plus-lighter` (additive) inside an isolated stacking context; `opacity` carries the intensity.
- Support: `plus-lighter`, container query units and CSS trigonometric functions are supported by the Chromium used to render the previews (158). `[VERIFIED in this environment]` Safari support for `plus-lighter` is reported in browser-compatibility data. `[REPORTED; NEEDS-TEST on the owner's iPhone]` Fallback where unsupported: `mix-blend-mode: screen`, which is softer but similar.

**Known limitation:** CSS blends in gamma-encoded sRGB, not linear light, so bright overlaps clip a little early and colours mix slightly differently from reality. That is acceptable for an illustration. `[ASSUMPTION]`

**Optional compositor (only if needed):** one WebGL2 fragment shader that decodes the background and masks to linear light, adds the contributions, applies a soft tone curve and re-encodes. It is more physically correct and draws in one pass. WebGL2 is available in the preview Chromium `[VERIFIED in this environment]`; on the Pi it is `[NEEDS-TEST]` (U-10). It is used only if the CSS version looks wrong or measures too slow on the Pi.

**As built in Phase 4 (M3):** the masks of one element that share a weight are combined in **one** layer (a comma-separated `mask-image` list over the union of their boxes), so ten elements cost ten blend layers rather than one per mask. The lights group is its own blend context with `plus-lighter`, so overlapping lights add up before the sum is added to the background. Placeholder masks are per surface (ceiling, wall, floor, furniture) and computed by the generator in `frontend/tools/placeholder-room/`; see `ROOM_ARTWORK_INTEGRATION.md`. `[VERIFIED in the development Chromium; NEEDS-TEST on the Pi and the owner's iPhone]`

**Static fallback:** if layer compositing is slow on the Pi, the client pre-composites the current state into one bitmap (Canvas 2D `globalCompositeOperation = "lighter"`) **when state changes**, then shows the bitmap. Lighting state changes rarely, so this costs almost nothing at rest. Implemented in M3 as the **Room quality: static** preference (`CanvasRoomRenderer`); whether the Pi needs it is `[NEEDS-TEST]`.

### 4.3 Mask resolution and memory

- Masks are soft, so they can be stored at **half the background resolution or lower** and cropped to their bounding box at import.
- Decoded image memory estimate (RGBA, 4 bytes/pixel): a 2400 × 1600 background is about 15.4 MB, so two variants are about 31 MB; seven lights with two cropped masks each at about 0.25 MP is about 14 MB. **Total target ≤ 64 MB** of decoded images. `[ESTIMATE]`

## 5. Colour, brightness and state on the image

### 5.1 Colour

| Device capability | Overlay colour |
|---|---|
| RGB (e.g. the L06 strip) | The device's RGB value |
| Colour temperature | Kelvin converted to an RGB approximation (table below) |
| Fixed preset colours (IR remotes) | The preset's approximate RGB, defined in the device profile |
| White-only / unknown capability | Neutral warm white (2700 K) |

Kelvin to RGB approximations used by the wireframes `[ASSUMPTION; approximate blackbody values, tuned by eye later]`:

| Kelvin | RGB |
|---|---|
| 2700 K | 255 167 87 |
| 3000 K | 255 180 107 |
| 4000 K | 255 209 163 |
| 5000 K | 255 228 206 |

Phase 4 interpolates between table points. The image is a **representation**, not a colour-accurate render: a real strip's "white" or a cheap IR bulb's "green" will not match the screen exactly.

### 5.2 Brightness to intensity

Overlay intensity is not linear in brightness percent, otherwise a 10 % light would be invisible on screen. Proposed curve `[PROPOSED; tune with the owner]`:

```text
intensity = 0                                   if off
intensity = 0.15 + 0.85 × (brightness / 100)^0.75   if on
```

Lights with **step-only** brightness (IR remotes) map their assumed step (e.g. 3 of 5) to a percentage.

### 5.3 State rendering

| State | Overlay | Hotspot |
|---|---|---|
| On, confirmed | Full intensity | Filled with the light's colour, glow ring |
| On, **assumed** | Intensity × 0.85 | Filled, **dashed** ring (also dashed when off and assumed) |
| Off | None | Dark fill, solid ring |
| **Unknown** | None | Dashed amber ring with "?" |
| Pending (command in flight) | Animates towards the requested state | **Dotted** ivory ring until the command finishes (no repeating animation: the Phase 4 directive rules out continuous loops) |
| **Offline** | None | Red ring with a slash |
| Simulated | As above | Global "SIMULATION" badge in the status strip; "SIM" chip in the device sheet and lists |

State never relies on colour alone: each state also differs in ring pattern or glyph (`ACCESSIBILITY_SPECIFICATION.md` §5).

### 5.4 Transitions

- Overlay opacity and colour transition over `--dur-light` (700 ms), eased `--ease-in-out`.
- When a scene has its own fade time, the image follows it up to 1.5 s, then settles; the image never lags the device by more than the device fade. `[PROPOSED]`
- Reduced motion: 150 ms cross-fade, no pulsing.
- Only `opacity` and `transform` animate, so transitions stay on the compositor.

### 5.5 Day and night

- Up to three background variants: **night** (default; unlit, neutral moonlight level), **day** (daylight, still with lamps off) and optionally **dusk**.
- Variant selection: automatic by sunrise/sunset if a location is configured (stored on the Pi only, Q-12), otherwise a fixed schedule (07:00–18:00 day), plus a manual "Day view" toggle for preview.
- Cross-fade between variants over 700 ms.
- In daylight, lamps are less visible, so overlay intensity is scaled by a **daylight factor** of 0.35. `[PROPOSED]`
- The night variant must not be pitch black: room edges and furniture should be faintly readable so the screen still makes sense with every light off (see `viz-02-states.png`, "All off").

## 6. Hotspots

- One hotspot per light at its fixture (or, for strips, at a representative point along the strip).
- **Hit area** is always a fixed touch size and never scales with the image: 60 CSS px on the panel, 48 on tablets, 44 on phones and desktop. The visible marker is small (16 px; 26 px for a cluster), as the Phase 4 directive asked: small visible markers, large invisible targets.
- **Marker modes** (per-screen preference): *always* (every marker), *selected* (only the selected light's marker) and *hidden* (no markers). Touch targets stay active in every mode, and keyboard focus always reveals the marker. Implemented in M3.
- The name label is shown only for the selected light (a calm image); every name is in the list view.
- **Clustering:** if two hotspot centres are closer than the minimum hit size on the current screen, they merge into a **cluster hotspot** showing a count ("4") and a summary label ("Ceiling · 2 on"). Tapping a cluster opens a small picker listing its lights. Clusters are recomputed on resize. The phone wireframe shows the four ceiling fixtures as one cluster (`phone-01-home.png`). `[PROPOSED]`
- Label collision: when labels overlap, the selected light's label wins, then lights that are on, then by list order; hidden labels remain available through the list view.
- **Update 2026-12-14 (owner request):** on Home the room is a **picture only**. It shows labels and state but has no tap, long-press or focus targets; every control is in the light list beside it. The behaviour below now applies only to the scene editor's preview (tap picks the light; no long-press there).
- Tap behaviour: tap opens the device sheet (M4; in M3 it selects the light in the list). **Long-press (550 ms)** toggles power directly, with a progress ring; moving more than 10 px cancels it, a long-press never also counts as a tap, and a light whose state is unknown is never toggled (the sheet asks for on or off instead). Approved in the Phase 4 directive; can be turned off per screen.

## 7. Responsive fitting

- The room uses **cover fit** by default: it fills its container and crops the edges. The editor and the accessibility "show whole room" option use **contain fit**.
- The manifest defines a **focal point** (default centre) that cover-fit keeps in view.
- **Safe area:** every light and important feature must sit inside x 15–85 %, y 10–90 % of the artwork. With 3:2 artwork, this stays visible in any container whose aspect ratio is between **1.05 : 1 and 1.875 : 1** (1.5 × 0.7 and 1.5 ÷ 0.8; corrected in Phase 4 from 2.0 : 1, which would crop the vertical safe area; checked by `frontend/src/room/fit.test.ts`).
- **Layout rule:** every layout keeps the room container within 1.05 : 1 to 1.875 : 1. Containers outside the range switch to contain fit; the empty space is the dashboard background, and the image's edges fade into it (`artwork.edgeFade`), because the Phase 4 directive asked for the room to blend into the dashboard without a card. The first desktop draft broke this rule (a tall, narrow hero cropped the LED strip off-screen) and was corrected; see `RESPONSIVE_LAYOUTS.md` §6.
- Hotspots outside the visible region (only possible if art ignores the safe area) are pinned to the nearest edge with a dimmed marker, so no light becomes unreachable.

## 8. Room editor (placement mode)

Screen **R-01** (`panel-11-room-editor.png`). It is protected by the owner PIN and recommended on desktop (mouse precision) but fully usable on the panel.

### 8.1 Functions

| Function | Behaviour |
|---|---|
| Move hotspot | Drag; snaps to 0.5 % steps; nudge pad moves 1 px (or 10 px with the "×10" toggle) |
| Edit overlay | Select a light's overlay to show handles: move, resize (4 side handles), rotate, falloff; strength slider |
| Overlay type | Procedural or mask image; import a mask (PNG/WebP, greyscale or alpha) |
| Add/remove overlays | A light can have up to 4 overlays |
| Hit preview | Shows the real touch area of every hotspot and flags overlaps |
| Safe area | Dashed guide (x 15–85 %, y 10–90 %) |
| Focal point | Drag a crosshair; previews panel/phone/desktop crops side by side |
| Preview states | All off, all on (warm), each light alone ("solo"), any saved scene; day/night |
| Replace artwork | Import wizard (§8.2) |
| Rename and configure | Light display name, icon, group, hotspot label position |
| Save / discard | Saves atomically as a new layout version; keeps the last 5 versions for rollback |
| Export / import | A room package (`.zip` with manifest and assets) for backup or moving to a new Pi |

### 8.2 Replace-artwork wizard

1. Choose files: night background (required), day background (optional), masks (optional).
2. Validate: image type (PNG, JPEG, WebP, AVIF), dimensions (≥ 1536 px wide), aspect ratio (warn if it differs from the current artwork by more than 1 %).
3. **Re-encode on the server**: decode, strip all metadata (EXIF, GPS, camera data), convert to sRGB, and write WebP (quality about 85) plus a downscaled phone variant. The original upload is discarded. `[PROPOSED]` (see `SECURITY_PLAN.md` §12)
4. Preview the new art with current hotspots and overlays; if the framing changed, every position is marked "needs review".
5. Confirm, which saves a new layout version.

### 8.3 Validation rules

- Every light has exactly one hotspot inside the artwork bounds.
- Warnings: a hotspot outside the safe area; hit areas overlapping at the panel size (clustering will apply); a light with no overlay.
- A layout with errors cannot be saved; warnings can be saved.

## 9. Artwork specification for the owner's final art

The owner creates the final artwork separately (with ChatGPT or other tools). ROOM OS does not create the final artwork. This section defines what the software needs.

### 9.1 Required images

| Image | Required | Spec |
|---|---|---|
| Night background (all lights off) | **Yes** | 3:2 landscape; minimum 1536 × 1024, preferred 2400 × 1600 or larger; sRGB; no text, logos or watermarks; no people; every fixture visible but **off**; faint neutral ambient light so the room reads in the dark |
| Day background | Recommended | Identical framing and perspective; daylight; lamps off |
| Dusk background | Optional | As above |
| Per-light masks | Optional | Greyscale, same aspect; can be half resolution; white = where the light falls |
| Per-light lit passes | Optional | Same image with **only that light on**, pixel-aligned with the night background (§9.3) |

Why 3:2: it fits the panel hero (about 1.1 : 1), the phone card (about 1.5 : 1) and the desktop hero (1.5 : 1 by design) with modest cropping, and it is a common landscape output size of image-generation tools (1536 × 1024 is one documented size for OpenAI image models `[REPORTED]`). A 1536 × 1024 image is enough for the 1280 × 720 panel; larger is better for desktops.

### 9.2 Composition guidance

- **Viewpoint:** one fixed camera, ideally the way the room is seen from the bed or the doorway, slightly elevated, with all seven lights visible. The ceiling fixtures need to be visible, so a wide view with some ceiling is required.
- Keep every light inside the safe area (§7).
- Avoid strong baked highlights near lamps: the overlay adds the light.
- Keep large areas of wall, ceiling and floor near each lamp visible, so glows have something to land on.
- Keep the style consistent across variants (same line weight, palette and texture).

### 9.3 Lit passes and AI tools

Light passes need the lit and unlit images to be **pixel-aligned**: the same furniture, the same edges. Image generators often change details between generations, which would make the difference images noisy. `[ASSUMPTION]` Therefore:

- The default plan uses **procedural overlays plus optional painted masks**, which need only the single unlit image.
- Lit passes are used only if the owner's tool can edit one image in place (in-painting just the light) without redrawing the rest. The import tool checks alignment and rejects pairs whose unlit regions differ too much.

### 9.4 What must wait for measurements

Superseded for the bedroom by the B13 package (2026-12-13, §0): zone positions, hit masks and passes come from the owner's Blender model. Which physical controller drives each zone is still `[NEEDS-TEST]` on the real hardware.

### 9.5 Privacy

- Artwork derived from the private bedroom photographs is **private**. ROOM OS never uploads it anywhere.
- Using an external AI tool with the photos is the owner's own decision and outside ROOM OS.
- Storage: the final artwork lives on the Pi (`/var/lib/room-os/room/`) and in its backups. Committing it to the private repository needs explicit owner approval (open question Q-27). During Phase 4, the developer can load private art from a git-ignored folder; the repository keeps only placeholder art.

## 10. Room manifest (schema 2, implemented)

The Phase 3B draft (schema 1, lights keyed by device id) was replaced in Phase 4 by **schema 2**, which separates devices from visual elements and supports several viewpoints, transparent artwork, surface-tagged masks and a reserved 3D model block.

- Source of truth: `frontend/src/contracts/room.ts` (strict Zod; unknown keys rejected, every number bounded).
- JSON Schema: `docs/api/RoomManifest.schema.json` (generated; a test fails if it is stale).
- Structure, coordinates, asset rules and the replacement procedure: `ROOM_ARTWORK_INTEGRATION.md` §2–5.
- From Phase 5 the backend validates the same shape with Pydantic.

## 11. Accessible alternatives

- The room image is decorative (`alt=""`); everything it shows is also available as text and controls.
- Home has a **List** toggle on the room view (`panel-01-home.png`) that swaps the image for a light list with the same controls.
- Hotspots are real buttons with labels such as "Ceiling 1, on, 75 percent, 2700 kelvin, assumed state".
- A room summary line ("4 on · 2 assumed · 1 unknown") sits under the image.
- Details: `ACCESSIBILITY_SPECIFICATION.md`.

## 12. Testing

| Test | Level | Phase |
|---|---|---|
| Cover/contain mapping, focal clamping, safe-area checks | Unit (Vitest), property-based on random sizes | 4 |
| Clustering and label-collision rules | Unit | 4 |
| Kelvin interpolation, intensity curve | Unit | 4 |
| Manifest validation (bounds, unknown keys) | Unit (TS) / pytest (Phase 5) | 4/5 |
| Visual regression: presets × panel/phone/desktop | Playwright screenshots | 4 |
| Hotspot hit testing at 1024 × 576, 853 × 480, 390 × 844 | Playwright | 4 |
| Editor round-trip (move, save, reload, rollback) | Playwright | 4 |
| Upload re-encoding strips metadata | pytest | 5 |
| Compositing frame rate and memory on the Pi | Manual + scripted, `[NEEDS-TEST]` | 6 |

## 13. Future 3D (optional)

`ROOM_MODEL_SPECIFICATION.md` remains as the plan for an optional 3D view. If built, Blender renders would also be the best source of pixel-perfect lit passes for this 2D system. A 3D view would be a separate, optional mode behind a setting and would never replace the image view or the list.

## 14. Open questions

| ID | Question |
|---|---|
| Q-23 | Which viewpoint should the final artwork use (from the bed, from the door, or from the desk)? |
| Q-24 | Is a day variant wanted, or only night? |
| Q-25 | Should the fish tank glow appear in the art (it is not a controlled light)? |
| Q-26 | Should long-press on a hotspot toggle power, or only open the sheet? |
| Q-27 | May the final room artwork be committed to the private repository, or should it live only on the Pi and in backups? |
