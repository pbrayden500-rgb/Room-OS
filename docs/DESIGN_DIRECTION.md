# ROOM OS — Design Direction

| | |
|---|---|
| Document version | 1.1 (Phase 3B) |
| Status | **PROPOSED, pending owner approval.** This document keeps the *rationale* and reference analysis. The **authoritative tokens and rules are now in `DESIGN_SYSTEM.md`** and `design/tokens/tokens.css` (token names changed from `--color-*` to `--c-*`). Where this document and `DESIGN_SYSTEM.md` differ, `DESIGN_SYSTEM.md` wins |
| Last updated | 2026-12-07 |

**Style:** cinematic minimalism. Dark, warm, architectural and quiet, with light used as the hero.

---

## 1. Reference analysis

### 1.1 Reference 1: dashboard inspiration (`docs/references/01-dashboard-reference.jpeg`)

This is a third-party concept shot. The visible "Juice Lab" credit and "zoya" product name belong to its authors. **ROOM OS copies none of its branding, logo, layout specifics or identity.** It is used only to study visual quality.

| Aspect | Observation | ROOM OS takeaway |
|---|---|---|
| Background | Near-black canvas with a soft warm-brown radial glow at the corners | Obsidian base with a subtle, low-contrast warm vignette (static, not animated) |
| Hierarchy | A large architectural visualization (isometric cut-away house at night) dominates the right roughly 60% of the screen. Data cards sit in a narrow left column, and a device table runs along the bottom | The **room model is the hero**; everything else supports it |
| Panels | Dark charcoal cards, large radii (about 16–20 px), hairline borders, almost no shadow | Charcoal panels, 1 px low-alpha ivory borders, restrained elevation |
| Accent use | Amber appears sparingly: one active bar in a chart, the glowing knob of a dial, an "on" toggle | **Amber means "active / on / selected"**, never decoration |
| Typography | Serif greeting ("Good Morning,"), with a clean sans-serif for UI and data. Large light numerals for metrics | Serif display face for greeting and room titles; neutral sans for UI; tabular numerals |
| Navigation | Pill-shaped top navigation with icon and label; utility icons and avatar at top right | Compact, calm navigation. Rail or tab form depends on the device (§6) |
| Data viz | Semicircular dial gauge, radial meters, minimal bar chart | Dials for brightness and colour temperature fit well on touch |
| Overlays | "Home Operations Center" title and status chips (temperature, energy, security) over the visualization | Room title and status chips overlaid on the model |
| Density | Desktop-dense: many small labels that would be **illegible on a 7-inch screen** | The panel layout must be far less dense, with larger type and fewer elements |

### 1.2 References 2 and 3: the bedroom

Used for materials and mood. Room geometry is covered in `ROOM_MODEL_SPECIFICATION.md`. The room's own palette fits the design direction:

- **Natural pine** walls and ceiling (warm honey tones), **grey concrete** floor, **jute** rug.
- **Black** bed frame, office chair and metal furniture frames; **white** bedding, closet doors and drywall.
- Accent light in the photos is warm amber (LED strips, shown under shelves that may not exist) plus the fish tank's blue-violet glow.

The interface should feel like it belongs to this room: dark, warm wood-glow amber, with ivory and black.

## 2. Design principles

1. **Light is the hero.** The brightest, most saturated things on screen are the lights themselves.
2. **Calm by default.** Show few elements at rest and reveal detail on demand.
3. **Honest state.** Confirmed, assumed, unknown, offline and simulated states each look distinct and are never hidden.
4. **Touch-first ergonomics.** Use big targets, sliders and dials over small buttons. Every primary control must be reachable in one tap from Home.
5. **Purposeful motion.** Animate only state changes, spatial transitions and feedback. Respect reduced-motion settings.
6. **Material honesty.** Wood, concrete and warm light. Avoid neon, heavy glass blur and gradients for their own sake.

## 3. Colour tokens

### 3.1 Core palette (dark theme, default)

