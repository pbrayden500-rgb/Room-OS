# ROOM OS — Component Specification

| | |
|---|---|
| Document version | 1.0 (Phase 3B) |
| Status | **PROPOSED, pending owner approval** |
| Related | `DESIGN_SYSTEM.md` (tokens), `INTERACTION_SPECIFICATION.md` (behaviour), `ACCESSIBILITY_SPECIFICATION.md` |
| Reference implementation | `design/wireframes/wireframes.css` class names match the component names below (lower-case, BEM-style). Phase 4 rebuilds them as React components |
| Last updated | 2026-12-09 (UI refinement note) |

Sizes are CSS px. "Panel / phone / desktop" values come from the `--touch-*` and `--control-h` tokens. Every interactive component has these states unless noted: default, pressed (`--dur-instant` darken or scale 0.98), focus-visible (2 px amber outline, 2 px offset), disabled (40 % opacity, not focusable) and, where it sends commands, **pending**.

> **UI refinement (2026-12-09, awaiting owner review; record `docs/phases/PHASE-05-UI-REFINEMENT.md`).** Brightness uses one **horizontal fill slider** for every dimmable light, including the RF ceiling lights: percentage shown, full row height as the touch target, snapping to the levels the remote offers on stepped lights (sent on release), throttled while dragging on continuous lights (Bluetooth), and an empty "—" track when the state is unknown. The brightness **Stepper** is removed; the value stepper remains for times and numbers. A **light row** (Home) is: name button (opens the light sheet), slider, power switch.

---

## 1. Shell and navigation

| Component | Purpose | Anatomy | Variants and sizes | Notes |
|---|---|---|---|---|
| **AppShell** | Layout per mode | Nav + status strip + content + overlay root | `panel`, `phone`, `desktop` (sets `data-mode`) | Owns the wake-shield, toasts and dialogs |
| **NavRail** (panel) | Primary nav | Brand mark, 5 items (icon + label), spacer, More | Width 96 (scale 1.25) / 84 (1.5); item 76 × 62 | Active: raised fill + amber bar on the left edge |
| **TabBar** (phone) | Primary nav | 5 items | Height 84 incl. home-indicator inset (`env(safe-area-inset-bottom)`) | Active item amber |
| **TopNav** (desktop) | Primary nav | Brand, pill group, status items | Height 76; pills 38 high | Keyboard: arrow keys move within the pill group |
| **StatusStrip** | Global status | Title, optional subtitle, SIMULATION chip, temperature, humidity, Wi-Fi, battery (future), time | Height 48 (panel) / 42 (scale 1.5) | Time shows `--:--` when the clock is invalid; each item has an accessible label |
| **SimulationBadge** | Marks simulation | Dashed chip "SIMULATION" / "SIM" | Global (status strip) and per device | Always visible while any device is simulated (CLAUDE.md §4) |
| **ConnectionBanner** | Client lost server | Icon, "Reconnecting to ROOM OS…", retry countdown | Full width under the status strip | Disables controls until resync |

## 2. Room visualization

| Component | Purpose | Anatomy | Rules |
|---|---|---|---|
| **RoomView** | Container | Stage + overlays + chrome slots (title, summary, actions) | Must keep an aspect ratio between 1.05 and 2.0 or switch to contain fit (`ROOM_VISUALIZATION_PLAN.md` §7) |
| **RoomStage** | Artwork space | Background images (night/day), light layer, hotspot layer | Cover or contain; focal point |
| **LightOverlay** | One light contribution | Procedural gradient or alpha mask, tinted | `plus-lighter` blend; opacity = intensity; transitions `--dur-light` |
| **Hotspot** | Select a light | Hit area (60 / 44), dot (24 / 20), optional label | States: on, assumed, off, unknown, offline, pending, selected (`DESIGN_SYSTEM.md` §9) |
| **HotspotCluster** | Merged nearby hotspots | Count dot (30 / 28) + summary label | Opens **ClusterPicker** popover |
| **PlaceholderTag** | Marks placeholder art | Mono "PLACEHOLDER ART" with dashed warn border | Shown until owner artwork replaces it |
| **RoomSummary** | Text equivalent | "4 on · 2 assumed · 1 unknown" | Live region (polite) |

