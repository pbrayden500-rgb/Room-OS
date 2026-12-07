# ROOM OS — Interactive Room Model Specification (3D, optional future)

| | |
|---|---|
| Document version | 1.1 (Phase 3B) |
| Status | **Superseded as the primary room view.** In Phase 3B the owner made the **image-based hybrid visualization** primary (`ROOM_VISUALIZATION_PLAN.md`, AD-10). This document is kept for two reasons: §2 records what the reference photos show (still valid for the artwork and survey), and the 3D plan in §4–§12 is the basis for an **optional future** 3D view. Geometry is **not** final until measurements are confirmed |
| Last updated | 2026-12-07 |

> **Read first:** for the current room view, see `ROOM_VISUALIZATION_PLAN.md`. For the measurements to collect, see `ROOM_SURVEY_GUIDE.md` (it replaces the checklist in §3 below). Where this document says "2D fallback", the current design uses the **list view** as the always-available alternative.

---

## 1. Purpose

The Home screen's hero is an interactive representation of the owner's real bedroom. Lights appear where they physically are, can be tapped to open their controls, and visibly change the room's lighting when their state changes. It must look premium and architectural, like the reference image's night-time cut-away render, while running acceptably on a Raspberry Pi 5. It must always have a 2D fallback.

## 2. What the reference photos show

The photos are `docs/references/02-bedroom-bed-side.png` and `03-bedroom-desk-side.png`. Both are phone screenshots of edited images that contain **AI-generated shelf suggestions and annotations**. Anything that may be AI-added is marked "uncertain" below.

### 2.1 Architecture and materials

| Element | Observation | Confidence |
|---|---|---|
| Walls | Horizontal **natural pine tongue-and-groove planks** on most walls; at least one **white drywall** wall (the poster wall; the right wall in the desk view) | High |
| Ceiling | **Pine plank ceiling** with **exposed beams or joists** running across the room | High |
| Floor | **Grey concrete** (polished or sealed), with a **jute/natural-fibre rug** under and in front of the bed | High |
| Trim | Natural wood door casing and baseboards on the drywall | High |
| Doors | A wood-cased doorway in the bed view (opening to a grey-walled hallway with a white door); a **white double shaker-style closet door** plus a single white door next to it in the desk view | High |
| Windows | **None visible** in either photo | Unknown, needs confirmation |
| Character | The concrete floor, exposed joists and lack of visible windows suggest a lower-level or basement room `[ASSUMPTION]` | Medium |

### 2.2 Furniture and objects

| Object | Observation | Confidence |
|---|---|---|
| Bed | Black upholstered frame with a rounded headboard, white duvet, mixed pillows; head against the pine wall | High |
| Nightstand | Small white drawer unit beside the bed | Medium |
| Wall tapestry | Black fabric tapestry with a printed graphic above the bed | High |
| Porsche posters | **Three framed posters** in a row on the white wall | High (confirmed by the owner) |
| Guitar | Acoustic guitar wall-mounted on the pine wall near the corner | High (confirmed by the owner) |
| Fish tank | Aquarium on a black metal stand near the bed and the pine wall, lit blue/violet | High (confirmed by the owner) |
| Computer desk | L-shaped desk (dark wood top, black frame) in a corner, with a monitor and laptops | High (confirmed by the owner) |
| Office chair | Black mesh office chair | High |
| Stool | Tall black stool near the closet | Medium |
| Dresser / cabinetry | Long, low dark-grey cabinet with a dark top along the white wall | High (dresser confirmed by the owner) |
| Bean bag | Patterned bean bag near the foot of the bed | Medium |
| Laundry basket | White basket by the closet | Low (transient object) |
| **Floating shelves** above the posters, door, desk and dresser, and in the corner | Shown with plants, models and LED underlighting, but **labelled as suggestions**; the owner states some shelves don't exist | **Uncertain. Excluded until confirmed** |
| LED strip glow under shelves | May be AI-generated along with the shelves | **Uncertain** |

### 2.3 Lights visible in the photos