| Token | Hex | Role |
|---|---|---|
| `--color-bg` (Obsidian) | `#10100F` | App background |
| `--color-surface` (Charcoal) | `#1C1C1A` | Cards and panels |
| `--color-surface-raised` | `#262623` | Sheets, popovers, active cards |
| `--color-line` | `rgba(241,239,234,0.08)` | Hairline borders and dividers |
| `--color-text` (Ivory) | `#F1EFEA` | Primary text |
| `--color-text-muted` | `#A8A398` | Secondary text and labels |
| `--color-text-faint` | `#77736B` | Disabled or decorative only, **not for body text** |
| `--color-accent` (Amber) | `#E89A42` | Active, on and selected states; primary action |
| `--color-accent-soft` (Warm gold) | `#F3D4A3` | Highlights, glows, secondary accent text |
| `--color-danger` | `#E26A5C` | Errors and destructive actions |
| `--color-ok` | `#9DBF8F` | Connected / healthy (used sparingly) |

### 3.2 Contrast check (WCAG 2.x relative-luminance formula)

These ratios were computed during initialization, not measured on a physical display. They are `[VERIFIED by calculation]`.

| Foreground | on Obsidian | on Charcoal | on Raised | Use |
|---|---|---|---|---|
| Ivory | 16.6 : 1 | 14.9 : 1 | 13.2 : 1 | Body and headings |
| Warm gold | 13.4 : 1 | 12.0 : 1 | 10.7 : 1 | Accent text |
| Amber | 8.3 : 1 | 7.4 : 1 | 6.6 : 1 | Accent text and icons |
| Muted | 7.6 : 1 | 6.8 : 1 | 6.0 : 1 | Secondary text |
| Faint | 4.0 : 1 | 3.6 : 1 | 3.2 : 1 | **Fails AA for body text.** Large text or decorative only |
| Danger | 5.8 : 1 (corrected in 3B; was listed as 5.9) | 5.2 : 1 | 4.7 : 1 | Error text |
| OK | 9.3 : 1 | 8.4 : 1 | 7.4 : 1 | Status text |
| Obsidian text on Amber button | 8.3 : 1 | — | — | Primary buttons |

### 3.3 Light colours shown in the UI

The UI shows each **light's actual colour** (RGB or Kelvin) in swatches and in the room model. These are data, not theme colours, so they are exempt from the "no purple" rule. A user's purple light is shown as purple. Swatches always have an ivory hairline ring, so very dark or very saturated colours stay visible against obsidian.

### 3.4 Light theme (later, P2)

The light theme inverts to warm paper (an ivory background, charcoal text and a darker amber such as `#B86E1E` for AA contrast on light backgrounds). It will be validated with the same contrast script before release.

### 3.5 Accent customization

Users choose from a **curated, pre-validated** set of warm accents (amber, copper, gold, warm white, and possibly a desaturated teal) rather than any colour. This keeps contrast compliance and the design system intact.

## 4. Typography

| Role | Proposal | Notes |
|---|---|---|
| Display (greeting, room title, scene names) | A refined serif, e.g. *Fraunces* or *Instrument Serif* (OFL) | Echoes the reference's serif greeting |
| UI and data | A neutral grotesk, e.g. *Inter* or *Geist* (OFL) | Tabular numerals (`font-variant-numeric: tabular-nums`) for clocks, temperatures and percentages |
| Licensing | OFL fonts, **self-hosted** | Works offline; no third-party font CDN requests |

Final font choice comes in Phase 3/4 design review, after side-by-side samples on a 7-inch-equivalent viewport.

**Type scale (panel layout, CSS px at the proposed kiosk scale, §5):** 12 / 14 / 16 / 20 / 24 / 32 / 48 / 64. On the panel, body text is at least 16 px and secondary text at least 14 px. 12 px is reserved for non-essential metadata.

## 5. Touch ergonomics on the 7-inch display

