# Phase 5 follow-up — Targeted UI refinement: Implementation Record

| | |
|---|---|
| Requested | 2026-12-09, by the owner, after reviewing the Phase 5 prototype ("ROOM OS — Targeted UI Refinement") |
| Branch | `phase-5/ui-refinement` (from `phase-5/backend` at `0efc58c`). Not merged into `main` |
| Status | **Approved by the owner (2026-12-09)**, with minor refinements and the backend PIN removal carried out in `PHASE-05-LAN-SIMPLIFICATION.md` |
| Scope | Frontend only. The backend is unchanged |

---

## 1. What the owner asked for

Not a redesign: keep the dark theme, amber accents, typography and horizontal navigation, and **remove visual clutter**. Make the bedroom visualization dominant on Home, give every dimmable light a horizontal brightness slider, remove the PIN, sign-in and onboarding, move diagnostics into Settings, and defer battery and administrative features. No AI assistant or music sync. No Home scrolling on the 1280 × 720 touchscreen at standard text size.

## 2. What changed

| Request | Result |
|---|---|
| Remove scene cards, next-routine card and activity widget from Home | Done. Scenes live only on **Scenes**. The greeting is gone too. `nextRoutine` moved to `routines/routineModel.ts` (Routines still uses it) |
| Temperature and humidity in the top bar | **Climate chip** (`app/StatusStrip.tsx`) beside the simulation indicator and the clock; it links to Climate and says "simulated sensor" to screen readers. The battery chip is gone |
| Enlarge the bedroom visualization | Panel (1024 × 576 CSS): the room is **664 × 516 px**, about 58 % of the screen, against a 360 px light list (e2e asserts > 55 %). Compact panel (853 × 480): 553 × 430 beside 300 px |
| Keep individual controls on the right; master power accessible | Right column: **All lights Off / On** as one slim row, then one row per light: name button (opens the light sheet), brightness slider, power switch |
| Fewer borders, containers and technical labels | Light rows are separated by hairlines, not cards; master power lost its card; per-row "SIM / Assumed / IR" tags replaced by one footnote ("All simulated · IR/RF state assumed"). Row notes appear **only** when they matter: *Sending…*, *Offline*, *Unknown*, *Last command failed*, or a running effect |
| Honest state | Unknown state shows an empty "—" track and a dashed "?" switch; one-way lights' levels are called assumed in the footnote and the sheet; the global **Simulation** indicator and the per-light SIM tag in the sheet stay |
| Horizontal sliders for every dimmable light, with percentage and on/off | `devices/BrightnessSlider.tsx` on Home and in the light sheet, for RF ceiling, IR and BLE lights alike. The RF and IR stepper was removed |
| Easy on a 7-inch screen | The whole row height is the touch target: **60 px** on the panel (≈ 9 mm at scale 1.25), **50 px** on the compact panel (≈ 9 mm at 1.5); the track is drawn inset |
| Snap to discrete levels | Stepped lights snap to the levels in their capability profile: RF ceiling 10 levels (10–100 %), IR Accent A 5 levels (20–100 %). The sheet says "N levels, as the remote offers them". These profiles are **placeholders** `[ASSUMPTION]` until the remotes are captured (Phase 7) |
| Don't invent capability or confirmed state | Levels come only from the device's capabilities. A toggle-only remote in unknown state has its slider disabled until the state is fixed. Nothing is shown as confirmed unless the device reports it |
| Prevent excessive commands while dragging | Stepped (IR/RF) lights send **once, on release**. Continuous (BLE) lights send at most every **150 ms** while dragging, and always send the final value. Releasing at the current level of a light that is on sends nothing. Setting a level on a light that is off turns it on (one command) |
| Colour and white in an expanded panel; tap the room to open | The light sheet (unchanged otherwise) opens from the row name or from the light's hotspot in the room |
| Remove PIN, PIN-protected settings, sign-in, onboarding | Removed: `SetupScreen`, `SignIn`, `PinHost`, `state/owner.ts`, the Settings access section. `/setup` redirects to Home. Settings save without a PIN. If the app cannot reach the room controls it says so and offers **Try again** |
| Trusted local network | Documented (`SECURITY_PLAN.md` note, `frontend/README.md`). See §5 for what the backend still contains |
| Diagnostics into Settings | **Settings** has three tabs: **General**, **Appearance** (was Customize) and **Diagnostics**. `/customize`, `/diagnostics` and `/more` redirect there. **More** is gone; the phone tab bar shows Settings instead |
| Defer battery and administrative features | No UI for battery status, battery sleep or the battery simulator; no restart, shut down, updates, backup and restore, reset or manual clock. Settings → General → About lists them as deferred |
| No assistant or music | Not reintroduced |

