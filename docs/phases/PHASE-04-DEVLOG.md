# Phase 4 — Development log (interactive prototype)

Branch `phase-4/prototype`, created from the approved Phase 3B commit `d138498`. One entry per milestone, newest last. Test numbers are copied from actual runs in the development container; nothing here was measured on a Raspberry Pi.

## Toolchain decisions

| Decision | Reason |
|---|---|
| TypeScript **6.0.3**, not 7.0 | `typescript-eslint` 8.75 supports TypeScript `< 6.1` (checked in its peer dependencies) |
| `@playwright/test` **1.63.0** | Matches the Chromium build pre-installed in the development container (no extra browser download) |
| Fonts from `@fontsource-variable/*`, Latin `wght` subset only | Self-hosted, OFL-1.1, about 85 KB for both families |
| Hash routing (LAN / kiosk), memory routing (private preview) | The private Claude preview passes only plain `#name` hashes |
| `--font-mono` keeps its system fallback | Only Fraunces and Inter were approved; no extra font download |

## M1 — Application shell, routing and CI (2026-12-07)

- Vite 8 + React 19 + TypeScript (strict) app in `frontend/`, ESLint (flat config, React hooks rules, `no-eval`), Prettier, Vitest + Testing Library, Playwright.
- Layout modes from `detectLayout()`: panel (1024 × 576), compact panel (853 × 480), phone portrait and landscape, tablet portrait and landscape, desktop. `?kiosk=1` forces the panel; `?frame=panel` (or a setting) previews the 1024 × 576 touchscreen layout scaled to fit any screen.
- Navigation per `INFORMATION_ARCHITECTURE.md` §2: panel/tablet rail, phone-landscape icon rail, phone tab bar (Climate under More), desktop top pills. Global SIMULATION badge on every screen.
- Tokens v0.2 (tablet mode, accent options, larger text, motion off) in `design/tokens/tokens.css`; the app copy is checked byte-for-byte by a unit test.
- Browser storage wrapper that survives missing or refused storage.
- CI workflow `.github/workflows/frontend.yml` (lint, types, unit, build, e2e).

Results: unit 8/8 passed; end-to-end 28/28 passed (4 shell tests × 7 viewports). Two failures on the first run were fixed: nav links had no accessible name when labels were hidden (phone landscape), and compact-panel rail items were 59 px wide (min 60).

## M2 — Simulated device engine, RoomApi and data contracts (2026-12-07)

- **Contract** (`frontend/src/contracts/`): strict Zod schemas with bounded values for devices, capabilities, state with confidence, commands, groups, scenes, routines, settings, system status, climate, log, setup, the room manifest (schema 2) and the assistant's closed action list. `RoomApi` interface and `ApiEvent` union. JSON Schema exported to `docs/api/` (28 files); a test fails if they go stale. Mapping to the future REST and WebSocket API: `docs/API_CONTRACT.md`.
- **Simulator** (`frontend/src/sim/SimApi.ts`), all labelled simulated:
  - Seven logical lights as directed: four RF ceiling lights, Govee H617A strip, IR devices A and B (B modelled with a power **toggle**, unconfirmed). Profiles are provisional; capability values are placeholders.
  - Believed state is kept apart from physical "truth". IR/RF commands end as **assumed**. The Govee strip is **confirmed** only after a simulated read-back; a Bluetooth write alone stays assumed.
  - Per-transport queues (one IR hub lane, one RF lane, one Bluetooth lane per device), latency with jitter, superseding of queued commands, fail-fast offline and hub-offline errors, timeouts, missed IR/RF commands, failed read-backs.
  - Drift from physical remote presses: detected by read-back polling for the strip, invisible for one-way lights.
  - Toggle remotes refuse power commands while the state is unknown; "Set state" corrects belief without sending.
  - Restart makes one-way lights unknown and the clock untrusted until simulated NTP; routines are held while the clock is untrusted and do not catch up afterwards.
  - Scheduler (time, sun with offsets, sensor thresholds, conditions, skip-next, pause, catch-up window, missed runs, once per occurrence, daylight saving).
  - Synthetic climate, simulated battery, owner PIN (salted SHA-256 with a pure-JS fallback; 5 wrong attempts → 60 s lock), config export/import with validation, room layout versions (last 5).
- **State**: zustand room store fed only by the snapshot and events; API factory (`state/api.ts`) is the single switch point for Phase 5. Boot screen with loading and error states. The status strip now shows the simulated temperature, a simulated battery when enabled, and `--:--` while the clock is untrusted.
- Fixed: `build:preview` used the wrong Vite mode; renamed to `build:artifact` (`--mode artifact`). Prettier now runs in CI (`format:check`); the token copy is excluded because it must match `design/tokens/tokens.css` byte for byte.

Results: unit 83/83 passed (11 files, including a daylight-saving test that runs in America/New_York and first checks that the time zone took effect); end-to-end 28/28 passed; lint, format and type checks clean.

