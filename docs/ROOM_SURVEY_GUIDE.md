# ROOM OS — Room Survey Guide (for the owner)

| | |
|---|---|
| Document version | 1.0 (Phase 3B) |
| Status | Ready to use. Answers open questions Q-05 to Q-09, Q-23 to Q-25 |
| Time needed | About 45–60 minutes |
| Related | `ROOM_VISUALIZATION_PLAN.md` §9 (artwork spec), `ROOM_MODEL_SPECIFICATION.md` §2–3 (what the reference photos already show) |
| Last updated | 2026-12-07 |

ROOM OS does not finalize the room layout, furniture or light positions until you provide these measurements and confirm where each light is. This guide lists exactly what to measure and photograph, and how to share it safely.

**Safety:** measure from the floor with a tape measure. Do not open any light fixture, ceiling box or mains-powered device, and do not stand on furniture; use a stable step stool for ceiling measurements or estimate them instead.

---

## 1. What you need

- A tape measure (metric or imperial; just say which).
- Your iPhone camera.
- The seven remotes.
- Optional: painter's tape and a marker to label fixtures temporarily.

## 2. Coordinate convention

Stand in the doorway facing into the room. That wall is the **front wall**.

- **x** runs left → right along the front wall, from the **left wall**.
- **y** runs from the front wall → back wall.
- **z** is height above the floor.

Write all positions as distances from the **left wall (x)** and the **front wall (y)**, plus height **(z)**. A rough sketch with these labels is very helpful.

## 3. Room shell

| Item | Value | Notes |
|---|---|---|
| Room width (left wall → right wall) | | |
| Room depth (front wall → back wall) | | |
| Ceiling height | | Pine ceiling; note if it slopes |
| Beams: count, direction, depth below ceiling, spacing | | The photos show beams `[USER-OBSERVED in references]` |
| Door(s): wall, distance from corner, width | | |
| Closet: wall, position, width, door type | | |
| Windows (if any): wall, position, width, height, sill height | | Q-05 |
| Wall materials per wall | | Pine / drywall |
| Floor | | Concrete + rug size and position |

## 4. Furniture footprints

For each item: wall it is against, x/y of one corner, width × depth × height.

| Item | Position | Size (W × D × H) |
|---|---|---|
| Bed (and headboard height) | | |
| Desk | | |
| Monitor(s) | | |
| Dresser(s) | | |
| Shelves (which actually exist? Q-07) | | |
| Fish tank and stand | | |
| Chair | | |
| Rug | | |
| Posters / frames | | |
| Other | | |

## 5. Lights (most important)

Label each ceiling fixture with painter's tape **after** identifying it by pressing a button on each remote.

| ID | Name you want (Q-09) | Where exactly (x, y, z) | Mounting (ceiling, wall, under shelf, lamp) | Size / length | Which remote (colour, label, number) | Direction it faces |
|---|---|---|---|---|---|---|
| L-01 | | | | | White IR remote | |
| L-02 | | | | | Black IR remote | |
| L-03 | | Start → end, route along walls | | Length | Govee app / remote | |
| L-04 | | | Ceiling | | White 1–4 remote ("GM-2.4G") | |
| L-05 | | | Ceiling | | | |
| L-06 | | | Ceiling | | | |
| L-07 | | | Ceiling | | | |

Also note, without opening anything:

- Does each IR remote have **separate ON and OFF** buttons, or one power toggle? (U-02)
- Which buttons exist on each remote (photo of each remote's face is ideal; keep it private).
- Any FCC ID or QR code visible on the remotes' battery compartments, boxes or manuals (U-05).

## 6. Where the panel will live

| Item | Value |
|---|---|
| Panel location (desk, nightstand, wall) and height | |
| Which lights have a clear line of sight from there (IR needs this) | |
| Nearest power outlet | |
| Wi-Fi signal at that spot (bars on the iPhone) | |

## 7. Photos

Photos are for the artwork and for overlay placement. Keep them private (see §9).

1. **Viewpoint shots (Q-23):** take one wide photo from each candidate viewpoint: from the bed, from the doorway and from the desk. Hold the phone in **landscape**, at about chest height, and include some ceiling so the ceiling fixtures are visible. Use the 0.5× lens if available.
2. **Lighting reference set (from the chosen viewpoint):** with the phone on something stable (a tripod or a stack of books) and the camera not moving between shots:
   - one photo with **all lights off** (a little daylight or a dim lamp outside the room is fine);
   - one photo with **each light on alone** (7 photos);
   - one photo with all lights on.
   Use the same zoom for all. If possible, lock exposure (tap and hold on the screen until "AE/AF LOCK" appears). These show where each light actually falls and are the best guide for the masks. They are references; the final artwork is still yours to create.
3. **Detail shots:** each remote's face; each fixture close up (from the floor, no disassembly).

## 8. Artwork questions to decide

| ID | Question | Your answer |
|---|---|---|
| Q-23 | Which viewpoint for the artwork? | |
| Q-24 | Day variant wanted, or night only? | |
| Q-25 | Show the fish tank glow in the art? | |
| — | Illustration style (e.g. clean architectural render, soft painterly, isometric cut-away) | |

## 9. Privacy and how to share

- **Measurements** contain no personal data. You can paste the filled tables into the chat, or they can be saved in the private repository as `docs/ROOM_SURVEY_RESULTS.md`.
- **Photos** are private bedroom images. Share them only through the same private channel as the original references. If you want them in the private repository, they go in `docs/references/survey/` (private, never published), and only with your explicit say-so.
- Do not include your address, GPS location, window views that identify the house, or other people.
- iPhone photos can contain GPS location in their metadata. Before sharing, turn off location for the photo (on recent iOS versions: Share → Options → Location off) or let ROOM OS strip it on import. ROOM OS strips metadata from anything it imports (`SECURITY_PLAN.md` §12).

## 10. What happens next

1. The measurements fix the light positions and names in the device registry.
2. You create the final artwork using the spec in `ROOM_VISUALIZATION_PLAN.md` §9.
3. In the Phase 4 prototype, the room editor places hotspots and overlays on your artwork; positions are confirmed with you before they are marked final.
