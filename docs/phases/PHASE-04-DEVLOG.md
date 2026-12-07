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
