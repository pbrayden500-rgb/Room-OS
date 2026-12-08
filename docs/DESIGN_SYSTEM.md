# ROOM OS — Design System

| | |
|---|---|
| Document version | 1.0 (Phase 3B) |
| Status | **PROPOSED, pending owner approval** |
| Source of truth | `design/tokens/tokens.css` (Phase 4 copies it into the frontend unchanged) |
| Related | `DESIGN_DIRECTION.md` (rationale and reference analysis), `COMPONENT_SPECIFICATION.md`, `RESPONSIVE_LAYOUTS.md`, `ACCESSIBILITY_SPECIFICATION.md` |
| Previews | `design/previews/README.md` |
| Last updated | 2026-12-07 |

`DESIGN_DIRECTION.md` explains *why* ROOM OS looks the way it does. This document defines *what* to use: the tokens, the rules for applying them and the visual language for device state. Where the two differ, this document wins.

---

## 1. Identity

**Name:** ROOM OS. **Style:** cinematic minimalism: a dark, warm, quiet frame around a room whose lights are the brightest thing on screen.

| Principle | In practice |
|---|---|
| Light is the hero | Light colours (from devices) are the only saturated colours on screen. UI accent is used sparingly |
| Calm at rest | Home shows a handful of large elements; detail opens in sheets |
| Honest state | Confirmed, assumed, unknown, offline and simulated look different and are always labelled |
| Touch first | Targets ≥ 9 mm on the panel; nothing depends on hover |
| Material warmth | Obsidian and charcoal surfaces, ivory text, amber accent; echoes of pine and lamplight |
| Original | No elements copied from the reference dashboard (its branding, layout specifics and identity belong to its authors) |

**Brand mark (placeholder):** a rounded doorway outline with a warm glow at its base ("a lit doorway"). It appears at the top of the navigation rail and in the setup screens. `[PROPOSED]` It is a placeholder that can be redrawn later.

**Avoid:** purple as a UI accent; neon; decorative gradients; glassmorphism; admin-dashboard density (many small grey labels, dense tables on the panel); cartoon rooms.

## 2. Colour

### 2.1 Surfaces and text

| Token | Value | Use |
|---|---|---|
| `--c-bg` | `#10100F` Obsidian | App background |
| `--c-surface` | `#1C1C1A` Charcoal | Cards, lists, panels |
| `--c-raised` | `#262623` | Sheets, dialogs, selected rows, active nav |
| `--c-sunken` | `#0B0B0A` | Inputs, slider tracks, chart wells, letterboxing |
| `--c-scrim` | `rgba(8,8,7,.62)` | Behind sheets and dialogs |
| `--c-line` / `--c-line-strong` | ivory at 8 % / 16 % | Hairlines, control borders |
| `--c-text` | `#F1EFEA` Ivory | Primary text |
| `--c-text-muted` | `#A8A398` | Secondary text, labels, timestamps |
| `--c-text-faint` | `#77736B` | **Decorative or disabled only** (drag grips, watermarks). Never for information |
| `--c-black` | `#000000` | Asleep screen and ambient clock background (`POWER_MANAGEMENT_UI.md` §2) |
| `--c-ambient-ink` | `#B8956A` | Ambient clock text: warm, 7.5 : 1 on black `[VERIFIED by calculation, 2026-12-08]`; readability at night `[NEEDS-TEST]` |

### 2.2 Accent and status

| Token | Value | Meaning |
|---|---|---|
| `--c-accent` | `#E89A42` Amber | On, active, selected, primary action |
| `--c-accent-soft` | `#F3D4A3` Warm gold | Accent text, links, "assumed" ring |
| `--c-accent-ink` | `#10100F` | Text and icons on amber fills |
| `--c-ok` | `#9DBF8F` | Confirmed, connected, healthy |
| `--c-warn` | `#E3B341` | Needs attention: clock not synced, stale assumed state, low battery, placeholder data |
| `--c-danger` | `#E26A5C` | Error, offline, destructive |
| `--c-info` | `#9FB8C8` | Neutral information, "future" tags (sparingly) |
| `--c-sim` | `#C9B98F` | Simulation badges (always with a dashed border) |
| `--c-viz-temp` | `#D28A3A` | Chart line: temperature |
| `--c-viz-humid` | `#4A95E6` | Chart line: humidity |
| `--c-viz-band` | ivory at 5 % | Chart comfort-range wash |
| `--c-viz-grid` / `--c-viz-axis` | `#303030` / `#474747` | Chart gridlines and baseline (hairlines) |