Other fixes found on the way:

- `lib/useNow.ts`: unstable subscribe and snapshot functions could cause "Maximum update depth exceeded" once the top-bar clock was the only subscriber. A regression test (`useNow.test.tsx`) fails on the old code.
- The kiosk flag forces the panel layout only in landscape; a portrait kiosk window falls back to normal detection, because the panel layout needs a landscape screen.
- With **Larger text** on the panel, or on the compact panel, the top bar shows icons only (each 60 or 50 px square), so the climate and clock always fit.
- The simulator's demo start (`?setup=skip`, `#demo`, `#panel`) no longer stores a PIN of 1234.

## 3. Verification (development container, 2026-12-09)

| Check | Result |
|---|---|
| Frontend unit tests (Vitest) | ✅ **250 passed** in 36 files |
| TypeScript `tsc -b`, ESLint, Prettier | ✅ Clean |
| End-to-end against the simulator (Playwright, 8 viewports) | ✅ **477 passed, 13 skipped, 0 failed**. The skips are conditional: panel-only checks (room share, Home no-scroll) on non-panel viewports, the top-bar check on phones, and the cluster test on desktop (every hotspot fits there). axe-core reports no violations on any route, on Home with a light sheet open, in kiosk mode, and with high contrast and larger text |
| End-to-end against the real backend | ✅ **5 passed** (Home slider End → backend snapshot reads `confirmed`, 100 %; restart; a second browser needs no sign-in) |
| Backend tests (unchanged code) | ✅ 154 passed, 1 skipped, 1 hardware test deselected |
| Screenshots | 30 regenerated in `design/previews/prototype/` (panel 1024 × 576 at scale 1.25 = 1280 × 720 pixels; compact; phone; phone landscape; tablet; desktop) |
| Private preview | Republished (owner-only) |

The first full e2e run of this work found 13 failures, all fixed before the run above:

- axe "label-content-name-mismatch" on the climate chip and the row name buttons;
- the top-bar border made the nav items 59 and 49 px tall (one pixel short of 9 mm);
- the compact Home list overflowed by 7 px;
- the routine editor's time steppers lost their styles (shared CSS removed by mistake);
- the top bar overflowed with larger text, and in a portrait kiosk window;
- a phone test tapped a hotspot that is merged into a cluster on small screens.

## 4. What is measured, assumed or untested

- `[VERIFIED]` in this container's Chromium: layout sizes and no-scroll on the panel and compact viewports; send-on-release and the throttle (unit and e2e tests); accessibility (axe).
- `[ASSUMPTION]` Physical sizes (60 px ≈ 9 mm) come from the assumed pixel pitch of the Touch Display 2; they are not measured.
- `[ASSUMPTION]` The level counts for the RF and IR remotes are placeholders in the capability profiles.
- `[NEEDS-TEST]` Slider feel on the real touchscreen (drag accuracy, palm rejection) and the Pi's frame rate while dragging: Phase 6.
- Not changed: the 150 ms BLE throttle is a starting value, not tuned against the Govee strip.

## 5. Known limitations and follow-ups (need the owner's decision)

1. **The backend still contains the Phase 5 PIN and session code.** Nothing in the app uses it, and with no PIN set every protected call is allowed. Removing it from the service and the contract is backend work, paused until this review.
2. **Phones on the home network.** The service listens on loopback only by default. Letting phones on the local network reach it without sign-in (Q-33) needs a backend and deployment decision, e.g. binding to the LAN address and restricting by address range. Not done.
3. The JavaScript bundle is about 598 kB before compression (608 kB before this change); the build warns at 500 kB. Not addressed here.
4. Docs from Phase 3B (information architecture, screen inventory, responsive layouts, security, power management, components) carry a note at the top saying where this refinement supersedes them; their bodies were not rewritten.

## 6. Approval

Awaiting owner review. No merge into `main`, no backend development and no Phase 6 work until approved.
