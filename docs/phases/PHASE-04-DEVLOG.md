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