| Observation | Notes |
|---|---|
| A **rectangular bar-style flush ceiling fixture** is visible in each photo (bed view: above the bed area; desk view: near the closet) | These may be two of the four RF ceiling lights. **Which device is which is unknown.** |
| The owner reports **four ceiling lights** and **three LED lighting systems** | Positions of the other two ceiling lights, the two IR LED lights and the Govee strip are **unknown** |

## 3. Information needed before final geometry

The owner provides these, ideally in one measuring session. They become the **Room Survey** checklist in Phase 4.

1. Room dimensions: length, width and ceiling height (to beams and to ceiling boards).
2. A floor plan sketch: which wall each feature is on, and door and closet positions and widths.
3. Window locations and sizes, if any.
4. Beam direction, spacing and depth.
5. Furniture footprint and position: bed, desk, dresser, fish tank stand, nightstand, bean bag.
6. **Exact position of each of the 7 lights**, with the device ID (L-01 to L-07) matched to the physical fixture.
7. Which shelves actually exist, if any.
8. Planned position of the touchscreen enclosure and the IR blaster.
9. Optional: whether the owner's iPhone has a **LiDAR** sensor. A *local-processing* scanning app could speed this up, but only with explicit approval and no cloud upload (see §10).

## 4. Coordinate system and data model

- Units are **metres**, right-handed, **Y up**.
- Origin is the floor-level corner where the bed-side pine wall meets the door wall. This is provisional and will be fixed in the survey.
- Room layout is stored as **data** (JSON), separate from the visual mesh, so device and furniture positions can be edited in-app (MDL-07).

```json
{
  "version": 1,
  "room": { "width": 0, "depth": 0, "height": 0, "beams": [] },
  "walls": [{ "id": "north", "material": "pine" }],
  "openings": [{ "id": "door-main", "wall": "west", "x": 0, "width": 0, "height": 0 }],
  "furniture": [{ "id": "bed", "model": "bed-01", "position": [0,0,0], "rotationY": 0 }],
  "lights": [{ "deviceId": "L-04", "position": [0,0,0], "mount": "ceiling",
               "shape": "bar", "influence": { "radius": 0 } }]
}
```

All values are zero placeholders until the survey is done.

## 5. Visual presentation

- **Default view:** isometric-style **perspective** with a narrow field of view, looking down into the room with the **ceiling removed** and the two nearest walls cut away, as in the reference's architectural cut-away.
- **Camera:** limited orbit (about ±35° yaw from the default view, pitch 25°–65°), zoom limits, and a smooth return to the default. Double-tap resets the view.
- **Day and night:** night is the default (warm interior glow, dark surroundings). Day mode uses brighter neutral ambient light. Without windows, "day" is a presentation preference rather than daylight simulation.
- **Style:** realistic but restrained: pine texture, concrete, matte black furniture. Simplified decorations (posters as framed planes, the guitar as a low-poly silhouette). **No cartoonish shapes.**

## 6. Dynamic lighting technique

Real-time shadowed dynamic lights scale poorly on a Pi-class GPU. **Proposal `[PROPOSED; benchmark in Phase 4/6]`: per-light baked light layers.**

1. In Blender, bake **one lightmap per light** (L-01 to L-07) at unit white intensity, plus one ambient (night) layer and one day layer.
2. Pack the grayscale light layers into the RGB(A) channels of a few textures (e.g. three lights per texture, so about 3 textures in total).
3. A custom shader computes, per pixel:
   `final = albedo × (ambient + Σᵢ colorᵢ × intensityᵢ × layerᵢ)`.
   Each light's colour (RGB or Kelvin converted to RGB) and brightness are uniforms updated from ROOM OS state.
4. Emissive surfaces (fixture diffusers, LED strip meshes) take each light's colour directly.

This gives soft, realistic per-light illumination, including **RGB colour bleed** and warm/cool white, at roughly the cost of a few texture lookups. There are no runtime shadows or light loops beyond seven uniforms.