## 3. Device controls

| Component | Purpose | Anatomy | Sizes | Behaviour |
|---|---|---|---|---|
| **DeviceCard** (panel, desktop) | Overview tile | Icon disc (glows in light colour when on), transport badge, name, state text, confidence chip, switch | Min height 132; 4 per row on the panel | Tap card → DeviceSheet; tap switch → toggle |
| **DeviceRow** (phone, lists) | Compact item | Icon, name + state, confidence chip, switch | Row height ≥ `--touch-min` | Same as card |
| **DeviceSheet** | Full control | Header (icon, name, L-id · transport · profile, chips, power, close), capability sections, footer actions | Side sheet 432 wide (panel), bottom sheet (phone), side panel 400 (desktop) | Renders only declared capabilities |
| **ConfidenceChip** | State confidence | Text + pattern: Confirmed (check, green), Assumed (dashed amber), Unknown (grey), Offline (red), Stale (warn) | Height 26 (22 compact) | Never colour-only |
| **TransportBadge** | Link type | Mono "RF", "IR", "BLE", "SIM" | 10 px mono | |
| **PowerSwitch** | On/off | Track 58 × 34, thumb 26 | Hit area padded to `--touch-min` | Pending: thumb moves, track shows pulse until result |
| **MasterPower** | All lights | Status ring + text ("All lights · 2 of 7 on · 1 unknown · 1 offline") + separate **Off** and **On** buttons (Phase 4: a single switch cannot express "some on" or "unknown") | Height ≥ `--touch-primary` | Off and On both run at once, with no confirmation, and show an Undo toast that restores each light's previous state. On sends power on to each light, which keeps its own last level. Offline lights and toggle remotes in an unknown state are skipped and counted in the toast. Whether On should restore the last scene instead is open (Q-30) |
| **FillSlider** | Continuous value | Track (height `--control-h`), fill, value label inside | Full width | Tap-to-set and drag; sends throttled updates (`INTERACTION_SPECIFICATION.md` §4) |
| **KelvinSlider** | Colour temperature | Gradient track (warm → cool), white marker | As FillSlider | Range from device profile |
| **Stepper** | Step-only values (IR brightness) | − button, centre label ("~3 of 5", "sends 1 IR step per tap"), + button | Buttons `--touch-min` square | Each tap sends one command; label shows the assumed level |
| **ColorWheel** | RGB hue/saturation | Ring with thumb, centre preview with hex | 168 (panel), 150 (phone) | Drag on the ring; tap centre to apply |
| **SwatchGrid** | Presets / remote colours | Grid of rounded swatches with hairline ring | Swatch ≥ `--touch-min` | Selected: double ring |
| **SegmentedControl** | Mode choice | 2–6 segments | Height `--touch-min` | Single select; arrow keys on desktop |
| **EffectPicker** | Device effects | List of effect names with preview gradient | — | Only effects declared by the profile |
| **FixStateLink** | One-way correction | Link opening D-04 | — | Never sends a command |

## 4. Scenes and routines

| Component | Purpose | Anatomy | Notes |
|---|---|---|---|
| **SceneTile** | Activate a scene | Gradient from scene colours, name, caption, favourite star | Min height `--touch-primary`; active: amber border + glow; long-press → edit menu |
| **SceneDeviceRow** | Scene editor line | Device, settings summary, include switch or chevron | Opens per-device mini-sheet |
| **RoutineRow** | List item | Icon, name, trigger summary, status chip, switch | Status chips: Active, Paused · clock, Needs sensor, Overridden |
| **RoutineBlock** | Editor section | Eyebrow (1 · When …), body | Four blocks: When, Only if, Then, Options |
| **ActionCard** | A step or proposal | Coloured dot, action text, optional confidence note | Used by the routine editor |
| **WeekdayPicker** | Recurrence | 7 toggle chips | Each chip ≥ 44 hit area on phone |
| **TimeField** | Time of day | Large numerals, opens a wheel or number pad | Respects 12/24 h |

