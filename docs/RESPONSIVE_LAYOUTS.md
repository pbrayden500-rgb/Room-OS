# ROOM OS — Responsive Layouts

| | |
|---|---|
| Document version | 1.0 (Phase 3B) |
| Status | **PROPOSED, pending owner approval.** Physical sizes are calculated, not measured |
| Related | `DESIGN_SYSTEM.md` §5, `INFORMATION_ARCHITECTURE.md` §2, `ROOM_VISUALIZATION_PLAN.md` §7 |
| Previews | Panel `design/previews/panel-*.png`; phone `phone-*.png`; desktop `desktop-*.png` |
| Last updated | 2026-12-09 (UI refinement note) |

One React app serves three layout modes. The mode is chosen at runtime, not by separate builds.

> **UI refinement (2026-12-09, awaiting owner review; record `docs/phases/PHASE-05-UI-REFINEMENT.md`).** Where this document differs, the refinement wins:
> - **Panel, tablet and desktop** use one horizontal **top bar**: navigation on the left; the simulation indicator, temperature and humidity, and the clock on the right. The panel side rail is gone; phones in landscape keep the rail, phones in portrait the tab bar (Settings replaces More).
> - **Panel Home** (1024 × 576 CSS): the room view fills everything left of a 360 px light list (300 px on the 853 × 480 compact panel); master power is one slim row above the lights. Seven 60 px light rows (50 px on compact) fit with **no scrolling** at standard text size. Nav labels are hidden on the compact panel and with larger text, leaving icon targets as tall as the bar.
> - A kiosk window in portrait no longer forces the panel layout (the panel is landscape).

---

## 1. Layout modes

| Mode | Chosen when | Navigation | Touch tokens |
|---|---|---|---|
| **panel** | Kiosk flag present (`?kiosk=1` set by the kiosk launcher), or viewport ≤ 1100 × 640 in landscape with a coarse pointer | Left rail | 60 / 80 / 60 |
| **phone** | Viewport width ≤ 600 (portrait) or height ≤ 500 with a coarse pointer | Bottom tab bar | 44 / 56 / 52 |
| **desktop** | Everything else (fine pointer, width ≥ 1100) | Top pills | 40 / 48 / 44 |
| tablet | Width 600–1100 with coarse pointer | Panel layout with phone-sized tokens (not wireframed) | 44 / 56 / 52 |

The mode sets `data-mode` on the root; tokens switch automatically (`design/tokens/tokens.css`).

## 2. The 7-inch panel and OS scaling

### 2.1 Facts and assumptions

| Item | Value | Label |
|---|---|---|
| Native resolution | 720 × 1280 portrait, used rotated to 1280 × 720 landscape | `[REPORTED]` (`HARDWARE_INVENTORY.md`) |
| Physical pixel pitch | About 0.121 mm (7-inch 16:9 diagonal) | `[ASSUMPTION]` |
| Rotation | Desktop Screen Configuration tool rotates display and touch together | `[REPORTED]`, `[NEEDS-TEST]` |

### 2.2 Scale factor

Chromium runs the kiosk with `--force-device-scale-factor` so CSS pixels are larger than physical pixels. The labwc output scale stays at 1 so only the browser scales, which avoids blurry fractional compositor scaling. `[PROPOSED]`

| Scale | CSS viewport | `--touch-min` 60 px | `--touch-primary` 80 px | 16 px body text | Notes |
|---|---|---|---|---|---|
| 1.0 | 1280 × 720 | 7.3 mm | 9.7 mm | 1.9 mm | Too small |
| **1.25 (design target)** | **1024 × 576** | **9.1 mm** | **12.1 mm** | 2.4 mm | All P- previews |
| 1.5 (fallback) | 853 × 480 | 10.9 mm | 14.5 mm | 2.9 mm | P-17 preview |

All millimetres are `[VERIFIED by calculation]` from the assumed pitch, and `[NEEDS-TEST]` with real fingers at viewing distance (Q-19). Every panel screen must work at **both** 1024 × 576 and 853 × 480 without scrolling on Home.

### 2.3 Panel grid (1024 × 576)

```text
┌──────┬───────────────────────────────────────────────────────────┐
│ Rail │ Status strip (48)                                          │
│  96  ├───────────────────────────────────────────────────────────┤
│      │ Content: padding 0 18 18                                   │
│      │ Home:  [ left column 300 ] 16 [ room view ≈ 576 × 510 ]    │
│      │ Lists: 4-column card grid, gap 12                          │
│      │ Sheets: side sheet 432 wide, 12 inset                      │
└──────┴───────────────────────────────────────────────────────────┘
```