**Assumed state:** for lights with assumed state, the hotspot ring is dashed and the light's contribution can render at a slightly reduced intensity. Users can turn this off in settings.

**Unknown state:** the light contributes nothing and the hotspot shows "?".

## 7. Performance strategy for the Raspberry Pi 5

Budgets are **targets** to verify on hardware (see `PERFORMANCE_BUDGET.md`).

| Lever | Target / approach |
|---|---|
| Geometry | ≤ 50k triangles total (initial budget) |
| Draw calls | ≤ 60, using merged static meshes and texture atlases |
| Textures | ≤ 1024² per atlas; KTX2/Basis compression; mipmaps |
| Lightmaps | Baked; 512²–1024² per packed layer |
| Model format | glTF 2.0 **GLB** with Meshopt or Draco compression, optimized with `gltf-transform` |
| Rendering | **Render on demand** (only on state or camera change); no continuous loop at idle |
| Resolution | Adaptive device pixel ratio (render at e.g. 0.75× while the camera moves, full when still) |
| Post-processing | None by default. Optional subtle bloom only if benchmarks allow |
| Shadows | None in real time (baked only) |
| Adaptive quality | An FPS monitor drops quality tiers (DPR, then effects, then the 2D fallback) |
| Loading | Lazy-loaded and code-split; the app is usable before the model loads |

Chromium's WebGL acceleration on the Pi 5 must be confirmed on the device (`chrome://gpu`). One community report describes very poor WebGL performance on a Pi 5 in a containerized browser, which shows why benchmarking early matters. `[REPORTED]`

## 8. 2D fallback (mandatory)

- An **SVG isometric or plan drawing** generated from the same layout JSON.
- The same hotspots and interactions; light glow drawn as radial gradients in each light's colour.
- Used when WebGL is unavailable, on FPS failure, in battery-saver mode, by user preference, or on small phones by default.
- The fallback also works as a **schematic** for device placement editing.

## 9. Asset pipeline (proposed)

```text
Room survey (measurements) → layout JSON
   → Blender blockout (from JSON dimensions) → materials (pine, concrete, black, white)
   → bake ambient + per-light layers → export GLB
   → gltf-transform (dedupe, meshopt, KTX2) → frontend/public/models/room.glb
   → runtime: R3F loads GLB + layout JSON; hotspots placed from JSON
```

- Blender source files (`.blend`) may be large. Whether to use Git LFS is an open question; see `OPEN_QUESTIONS.md`.
- Texture sources: CC0 material libraries (e.g. wood and concrete scans), credited in the repository.

## 10. Privacy

- All modelling is done **locally**. Bedroom photos and derived models are **not** uploaded to third-party services: no cloud photogrammetry and no online AI image tools without explicit owner approval.
- The finished model is part of the private repository and the private Pi installation only.
- If the prototype ever needs a hosted preview (e.g. for iPhone review), the hosting option must be approved first, and any public option must exclude the room model (see `OPEN_QUESTIONS.md`).

## 11. Phased delivery

| Phase | Deliverable |
|---|---|
| 3 (this) | This specification |
| 4 | **Blockout prototype:** simple boxes at approximate positions, the hotspot interaction, the light-layer shader proof of concept, the 2D fallback, and an FPS harness |
| 5 | Model refined from survey measurements; editable placement data |
| 6 | Measured on the Pi: quality tiers tuned; budgets confirmed or revised |
| 8–10 | Final polish (materials, bake quality), verified against real light positions |

## 12. Acceptance criteria (for the final model)

1. Matches the surveyed room within ±10 cm for walls, doors and major furniture.
2. Every light's hotspot sits at its real location and opens the right device.
3. Visual response to a state change appears within 100 ms of the state update (render-on-demand frame).
4. Interactive frame rate meets `PERFORMANCE_BUDGET.md` on the Pi during camera movement; at idle the GPU and CPU impact is negligible.
5. The 2D fallback is reachable and fully functional.
6. No AI-suggested shelves or decorations appear unless the owner confirms they exist.