Development-machine build (not a Pi measurement): JS 479.5 KB (148.4 KB gzip), CSS 15.3 KB, fonts 84.9 KB. The JS bundle passed Vite's 350 KB warning, mostly because of Zod; code splitting is scheduled for M9 and measured against `PERFORMANCE_BUDGET.md`.

## M3 — Room visualization (2026-12-07)

- **Placeholder room package** (`frontend/tools/placeholder-room/`, `npm run room:placeholder`): a deterministic CPU renderer for an invented box room (not the real bedroom, not to scale) with two viewpoints (front, corner), night and day backgrounds, and **surface masks**: one alpha mask per light element and surface (ceiling, wall, floor, furniture), cropped to its bounding box. Masks and backgrounds come from the same geometry and camera, so they align exactly. Output: about 640 KB of WebP (4 backgrounds at 1536 × 1024, 70 masks at up to 768 × 512). Every background is labelled "PLACEHOLDER ROOM". The manifest (`frontend/src/room/placeholder-room.json`, schema 2) maps 10 elements to the 7 simulated devices.
- **Fit** (`room/fit.ts`): cover fit between aspect 1.05 and 1.875, contain fit outside; focal point kept in view. The Phase 3B upper limit of 2.0 was wrong (it crops the vertical safe area of 3 : 2 art) and is corrected in the code, `RESPONSIVE_LAYOUTS.md` and `ROOM_VISUALIZATION_PLAN.md`.
- **Light model** (`room/lightModel.ts`): one `DeviceLook` per device from state only (colour, intensity curve, × 0.85 assumed, × 0.35 day, static colours for effects, pending shows the requested state). Shared by every renderer and the list.
- **Renderers** behind one interface (`room/renderers/`): the CSS compositor (default; masks of an element merged into one `plus-lighter` layer, CSS transitions, no frame loop) and a static canvas renderer (`Room quality: static`; redraws only on change). Transparent artwork masks the lights to the artwork's alpha. No WebGL, no 3D library.
- **Hotspots** (`room/HotspotLayer.tsx`): small markers (16 px) in large targets (60 px panel, 48 tablet, 44 phone/desktop); marker modes always / selected / hidden with targets always active; clustering with a picker so targets never overlap; pinning to the edge; tap selects, long-press (550 ms, cancelled by 10 px of movement) toggles; unknown-state lights are never toggled. State shown by marker pattern as well as colour (assumed dashed, pending dotted, unknown "?", offline slash).
- **Room view** (`room/RoomView.tsx`): no card or border, edges fade into the dashboard, viewpoint switcher and list toggle at the bottom of the image (ceiling hotspots stay clear), "Placeholder art" tag, automatic day/night from the sunrise/sunset setting. If the artwork fails to load, the list replaces it with a retry button.
- **List view** (`room/RoomList.tsx`): every light with state, confidence tag and an honest power switch (unknown lights cannot be toggled blindly; offline lights show offline). One "SIM · all simulated" tag labels the list when every light is simulated, because a tag per row did not fit the 250 px compact column.
- **Interim Home**: the room view in its final position (right on the panel, top on phone and tablet portrait, 3 : 2 on desktop) with the light list. The M5 dashboard replaces the list column. Toasts and command helpers (`state/actions.ts`) added for user-facing errors.
- `docs/ROOM_ARTWORK_INTEGRATION.md` written (package format, masks as surfaces, compositing, generator, replacement procedure, privacy, future 3D integration). `ROOM_VISUALIZATION_PLAN.md` updated (schema 2, as-built compositing, marker states and modes, long-press 550 ms, contain fit without letterbox colour). `INTERACTION_SPECIFICATION.md`: long-press approved; the "more than 4 lights" confirmation removed as directed.
- Fixed: the rail brand "ROOM OS" was clipped on the panel rail (letter spacing reduced).

Checks found and fixed during M3: hotspots were hidden under the toolbar at the top of the image (toolbar moved to the bottom edge of the visible image); tablet portrait gave the room a narrow column (now stacked full width at 3 : 2); row SIM tags were clipped in the compact column (one list-level tag instead).

Results: unit 119/119 passed (18 files; new: fit, light model, hotspot placement, mask layer maths, long-press, room view); end-to-end 83 passed, 1 skipped (84 = 4 shell + 8 room tests × 7 viewports; the cluster test is skipped on desktop, where the room is large enough for every hotspot). Lint, format and type checks clean. Screenshots checked by eye at 1024 × 576, 853 × 480, 390 × 844, 844 × 390, 820 × 1180, 1180 × 820 and 1440 × 900.

Development-machine build (not a Pi measurement): JS 521.1 KB (159.1 KB gzip), CSS 27.4 KB, fonts 84.9 KB; room images are separate files loaded per viewpoint (front night: 17 KB background + 35 masks). Light layers per viewpoint: 10. Rendering cost on the Pi is `[NEEDS-TEST]` in Phase 6.

## M4 — Device controls and master power (2026-12-07)

