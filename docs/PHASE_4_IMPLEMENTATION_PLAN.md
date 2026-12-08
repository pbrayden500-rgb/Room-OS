# ROOM OS — Phase 4 Implementation Plan (interactive prototype)

| | |
|---|---|
| Document version | 1.0 (Phase 3B) |
| Status | **PROPOSED. Phase 4 has not started and needs explicit owner approval** |
| Builds on | All Phase 3B design docs; `DEVELOPMENT_ROADMAP.md` Phase 4 |
| Last updated | 2026-12-08 |

---

## 1. Objective

A reviewable, premium, **simulation-backed** prototype of the whole ROOM OS interface, running in a browser, that the owner can use on the iPhone and a desktop (and later on the panel). It proves the design, the hybrid room visualization and the interaction model before the backend is locked in (Phase 5).

## 2. Scope

### In scope

- React + TypeScript + Vite single-page app in `frontend/`.
- Design tokens from `design/tokens/tokens.css` (copied unchanged), self-hosted fonts, icon set.
- Layout modes: panel (1024 × 576 and 853 × 480), phone (390 × 844), desktop (1440 × 900).
- Screens marked "Build 4" in `SCREEN_INVENTORY.md`: Home (room view and list), Devices, device sheets, Scenes and editor, Routines and editor (simulated scheduling), Climate (simulated sensor), Room editor (local artwork import), Customize, Display & sleep settings (UI only), Diagnostics (simulated), first-run setup, global overlays and power-state UI (wake-shield, dimmed, ambient, asleep simulated in the browser).
- **Hybrid room compositor** (`ROOM_VISUALIZATION_PLAN.md`): CSS implementation, cover/contain mapping, clustering, overlay editing, manifest load/save (browser storage in Phase 4).
- **In-browser simulator** for the seven lights and the HTS2 sensor: capabilities per device profile; confirmed (BLE) versus assumed (IR/RF) behaviour; latency; fault injection (offline, timeout, failure); "unknown after restart"; invalid-clock mode; simulated battery provider. Every simulated element is labelled.
- A typed `RoomApi` interface with a `SimApi` implementation. Phase 5 adds `HttpApi` against the FastAPI backend without changing screens.
- Tests, lint, type checks and CI for the frontend.

### Out of scope

- The production backend, database, authentication server and WebSocket server (Phase 5).
- Any hardware integration, Pi deployment or kiosk configuration (Phases 6–7).
- Public deployment of any kind.
- The final room artwork (owner) and the optional 3D view.
- ~~The AI assistant's real provider (Phase 9).~~ **Removed (2026-12-08):** the owner removed the AI assistant and music sync permanently. Both had been built as simulated screens in M6 and were taken out in the Phase 4 scope refinement.

## 3. Dependencies (to be pinned with a lockfile)

All are pure JavaScript, so ARM64 is not a concern for the browser bundle. Build tooling runs on the developer machine or CI now and on the Pi later (Q-15).

| Package | Why | Alternative considered |
|---|---|---|
| react, react-dom | Approved UI framework (AD-03 as amended) | — |
| typescript (`strict`) | Approved | — |
| vite | Approved build tool; fast dev server with LAN access for iPhone review | — |
| react-router | Routes from `INFORMATION_ARCHITECTURE.md` §3 | Hand-rolled router (more code to test) |
| zustand | Small store for devices, scenes, routines, room, system state | Redux Toolkit (heavier); React context only (re-render cost) |
| lucide-react | Icon set (ISC licence `[REPORTED]`), tree-shaken | Hand-made SVGs (as in the wireframes) |
| @fontsource packages for the chosen fonts | Self-hosted WOFF2, no CDN | Manually copied font files |
| zod | Validates the room manifest and simulator fixtures with bounds | Hand-written guards |
| vitest, @testing-library/react, jsdom | Unit and component tests | Jest (slower with Vite) |
| @playwright/test, @axe-core/playwright | End-to-end, visual and accessibility tests | Cypress |
| eslint, prettier (+ TS and React plugins) | Conventions (`CLAUDE.md` §7) | — |

**Not included in Phase 4:** React Three Fiber/Three.js (3D is now optional future), any charting library (the climate chart is a small SVG component), any analytics.

## 4. Proposed structure

```text
frontend/
├── index.html
├── package.json, package-lock.json, tsconfig.json, vite.config.ts, .nvmrc
├── public/room-placeholder/          placeholder art (from design/assets)
├── src/
│   ├── app/          AppShell, mode detection, router, providers
│   ├── styles/       tokens.css (copy), base.css
│   ├── components/   per COMPONENT_SPECIFICATION.md
│   ├── room/         compositor: mapping, overlays, hotspots, clustering, editor
│   ├── screens/      one folder per screen ID
│   ├── state/        stores (devices, scenes, routines, room, system, power)
│   ├── api/          RoomApi interface, SimApi; types shared with Phase 5
│   ├── sim/          device profiles, simulator engine, fault injection, clock, battery
│   └── lib/          kelvin, intensity curve, formatting, a11y helpers
├── tests/            Playwright specs + screenshots
└── README.md
```

