# ROOM OS — Accessibility Specification

| | |
|---|---|
| Document version | 1.0 (Phase 3B) |
| Status | **PROPOSED, pending owner approval** |
| Target | **WCAG 2.2 level AA** for the web app on all surfaces, plus the kiosk-specific rules below |
| Related | `DESIGN_SYSTEM.md` §2.3 (contrast), `COMPONENT_SPECIFICATION.md`, `TESTING_STRATEGY.md` |
| Last updated | 2026-12-08 |

ROOM OS is a single-owner product, but accessibility also means: readable from bed at night, usable half-awake, operable with one hand, and never confusing about what a light is actually doing.

---

## 1. Perceivable

### 1.1 Contrast

- Text meets 4.5 : 1 (3 : 1 for ≥ 24 px or ≥ 18.66 px bold). All text tokens pass on all surfaces except `--c-text-faint`, which is restricted to decoration and disabled states (`DESIGN_SYSTEM.md` §2.3).
- Non-text UI (control borders, focus rings, state rings, slider thumbs) meets 3 : 1 against adjacent colours.
- **High-contrast outlines** setting (Customize): card and control outlines rise to ≥ 3 : 1 and secondary text to ≥ 8.7 : 1 on every surface (`DESIGN_SYSTEM.md` §2.4).
- Text over the room image always sits on a scrim or pill (`rgba(16,16,15,.7)` or darker) so contrast does not depend on the artwork.
- Night dimming lowers backlight, not contrast tokens.

### 1.2 Text size

- Panel: body ≥ 16 px, secondary ≥ 14 px at scale 1.25 (an em size of about 2.4 mm and 2.1 mm `[ESTIMATE]`).
- **Larger text** setting: +20 % on all type tokens; layouts reflow (cards wrap, grids lose a column) and no text is truncated without a way to read it.
- Browser zoom to 200 % works on phone and desktop without horizontal scrolling (WCAG 1.4.10 reflow), except the room editor canvas.

### 1.3 Images and the room view

- The room artwork is decorative (`alt=""`). Its information is available as text: the room summary line and the hotspot labels.
- Each hotspot is a `<button>` named "Ceiling 1, on, 75 percent, 2700 kelvin, assumed state". Clusters are named "4 ceiling lights, 2 on".
- Colours are announced with approximate names ("amber", "deep blue") from a fixed name table, plus the value on request.

### 1.4 Motion and flashing

- `prefers-reduced-motion` and the in-app Motion setting (Full / Reduced / Off) are honoured. Reduced: 1 ms UI transitions, 150 ms lighting fades, no pulsing rings (static ring instead), no ambient clock drift animation (position jumps once a minute instead).
- **No content flashes more than 3 times per second** (WCAG 2.3.1). The same cap applies to any flashing effect ROOM OS itself drives on the lights, which is also disabled when motion is reduced. (Music sync, which had a strobe mode, was removed on 2026-12-08.)

## 2. Operable

### 2.1 Targets

| Surface | Minimum | Primary |
|---|---|---|
| Panel | 60 CSS px ≈ 9.1 mm at scale 1.25 | 80 CSS px |
| Phone | 44 CSS px (Apple HIG) | 56 |
| Desktop | 40 CSS px | 48 |

All exceed WCAG 2.5.8 (24 × 24). Adjacent targets have ≥ 8 px spacing. Hotspot hit areas never shrink with the image; overlapping hotspots merge into clusters.

### 2.2 Keyboard (desktop)

- Every function is reachable with Tab / Shift+Tab, Enter / Space and arrow keys; no keyboard traps except inside open dialogs (focus is trapped there by design and released on close).
- Visible focus: 2 px amber outline with 2 px offset, never removed.
- Skip link "Skip to content".
- Sliders: arrows ±1 %, PageUp/PageDown ±10 %, Home/End; the colour wheel: arrows change hue, Shift+arrows change saturation.
- Room editor: arrow keys nudge the selected item.

### 2.3 Pointer and gestures

- Every path-based or multi-point gesture has a single-tap alternative (WCAG 2.5.1): long-press menus are also available from an ⋯ button; drag in the editor is also possible with the nudge pad; swipe-to-close sheets also have a close button.
- Actions fire on pointer up, so a touch can be cancelled by sliding off (WCAG 2.5.2).
- Accidental activation protection: the **wake-shield** (`POWER_MANAGEMENT_UI.md` §4) means the touch that wakes the screen never triggers a control.

### 2.4 Timing

- Screen sleep never loses data: unsaved editor content persists in memory while the screen sleeps; the panel does not "return to Home" from an editor with unsaved changes.
- The PIN lockout shows a visible countdown.
- Toasts with Undo stay 6 s; the action is also undoable from history where possible.

## 3. Understandable