- **Device sheet** (`devices/DeviceSheet.tsx`): one sheet for every light, built only from the light's declared capabilities. Continuous brightness gets a fill slider; stepped brightness (RF ceilings, IR remotes) gets a − / + stepper that shows the believed step ("~3 of 5 · 60%"); RGB lights get a colour disc and nine quick swatches; white gets a Kelvin slider or preset chips; effects get chips and "Stop effect", with a note that the room image shows a still colour and never flashes. Nothing a light cannot do is shown. Header: name, location, power switch, confidence chip (Confirmed / Assumed / Unknown / Offline / Queued / Sending / Checking), transport badge, SIM tag, "Provisional" for unconfirmed profiles. It slides in from the left over the light list on Home (the room stays visible), from the right elsewhere, and is a bottom sheet with a drag handle on phone portrait. Focus is trapped and returned to the opener; Escape closes.
- **Honest results**: each command result is put in plain words (`resultText`). A Bluetooth write without read-back says "Sent over Bluetooth, but not read back, so the state is assumed"; IR and RF say "One-way: the light cannot confirm"; failures say "Not done:" with the reason and a Retry button. Failure toasts appear only for commands from this screen, and offer "Open" when the sheet is closed.
- **Unknown and offline**: a toggle remote in an unknown state is never driven. Its controls are locked and the sheet asks "It is on" / "It is off" (a correction: nothing is sent). A light with separate on and off commands offers "Send On" / "Send Off". Offline lights explain that they are not responding and disable their controls. "Fix shown state" corrects the believed state of one-way lights without sending anything; read-back lights (Govee) do not offer it.
- **Names**: "Name and location" renames a light by location, with validation (no duplicates) shown in the form.
- **Master power and groups** (`devices/powerSummary.ts`, `MasterPower.tsx`): the summary distinguishes all on, all off, some on, unknown, offline and pending, and says what it is ("2 of 7 on · 1 unknown · 1 offline", "updating…"). "All lights" and each group have separate Off and On buttons (a single switch cannot express "some on" or "unknown"). Both run at once, with no confirmation, and show an Undo toast for 6 s that restores each light's previous power and level. Offline lights and toggle remotes in an unknown state are skipped and counted in the toast. Group power is a client-side loop over `sendCommand` in the prototype; a `POST /groups/{id}/power` endpoint is a Phase 5 option.
- **Devices screen** (`screens/DevicesScreen.tsx`): master and group cards, filter (All / On / Needs attention, with counts), "New group", one "SIM · all simulated" tag, a grid of device cards (switch top-right, confidence and transport chips) that becomes a list on phone portrait. The group editor (`GroupSheet.tsx`) names a group, picks an icon and members, validates, and deletes after a confirmation dialog (destructive). All On and All Off never ask.
- **Controls** (`components/controls/`): fill slider (pointer drag with capture, arrows, Page Up/Down, Home/End, throttled at 150 ms while dragging with the final value always sent), stepper, colour disc, swatch grid, power switch, confidence chip, transport badge. All labelled for screen readers with value text.
- The room view and the light list now open the same device sheet; long-press still toggles.

Not built, by decision: "Discover / add device" (no decorative controls; adding real devices is Phase 5+). The on-screen keyboard for text entry on the kiosk (rename, group names) is planned in M8; until then text entry needs a hardware keyboard on the Pi.

Spec changes: `COMPONENT_SPECIFICATION.md` MasterPower row (Off and On buttons instead of a switch; no confirmation; Undo). `OPEN_QUESTIONS.md`: Q-04, Q-09, Q-17, Q-26, Q-28 and Q-29 marked resolved by the Phase 4 directive; Q-30 added (should All On restore the last scene?).

Checks found and fixed during M4: power-card summaries were cut off and broke mid-phrase (text-only buttons, a smaller ring, wrapping only between parts); device-card switches overflowed narrow cards (moved to the top-right corner); the colour section was unbalanced (nine swatches in a 3 × 3 grid); on the 853 × 480 panel the swatches were 50 px wide (the disc is now 132 px there, so swatches keep 60 px); the sheet and its controls used separate command senders, so Retry did not work (one sender per sheet). The room long-press end-to-end test now closes the sheet that a short tap opens.

Results: unit 144/144 passed (21 files; new: power summary, device sheet by capability, stepper, slider keys, unknown and offline states, fix state, rename, result wording, All off with Undo, attention filter, group create/delete, throttled sender); end-to-end 125 passed, 1 skipped (126 = 4 shell + 8 room + 6 device tests × 7 viewports; the cluster test is skipped on desktop). The device e2e tests include a check that every chip, stepper button and swatch in the sheet meets the touch minimum for the layout. Lint, format and type checks clean. Screenshots checked by eye at 1024 × 576, 853 × 480, 390 × 844, 844 × 390, 820 × 1180, 1180 × 820 and 1440 × 900.

Development-machine build (not a Pi measurement): JS 560.3 KB (168.6 KB gzip), CSS 42.9 KB. Code splitting is scheduled for M9.