Amber is the only accent on screen at rest. Status colours appear only where they carry meaning.

Chart series colours are separate from the accent and status colours. They were checked with the dataviz palette validator against `--c-surface` `[VERIFIED by calculation, 2026-12-08]`: inside the dark lightness band (OKLCH L 0.48–0.70), chroma ≥ 0.1, colour-blind separation ΔE 26.3 (protan), normal-vision ΔE 30.1, and ≥ 3 : 1 contrast. Chart text (ticks, labels, values) always uses the text colours, never a series colour.

### 2.3 Contrast (WCAG 2.x relative luminance) `[VERIFIED by calculation, 2026-12-07]`

Ratios were computed from the token hex values with the WCAG formula. They are not measured on the physical panel.

| Foreground | on bg | on surface | on raised | on sunken | Allowed use |
|---|---|---|---|---|---|
| Text (ivory) | 16.6 | 14.9 | 13.2 | 17.1 | Any |
| Muted | 7.6 | 6.8 | 6.0 | 7.8 | Any text |
| **Faint** | 4.0 | 3.6 | 3.2 | 4.2 | **Not text.** Decorative or disabled only |
| Accent (amber) | 8.3 | 7.4 | 6.6 | 8.6 | Text, icons |
| Accent soft | 13.4 | 12.0 | 10.7 | 13.8 | Text, icons |
| OK | 9.3 | 8.4 | 7.4 | 9.6 | Text, icons |
| Warn | 9.8 | 8.8 | 7.8 | 10.1 | Text, icons |
| Danger | 5.8 | 5.2 | 4.7 | 6.0 | Text (≥ 4.5 everywhere) |
| Info | 9.2 | 8.3 | 7.3 | 9.5 | Text, icons |
| Sim | 9.8 | 8.8 | 7.8 | 10.1 | Text |
| Accent ink on amber | 8.3 | | | | Primary buttons |

Correction: `DESIGN_DIRECTION.md` §3.2 listed danger on Obsidian as 5.9 : 1; the recomputed value is **5.8 : 1** (5.85 rounded down). It still passes AA.

### 2.4 Accent customization

Users choose from a curated set. Each value passes 4.5 : 1 as text on every surface, and Obsidian ink on each passes 6 : 1 for filled buttons `[VERIFIED by calculation]`:

| Name | Hex | On bg | Ink on fill |
|---|---|---|---|
| Amber (default) | `#E89A42` | 8.3 | 8.3 |
| Ivory gold | `#F3D4A3` | 13.4 | 13.4 |
| Copper | `#D9774A` | 6.1 | 6.1 |
| Sage | `#B9C39A` | 10.3 | 10.3 |
| Steel | `#9FB8C8` | 9.2 | 9.2 |
| Brass | `#D8B46A` | 9.7 | 9.7 |

Changing the accent swaps `--c-accent`, `--c-accent-tint`, `--c-accent-line` and `--c-accent-glow` together. `--c-accent-soft` stays warm gold unless the chosen accent is Ivory gold.

Every accent, amber included, has its own `[data-accent="…"]` block, so any element can show another accent's colour by setting the attribute on itself (the Customize swatches do this; no colour values in components).

#### High-contrast outlines

Customize → Accessibility → **High-contrast outlines** sets `data-contrast="high"` on `<html>`, which overrides three tokens `[VERIFIED by calculation, 2026-12-08]` against Obsidian, Charcoal, raised and sunken surfaces:

| Token | Normal | High contrast | Contrast (high) |
|---|---|---|---|
| `--c-line` | ivory 8 % | ivory 38 % | ≥ 3.1 : 1 (non-text) |
| `--c-line-strong` | ivory 16 % | ivory 55 % | ≥ 5.0 : 1 |
| `--c-text-muted` | `#A8A398` | `#C9C4B9` | ≥ 8.7 : 1 |

### 2.5 Light colours are data

Swatches, hotspots and room overlays show each light's real colour, including purples and saturated greens. These colours are exempt from the palette rules. Every swatch has an ivory hairline ring so dark or saturated colours stay visible on Obsidian.

### 2.6 Light theme

Not in v1 (P2). A "Dim warm" theme variant (lower-contrast surfaces for night) and "Follow time" are listed in Customize as `[PROPOSED]`; each needs the same contrast check before release.

## 3. Typography

| Token | Family (fallbacks) | Use |
|---|---|---|
| `--font-display` | Fraunces → Instrument Serif → Charter → Georgia | Greeting, room title, sheet titles, big values, ambient clock |
| `--font-ui` | Inter → system UI | Everything else |
| `--font-mono` | JetBrains Mono → system mono | Technical tags (SIMULATION, NEEDS-TEST), diagnostics values |

All are OFL-licensed `[REPORTED]` and will be **self-hosted** (WOFF2 subsets) in Phase 4; no font CDN, so the panel works offline. The previews used fallback fonts available on the render machine, so the final look will differ slightly. Font choice is still open (Q-04).

| Token | Size | Use | Panel rule |
|---|---|---|---|
| `--fs-xs` | 12 px | Metadata only (chip captions, axis labels) | Never the only carrier of essential info |
| `--fs-sm` | 14 px | Secondary text, chips | Minimum for secondary text |
| `--fs-md` | 16 px | Body | Minimum for body |
| `--fs-lg` | 20 px | List primary, card titles | |
| `--fs-xl` | 24 px | Section titles | |
| `--fs-2xl` | 32 px | Greeting, sheet titles | |
| `--fs-3xl` | 48 px | Big values (temperature) | |
| `--fs-4xl` | 72 px | Clock (ambient uses up to 140 px) | |

Numerals use `font-variant-numeric: tabular-nums` wherever values change (clock, temperature, percentages). Uppercase eyebrow labels use `--tracking-caps` (0.14 em) at 12 px, muted.

## 4. Space, shape and elevation

| Category | Tokens | Rule |
|---|---|---|
| Spacing | `--sp-1…8` = 4, 8, 12, 16, 24, 32, 48, 64 | 4-pt grid. Panel gutters 16–18 px; phone 16 px; desktop 24–32 px |
| Radius | `--r-sm` 10, `--r-md` 16, `--r-lg` 24, `--r-pill` | Controls 10–16; cards 16; sheets, hero and dialogs 24; chips and nav pills full |
| Lines | 1 px `--c-line`; controls `--c-line-strong` | No heavy borders |
| Elevation | Tonal: bg → surface → raised | One shadow (`--shadow-float`) only for floating layers (sheets, dialogs, toasts) |
| Glow | `--shadow-glow-accent` | Only for "active" (current scene, master power ring) |

## 5. Touch sizing

Physical size depends on the kiosk scale factor (`RESPONSIVE_LAYOUTS.md` §2). Tokens switch by layout mode via `data-mode`:

| Token | Desktop (default) | Panel | Phone |
|---|---|---|---|
| `--touch-min` | 40 px | **60 px** (9.1 mm at scale 1.25; 10.9 mm at 1.5) | 44 px (HIG minimum) |
| `--touch-primary` | 48 px | **80 px** (12.1 mm / 14.5 mm) | 56 px |
| `--control-h` | 44 px | 60 px | 52 px |

Panel millimetres assume a 7-inch 16:9 panel at 1280 × 720 (about 0.121 mm per physical pixel). `[ASSUMPTION; measure on the device]` Minimum spacing between separate targets is 8 px.