## 5. Feedback and overlays

| Component | Purpose | Rules |
|---|---|---|
| **Banner** | Persistent condition | `warn` (clock, stale), `info`, `danger`; icon + text + optional action; never auto-dismiss |
| **Toast** | Transient result | Bottom centre; 4 s (6 s with undo); max one at a time; queued |
| **Dialog** | Confirmation | Title, body stating exactly what will happen, primary + secondary; destructive actions use danger style; focus trapped |
| **Sheet** | Context panel | Side (panel/desktop) or bottom (phone); scrim; swipe-down to close on phone; Escape on desktop |
| **PinPrompt** | Owner unlock | 6 dots + NumberPad; error shake replaced by text in reduced motion |
| **OnScreenKeyboard** | Kiosk text entry | Docked bottom; keys 66 × 50; Next/Done key in accent | Only on the kiosk (`data-kiosk`), never on phones |
| **NumberPad** | PINs, times | 3 × 4 keys, each ≥ `--touch-primary` | |
| **EmptyState** | No content | Icon, one sentence, one primary action | |
| **Skeleton** | Loading | Same shape as final layout; no shimmer in reduced motion | |

## 6. Data display

| Component | Purpose | Rules |
|---|---|---|
| **MetricTile** | One value | Label, value (tabular), unit, optional bar |
| **ClimateChart** | Time series | Two stacked single-series line charts on a shared time axis (never one chart with two y-scales): temperature in `--c-viz-temp`, humidity in `--c-viz-humid` (both validated for the dark surface); comfort band; one shared crosshair with a readout line; period tabs (24 h, 7 d, 30 d) and a table view; axis labels muted 12 px; keyboard slider and a text summary for screen readers |
| **DataTable** (desktop, diagnostics) | Dense lists | Header row muted caps; rows ≥ 40 px; never used on the panel for primary tasks |
| **KeyValueList** | Facts | Muted keys, right-aligned values |
| **LevelMeter** | Audio input | Bars, simulated input labelled |

## 7. (Removed) Assistant

The assistant components (ChatBubble, ProposedActions, CapabilityCard, FeedbackButtons) were removed with the AI assistant on 2026-12-08. The section number is kept so later references stay valid.

## 8. Room editor

| Component | Purpose | Rules |
|---|---|---|
| **EditorToolColumn** | Tool modes | Move, Glow, Art, Hit, Day; 60 × 60 buttons |
| **EditorCanvas** | Contain-fit room | Shows safe area, hit areas, selection |
| **HandleBox** | Overlay edit | Dashed ellipse, 4 side handles (14 px visual, 44 px hit) and a rotate handle |
| **NudgePad** | Precise moves | 3 × 3 pad, 48 px keys, 1 px or 10 px steps |
| **Inspector** | Properties | Name, x/y/w/h, overlay type, strength, mask import |
| **VersionMenu** | Rollback | Last 5 saved layouts |

## 9. Power and sleep

| Component | Purpose | Rules |
|---|---|---|
| **WakeShield** | Swallow the waking touch | Full-screen transparent layer at `--z-wake-shield`; armed in dimmed, ambient and asleep states; see `POWER_MANAGEMENT_UI.md` §4 |
| **AmbientClock** | Ambient state | Pure black, dim warm numerals, date, two status items; shifts a few px each minute |
| **DimOverlay** | Prototype-only simulation of backlight dimming | Used only in the browser simulator; the real device dims the backlight |
| **BatteryIndicator** | Future | Icon + %; bolt while charging; warn colour ≤ 20 % |
| **ShutdownDialog** | Critical battery | Countdown, Hide, Shut down now |

## 10. Component checklist for Phase 4

Each component ships with: a Storybook-style fixture page (or Vitest + Playwright component screenshots), keyboard behaviour on desktop, accessible names, reduced-motion behaviour, and panel/phone/desktop size checks.