A git-ignored `frontend/public/room-private/` folder lets the owner preview their own artwork locally without committing it (Q-27).

## 5. Milestones

Each milestone ends with screenshots at the three layout sizes and a short note in the Phase 4 record.

| # | Milestone | Contents | Acceptance |
|---|---|---|---|
| M1 | Foundation | Vite app, tokens, fonts, icons, AppShell with rail/tab bar/top nav, status strip with SIMULATION badge, routing, mode detection, CI (lint, types, unit tests, build) | Shell renders in all modes; CI green |
| M2 | Simulator and API | Device profiles L-01…L-07 and HTS2, `RoomApi` + `SimApi`, command lifecycle (pending → confirmed/assumed/failed), fault injection panel (developer only) | Unit tests for every lifecycle path; simulated labels everywhere |
| M3 | Room compositor | Background variants, procedural overlays, hotspots with states, clustering, cover/contain, summary line, list view | Mapping and clustering unit tests; visual tests of the presets; hit tests at all sizes |
| M4 | Devices and sheets | D-01, D-02 variants per capability (RGB, CT, step-only, preset colours), D-03, D-04 | Every control reflects capabilities; one-way devices never show Confirmed |
| M5 | Scenes and Home | SC-01, SC-02, master power with undo, Home widgets | Scene activation with partial failure handled; undo works |
| M6 | Routines and climate | RT-01, RT-02 with the simulated scheduler, invalid-clock mode, overrides; EN-01 | Invalid clock pauses time routines in tests; DST and catch-up rules unit-tested |
| M7 | Room editor | R-01, local artwork import (validation, aspect check), overlay handles, manifest save/rollback in browser storage | Editor round-trip test; manifest validation rejects out-of-bounds values |
| M8 | Settings, power UI, setup, diagnostics | ST-01 (UI), CU-01, DG-01 (simulated), SU-01…SU-06, wake-shield and power states in the browser, simulated battery | Wake-shield test: a click during wake never reaches the control underneath |
| M9 | Polish and review | Empty/error/offline states, reduced motion, accessibility pass, performance pass, owner review build | `axe` clean; owner reviews on the iPhone (`PROTOTYPE_REVIEW_PLAN.md`) |

## 6. Testing

| Layer | What |
|---|---|
| Unit (Vitest) | Kelvin and intensity curves; cover/contain mapping (property-based with random sizes); clustering; simulator lifecycle; routine scheduling (incl. invalid clock, DST, catch-up); manifest validation |
| Component (RTL) | Each component's states, keyboard behaviour and accessible names |
| End-to-end (Playwright) | Primary flows at 1024 × 576 @1.25, 853 × 480 @1.5, 390 × 844, 1440 × 900; screenshots for review; reduced-motion run; `axe` on every screen; target-size checks |
| Performance | Bundle size budget (`PERFORMANCE_BUDGET.md` §6); compositor frame timing in Chromium with CPU throttling as a rough Pi proxy (real measurement in Phase 6) |

Test output is included in the Phase 4 report (`CLAUDE.md` §8).

## 7. Definition of done (Phase 4)

1. Every Build-4 screen works in simulation at the three layout sizes.
2. Every simulated device and the app as a whole are visibly labelled as simulated.
3. Tests, lint and type checks pass in CI, with output in the report.
4. No secrets, personal data or private references in the repository or build.
5. The owner has reviewed it on the iPhone using an approved method and approved the look and feel.
6. Docs updated: `PROJECT_STATUS.md`, `CHANGELOG.md`, affected specs, and `docs/phases/PHASE-04-PROTOTYPE.md`.

## 8. Risks

| Risk | Mitigation |
|---|---|
| The CSS compositor looks flat or slow | Canvas pre-composite fallback; WebGL2 compositor as an option (`ROOM_VISUALIZATION_PLAN.md` §4.2) |
| Owner artwork arrives late | Placeholder art keeps everything testable; the editor makes swapping trivial |
| iOS Safari differences (`plus-lighter`, safe areas) | Test early on the owner's iPhone; `screen` blend fallback |
| Scope creep | Resolved for the assistant and music sync by removing them (2026-12-08); every later feature needs its own approval |
| Simulator diverges from real devices | Device profiles mark unverified capabilities; Phase 7 replaces them with tested facts |

## 9. Decisions needed before Phase 4 starts

| ID | Decision |
|---|---|
| Q-04 | Fonts (Fraunces/Inter proposed) and design direction approval |
| Q-09 | Light names (or keep placeholders) |
| Q-17 | Review method for the interactive prototype (LAN dev server, private Claude artifact or Codespaces) |
| Q-26 | Long-press on a hotspot toggles power? |
| Q-28 | Allow direct taps while dimmed? (default: no) |
| — | ~~Include the assistant screen shell in Phase 4, or defer to Phase 9?~~ Built in M6, then removed with the feature (2026-12-08) |