## 6. Motion

| Token | Value | Use |
|---|---|---|
| `--dur-instant` | 80 ms | Press feedback |
| `--dur-fast` | 120 ms | Toggles, chips |
| `--dur-base` | 220 ms | Sheets, cards |
| `--dur-slow` | 400 ms | Screen transitions |
| `--dur-light` | 700 ms | Lighting overlays and day/night cross-fade |
| `--dur-wake` | 450 ms | Wake fade-in (and minimum wake-shield time) |
| `--ease-out` | `cubic-bezier(.2,0,0,1)` | Entrances |
| `--ease-in-out` | `cubic-bezier(.4,0,.2,1)` | Cross-fades |

Rules: animate only `opacity` and `transform`; no infinite animations at rest (the only exception is a pending-command ring, which stops when the command resolves); reduced motion turns durations to 1 ms and lighting fades to 150 ms.

## 7. Layering

`--z-room` 0 · `--z-hotspot` 10 · `--z-chrome` 20 · `--z-scrim` 30 · `--z-sheet` 40 · `--z-toast` 60 · `--z-dialog` 80 · `--z-wake-shield` 100. The wake-shield sits above everything, so the touch that wakes the screen can never reach a control.

## 8. Iconography

- One outline icon style: 24 px grid, 1.75 px stroke, round caps and joins, `currentColor`.
- The wireframes use simple hand-drawn placeholder icons. Phase 4 proposes **Lucide** (ISC licence `[REPORTED]`), tree-shaken, plus custom glyphs for ceiling fixture, LED strip and accent lamp. `[PROPOSED]`
- Icons always come with a text label in navigation; icon-only buttons have an accessible name.

## 9. State visual language

| State | Chip | Hotspot | Card or row | Text |
|---|---|---|---|---|
| On · confirmed | Green outline "Confirmed" with check | Filled in light colour + glow | Warm tint, icon in light colour | "On · 95% · Amber" |
| On · **assumed** | Dashed amber "Assumed" | Filled, **dashed** ring | Warm tint | "On · 75% · 2700 K" |
| Off · assumed | Dashed amber "Assumed" | Dark, solid ring | Plain | "Off" |
| **Unknown** | Grey "Unknown" | Dotted ring, "?" | Plain + "Set state" action | "State unknown since restart" |
| Pending | Ring pulse | Ring pulse | Spinner-free pulse on the switch | "Sending…" |
| Failed | Toast with reason and retry | Brief red ring | Red text in history | "Ceiling 3 · on → failed" |
| **Offline** | Red "Offline" | Red ring + slash | 60 % opacity, controls disabled | "RF bridge not connected" |
| **Simulated** | Dashed "SIMULATED"/"SIM" | (global badge) | "SIM" chip | Global "SIMULATION" chip in the status strip on every screen |
| Stale assumed (e.g. after power cut) | Warn "Assumed · stale" | Dashed ring in warn colour | | "Assumed · may have changed" |
| Future / not installed | Dashed info tag "FUTURE" | — | Disabled switch | "Needs a motion sensor" |
| Unverified on hardware | Dashed warn tag "NEEDS-TEST" | — | — | Inline note |

These treatments differ by pattern and text as well as colour (`ACCESSIBILITY_SPECIFICATION.md` §5).

## 10. Imagery

- Room artwork follows `ROOM_VISUALIZATION_PLAN.md` §9.
- Every placeholder carries a visible "PLACEHOLDER ART" tag until the owner's artwork replaces it.
- Scene tiles use soft two-colour radial gradients derived from the scene's light colours (data, not decoration).
- No stock photography; no images of people.

## 11. Implementation rules (Phase 4 onwards)

1. Components reference tokens only; no raw hex, px spacing or durations in component styles (lint rule).
2. `tokens.css` is the single source. A generated TypeScript map exposes the same values to canvas and WebGL code.
3. Tokens are versioned (`v0.1` now). Changing a token value needs a contrast re-check (script in Phase 4).