| Element | 1024 × 576 | 853 × 480 |
|---|---|---|
| Rail width / item | 96 / 76 × 62 | 84 / 68 × 56 |
| Status strip | 48 | 42 |
| Home left column | 300 | 250 |
| Room view | ≈ 576 × 510 (1.13 : 1) | ≈ 470 × 420 (1.12 : 1) |
| Scene tiles | 2 × 2, ≥ 80 high; grow to fill the left column (≈ 130 as built) | 2 × 2, ≥ 76 high; grow likewise (≈ 137); no icon |
| Device grid | 4 columns | 3 columns |
| Side sheet | 432 | 400 |
| On-screen keyboard | 4 rows, keys 66 × 50 | Keys 58 × 46 |

Rules: no scrolling on Home; other screens may scroll vertically inside the content area only, never the whole page; no horizontal scrolling.

**Home as built (Phase 4 scope refinement, 2026-12-08):** the left column is greeting, scenes, one widget and master power, with no empty gap: the scene tiles take the spare height. The greeting no longer has an assistant button. On the compact panel the widget drops its icon so its text fits. Tablet portrait stacks greeting, room (3 : 2), master power with the widget, then a 2 × 2 scene grid that takes the remaining height, then the other widgets, so the screen is filled with no empty band.

## 3. iPhone (390 × 844 reference)

| Item | Spec |
|---|---|
| Reference size | 390 × 844 CSS (iPhone 12–16 class); also check 375 × 667 (SE) and 430 × 932 (Pro Max) |
| Safe areas | `env(safe-area-inset-*)` for the notch/Dynamic Island and home indicator; `viewport-fit=cover` |
| Header | Large serif title, SIM chip, one primary action (44 × 44) |
| Room card | Full width minus 32, height 236 (≈ 1.52 : 1); ceiling hotspots cluster |
| Tab bar | 5 tabs, 84 high including the home indicator |
| Sheets | Bottom sheets with grab handle, max 90 % height |
| Lists | Grouped by type; rows ≥ 44, typical 60–64 |
| Landscape | Supported for reading; Home shows room left, list right; not optimized in v1 |
| Dynamic type | Respect iOS text size where the layout allows (`-apple-system-body` scaling is not reliable in web apps; ROOM OS has its own "Larger text" setting) |

## 4. Desktop (1440 × 900 reference)

| Item | Spec |
|---|---|
| Range | 1100–1920 wide; content max width 1600, centred |
| Top nav | Brand, 6 pills, SIMULATION chip, climate, time |
| Home | Three columns: 280 (greeting, weather, climate, scenes) · flexible (room at 3 : 2 + cards + activity) · 340 (lights list, master power) |
| Devices | Capability table + 400 detail panel |
| Keyboard | Full tab order, visible focus, shortcuts later (e.g. `/` search) |
| Density | Denser tables are allowed on desktop only |

## 5. Screen-by-screen adaptation

| Screen | Panel | Phone | Desktop |
|---|---|---|---|
| Home | Left column + room view | Room card, master, scene row, short list | Three columns |
| Devices | 4-col cards, groups row | Grouped list | Table + detail panel |
| Device sheet | Side sheet | Bottom sheet | Detail panel / side sheet |
| Scenes | 4 × 2 tiles | 2-col tiles | 4–6 col tiles |
| Scene editor | List + live room preview | Full-screen list; preview collapsible | Same as panel, wider |
| Routines | List + "next up" column | List; next up card below | List + detail |
| Routine editor | 4 blocks side by side | 4 blocks stacked | 4 blocks side by side |
| Room editor | Tools + canvas + inspector | Read-only preview; "Edit on panel or desktop" | Recommended surface |
| Settings | Sub-nav + detail | Drill-down list | Sub-nav + detail |
| Diagnostics | Metrics + table + lists | Stacked cards | Wide tables |

## 6. Room view sizing rule

The room artwork is 3:2. Every layout must give the room view an aspect ratio between **1.05 : 1 and 1.875 : 1** (corrected in Phase 4 from 2.0 : 1, which crops the vertical safe area) so the safe area (x 15–85 %, y 10–90 %) stays visible with cover fit (`ROOM_VISUALIZATION_PLAN.md` §7). Outside that range the view switches to contain fit with letterboxing.

Lesson from the wireframes: the first desktop Home draft gave the room a tall column (about 0.9 : 1); the LED strip on the left wall fell outside the visible crop. The desktop layout was changed to a 3 : 2 room view with cards beneath it.

## 7. Testing

Playwright runs every primary flow at: 1024 × 576 @1.25, 853 × 480 @1.5, 390 × 844 @3 (iPhone emulation), 375 × 667, and 1440 × 900 @1. Screenshots are kept for visual review. Physical checks on the panel happen in Phase 6.