- Plain-language labels; consistent state words (Confirmed, Assumed, Unknown, Offline, Simulated, Pending).
- Errors say what happened, what still works and what to do.
- Confirmation dialogs state the consequence and use verb buttons.
- Forms: labels always visible (no placeholder-only labels); inline validation on blur, not on every keystroke.
- Language: `lang="en"`; units follow the owner's settings (°F/°C, 12/24 h).

## 4. Robust

- Semantic HTML first (`button`, `input type="range"`, `dialog`, lists, tables with headers); ARIA only where HTML has no equivalent (e.g. `role="switch"` with `aria-checked`).
- Live regions: the room summary and command results use `aria-live="polite"`; failures use `assertive`.
- Device sheets are dialogs with `aria-labelledby` pointing at the device name.

## 5. State must not rely on colour

| State | Colour | Plus pattern | Plus text |
|---|---|---|---|
| Confirmed | Green chip | Check icon; solid ring | "Confirmed" |
| Assumed | Amber chip | **Dashed** chip border and ring | "Assumed" |
| Unknown | Grey | **Dotted** ring, "?" glyph | "Unknown" |
| Offline | Red | **Slash** through the dot | "Offline" |
| Simulated | Sim beige | Dashed border, mono caps | "SIMULATION" / "SIM" |
| On vs off | Light colour vs dark | Filled vs hollow dot; glow | "On" / "Off" |

The wireframes were checked by eye for these distinctions; a colour-vision-deficiency simulation check (protanopia, deuteranopia, tritanopia) is added to the Phase 4 visual tests.

## 6. Accessible alternatives to the room view

- **List view** toggle on Home (H-02) with every light, its state and its controls.
- Devices section (D-01) offers the same controls without the image.
- Desktop: the device table is a real `<table>` with headers.

## 7. Kiosk-specific notes

- A screen reader on the Pi kiosk is not planned for v1 (the owner does not need one) `[ASSUMPTION; confirm]`; the same app on the iPhone works with VoiceOver.
- The on-screen keyboard keys are ≥ 50 × 66 px and labelled.
- Night use: the ambient clock and dimmed states keep text ≥ 3 : 1 against black even at low backlight `[NEEDS-TEST on the panel]`.

## 8. Testing

| Check | Tool | Phase |
|---|---|---|
| Automated rules (contrast, names, roles) | `axe-core` in Playwright on every screen and mode | 4 |
| Keyboard walkthrough | Manual script per release | 4 |
| VoiceOver on iPhone | Manual: Home, a device sheet, a scene, master power | 4 (owner review) |
| Reduced motion | Playwright with `reducedMotion: "reduce"` screenshots | 4 |
| Colour-vision simulation | Screenshot filters in visual tests | 4 |
| Target sizes | Playwright measures interactive element boxes ≥ token minimums | 4 |
| Readability at distance and at night | Owner, on the panel | 6 |

## 9. Phase 4 results (prototype, 2026-12-08)

| Check | Result |
|---|---|
| axe-core 4.14.1 (`@axe-core/playwright`), WCAG 2.0/2.1/2.2 A and AA rule tags | `e2e/a11y.spec.ts`: 14 routes since the 2026-12-08 scope refinement (every screen, both editors as new and existing items, page-not-found), kiosk Home, the device sheet, the PIN dialog, first-run setup, the link-lost banner, and high contrast with larger text, each at all 7 viewports: **no violations** in the final run. The first run found 2 rules failing and both were fixed: `label-content-name-mismatch` (WCAG 2.5.3) on scene, group, light and routine buttons, whose accessible names did not contain their visible words; `aria-prohibited-attr` on the setup progress dots (now a labelled `progressbar`) |
| Horizontal overflow | Checked on every route at every viewport (same file) and in each feature test: none |
| Target sizes | Playwright measures navigation, hotspots, sheet controls, PIN keys, setup and settings controls against the mode's minimum (panel 60 px, tablet 48, phone 44, desktop 40): passing |
| Keyboard | Automated: sheets keep Tab focus inside and return focus to the opener on Escape, sliders take arrow/Home/End keys, the PIN pad takes digits, Backspace and Enter, the climate chart can be read with the keyboard, skip link. A full manual keyboard walkthrough has **not** been done |
| Reduced motion | The sweep runs with `reducedMotion: reduce`; strobe is disabled and the Motion setting is tested |
| High contrast | `[data-contrast="high"]` contrast ratios calculated (`DESIGN_SYSTEM.md` §2.4) and swept with axe |
| VoiceOver on iPhone | **Not done** (needs the owner's iPhone; listed for the owner's review) |
| Colour-vision simulation screenshots | **Not done**; state never relies on colour alone (text labels and icons on every state, §5) |
| Readability at distance and at night on the panel | Phase 6 (needs the hardware) |

Automated checks find only part of the problems a person meets; a manual pass with VoiceOver remains necessary.