Physical geometry is computed from a nominal 7-inch 16:9 panel at 1280 × 720. `[ASSUMPTION; confirm on device]`

| Kiosk device scale factor | CSS viewport | 48 CSS px target | 16 px text (em) | CSS px for a 9 mm target |
|---|---|---|---|---|
| 1.0 | 1280 × 720 | **5.8 mm (too small)** | 1.9 mm | 74 px |
| 1.25 | 1024 × 576 | 7.3 mm | 2.4 mm | 59 px |
| 1.5 | 853 × 480 | **8.7 mm** | 2.9 mm | 50 px |

**Proposal:** run the kiosk with a Chromium device scale factor of **1.25–1.5**, then finalize after hands-on testing in Phase 6. Design the panel layout to work at **1024 × 576 and 853 × 480 CSS px**.

| Rule | Value |
|---|---|
| Minimum touch target (panel) | **≥ 9 mm** physical (≈ 50–60 CSS px depending on scale) |
| Minimum spacing between targets | ≥ 8 CSS px |
| Primary controls (power, scene tiles) | ≥ 12 mm |
| Sliders | ≥ 12 mm track hit area, large thumb, with tap-to-set and drag |
| Phone | ≥ 44 × 44 pt (Apple HIG) |
| No hover-only affordances | Everything reachable by tap |

## 6. Layout and information architecture

### 6.1 Navigation structure

```text
Home (room)          — room model/plan, quick scenes, environment glance, master power
Lights               — all lights, groups, favourites; device detail sheets
Scenes               — built-in + custom scenes; editor
Routines             — list, editor, history
Climate              — temperature, humidity, history (Phase 7+)
Settings             — Appearance · Display & Sleep · Devices · Room Layout ·
                       Users & Security · Network & Remote Access · Assistant ·
                       System & Diagnostics · Updates · About
(Assistant)          — optional panel/sheet (Phase 9)
```

A global **status strip** is visible everywhere. It shows the time, room temperature and humidity, connection state, a "SIMULATION" badge when relevant, alerts, and later battery status.

### 6.2 Layout modes

| Mode | Viewport | Navigation | Home composition |
|---|---|---|---|
| **Panel** (kiosk, primary) | about 853–1024 × 480–576 CSS px landscape | Slim **left icon rail** with labels (5 items) | Hero room model on the right about 60%; left column with greeting, clock, quick scenes (3–4 large tiles) and an environment chip; master power always visible |
| **Phone** | 360–430 px portrait | **Bottom tab bar** (Home, Devices, Scenes, Routines, More) | Greeting, then a compact room card (hybrid room image with clustered hotspots), scene chips and a light list |
| **Tablet / desktop** | ≥ 1024 px | Top or side navigation | Closest to the reference: hero model, card column and a device overview list |

### 6.3 Key interactions

- **Tap a light hotspot** in the room to open the **device sheet**. It slides in from the right on the panel and from the bottom on the phone, and shows only the device's capabilities.
- **Long-press a scene tile** to edit it.
- **Master power**: one tap turns everything off. Turning everything on restores the last scene and asks for confirmation only if more than N devices are affected (configurable).
- **Device sheet** contents: power, a brightness dial or slider, colour (wheel for continuous RGB; swatch grid for presets), colour temperature, segments, effects, a **state confidence chip**, the last-updated time, and "Correct state…" for one-way devices.

### 6.4 State visual language

| State | Visual treatment |
|---|---|
| On, confirmed | Solid amber indicator; full-intensity glow in the model |
| On, **assumed** | Amber indicator with a **dashed** ring; glow slightly softened; "Assumed" chip in the sheet |
| Off | Muted outline indicator; no glow |
| **Unknown** | Grey indicator with "?"; neutral grey hotspot in the model |
| Pending (command in flight) | Subtle pulsing ring (static spinner if reduced motion is on) |
| Failed | Danger-coloured ring briefly, plus a toast with a reason and retry |
| **Offline** | Desaturated device with an "Offline" chip; controls disabled |
| **Simulated** | A "SIM" badge on every simulated device and a **persistent global "Simulation" indicator** in the status strip |
| Unsupported capability | Not shown; listed under "Not supported by this device" in device info |

### 6.5 Screen states (required for every view)

| State | Treatment |
|---|---|
| Loading | Skeletons that match the final layout (no spinners for page loads) |
| Empty | A short explanation and one primary action (e.g. "No custom scenes yet: Create scene") |
| Error | Plain-language cause, a retry action and a diagnostics link for the owner |
| Offline (client lost server) | Banner: "Reconnecting to ROOM OS…"; controls disabled until resynced |
| Partial (some devices offline) | Inline per-device status; the rest stays usable |

## 7. Motion

| Token | Value | Use |
|---|---|---|
| `--motion-fast` | 120 ms | Press feedback, toggles |
| `--motion-base` | 220 ms | Sheets, cards |
| `--motion-slow` | 400 ms | Scene transitions, camera moves |
| Easing | `cubic-bezier(0.2, 0.0, 0.0, 1.0)` (decelerate) | Entrances |

- Animate **opacity and transform only** (GPU-friendly on the Pi). No animated blur and no large animated box-shadows.
- `prefers-reduced-motion` and the in-app "Reduce motion" setting turn off camera fly-throughs and pulsing.
- On the panel, avoid infinite ambient animations. Battery and idle CPU matter.

## 8. Other tokens (initial)

| Category | Proposal |
|---|---|
| Spacing scale | 4, 8, 12, 16, 24, 32, 48, 64 |
| Radii | 10 (controls), 16 (cards), 24 (sheets), full (pills) |
| Borders | 1 px `--color-line`; active elements use a 1 px amber border at 40% alpha |
| Elevation | Mostly tonal (surface → raised); one soft shadow for sheets only |
| Glow | Light glows use radial gradients in the light's own colour, inside the model or swatch area only |
| Iconography | One consistent outline icon set (e.g. Lucide, ISC licence) at a 1.5–2 px stroke; custom icons for light types |

## 9. Avoid list (from the directive)

- Purple as the default accent; excessive neon; gradients used for decoration.
- Heavy glassmorphism (it is also expensive on the Pi GPU).
- Generic admin-dashboard look: dense tables, small grey text, sidebars full of links.
- Cartoonish room models.
- Cluttered navigation; unnecessary animation.

## 10. Accessibility

- WCAG 2.2 AA text contrast (§3.2); visible focus rings (amber) for keyboard use on desktop.
- Never use colour alone to convey state. Combine it with a shape or pattern (dashed ring = assumed) and a text label.
- Screen-reader labels for all controls; sliders expose their values.
- Dynamic type: respect phone text-size settings where practical.
- Automated `axe-core` checks in Playwright tests (see `TESTING_STRATEGY.md`).

## 11. Next design deliverables (delivered in Phase 3B)

Delivered in Phase 3B: tokens (`design/tokens/tokens.css`), wireframes and previews (`design/`), `DESIGN_SYSTEM.md`, `INFORMATION_ARCHITECTURE.md`, `SCREEN_INVENTORY.md`, `COMPONENT_SPECIFICATION.md`, `INTERACTION_SPECIFICATION.md`, `RESPONSIVE_LAYOUTS.md`, `ACCESSIBILITY_SPECIFICATION.md`. Font samples on real fonts remain for Phase 4 (Q-04). The original list is kept below for history.

1. Moodboard and type samples rendered at panel, phone and desktop sizes.
2. Low-fidelity wireframes: Home, Lights, device sheet, Scenes and editor, Routines and editor, Settings → Display & Sleep.
3. Token file (CSS custom properties) as the single source of truth.
4. Component inventory: buttons, tiles, dials, sliders, sheets, chips, the status strip, toasts and the on-screen keyboard (kiosk).
5. Interface specification per screen: content, states, interactions and acceptance criteria.
