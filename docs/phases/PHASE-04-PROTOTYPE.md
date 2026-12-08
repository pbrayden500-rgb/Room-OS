# Phase 4 — Interactive prototype: Implementation Record

| | |
|---|---|
| Dates | 2026-12-07 to 2026-12-08 |
| Branch | `phase-4/prototype` (from `d138498`, the approved 3B commit). **Not merged into `main`** |
| Scope | A complete, touch-first React prototype of ROOM OS running against an in-browser **simulated** device engine, with placeholder room artwork. No backend, no hardware, no deployment, no final artwork |
| Status | Complete. **Awaiting owner review and approval.** Phase 5 not started |
| Detailed log | [`PHASE-04-DEVLOG.md`](PHASE-04-DEVLOG.md) (per milestone: what was built, checks, fixes, test counts) |

## 1. Objectives

Carry out the Phase 4 Interactive Prototype Authorization: build the interface designed in Phase 3B as a working prototype, prove the data contract and the honest state model (requested, assumed, confirmed, unknown) against a simulator, integrate the hybrid room view with placeholder artwork so the owner's artwork can be dropped in later, and give the owner a private way to review it on the iPhone.

## 2. Milestones

| # | Commit | Contents |
|---|---|---|
| M1 | `42f9ffa` | Vite + React + TypeScript app, tokens v0.2, self-hosted Fraunces and Inter, app shell with layout modes (panel 1024 × 576 and 853 × 480, phone portrait and landscape, tablet, desktop), navigation, SIMULATION badge, CI |
| M2 | `00688c7` | Data contract (strict Zod schemas, `RoomApi`, events; JSON Schema in `docs/api/`; `API_CONTRACT.md`), in-browser simulator (seven provisional lights, per-transport queues, faults, drift, routines, climate, battery, PIN, configuration import/export), room store |
| M3 | `e49efa8` | Room view: generated placeholder room package (two viewpoints, night/day, 70 surface masks), CSS and static-canvas renderers, normalized hotspots, clustering, long-press, list fallback. `ROOM_ARTWORK_INTEGRATION.md` |
| M4 | `6a90286` | Capability-driven device sheet, master power with Undo, groups, Devices screen |
| M5 | `fbf7450` | Home dashboard, Scenes library and scene editor |
| M6 | `52cab6f`, `43d37ca` | Routines and editor, Climate with history chart; simulated assistant and music sync (both **removed** in the scope refinement, §2a) |
| M7 | `dca2da9` | Customize (theme, accessibility, Home, room view, units). **Room editor and artwork import on hold** for the owner's Blender model |
| M8 | `a3b670f`, `227fb83` | Screen sleep and wake-shield, simulated battery, owner PIN, Settings, More; first-run setup, kiosk on-screen keyboard, Diagnostics with simulator controls |
| M9 | `c409f41` + this commit | Code splitting; axe accessibility sweep and fixes; link-lost, error and not-found states; layout and tile fixes; screenshot gallery; private preview; development-machine performance measurements; this record |

## 2a. Scope refinement (2026-12-08, owner decision)

After the M9 report the owner removed the **AI assistant** and **music synchronization** permanently, to keep ROOM OS simple and focused on reliable lighting control. Both were taken out of the app (screens, routes, Home, More, Settings, simulator, styles, tests), the contract (version 0.2.0; `API_CONTRACT.md` §9), the requirements, architecture (AD-12), roadmap and specifications. Home was rebalanced: no button in the greeting, scene tiles that fill the panel's left column, a filled tablet-portrait Home, and a compact-panel widget that no longer truncates. The Blender room-model integration stays deferred. Details: `PHASE-04-DEVLOG.md`, "Scope refinement".

## 3. Deviations from the plan

| Planned | Outcome | Reason |
|---|---|---|
| M7 room editor (R-01) and local artwork import | **On hold**, shown in the app as "not available yet" | The owner asked to pause room-model work while building a Blender model (2026-12-07). The room package format and the integration procedure (`ROOM_ARTWORK_INTEGRATION.md`) are ready for it |
| Owner review on the iPhone | Preview delivered; the review itself is the owner's next step | Needs the owner |
| WebGL2 compositor | Not built | The CSS compositor plus a static-canvas fallback met the needs in simulation; WebGL2 stays an option if the Pi needs it |
| Fault-injection panel as "developer only" | Built into Diagnostics as labelled "Review aid" controls, simulation only | So the owner can try failure states on the iPhone |

## 4. Verification

All results below come from this development container (cloud Linux, headless Chromium). None are Raspberry Pi results.

| Check | Result |
|---|---|
| Unit and component tests (Vitest) | **229 passed, 0 failed** (31 files) (after the scope refinement; 252/252 in 34 files before it) |
| End-to-end tests (Playwright, 7 viewports) | After the scope refinement: **463 passed, 0 failed, 6 skipped, 0 flaky** (469 = 67 tests × 7 viewports; accessibility sweep 140/140). Before it: 519 passed, 0 failed, 6 skipped (525 = 75 tests × 7 viewports). The 6 skips are by design: "Home fits the panel without scrolling" runs only on the two panel viewports, and the cluster test is skipped on the desktop, where the larger room view does not crowd the hotspots |
| Accessibility (axe-core 4.14.1, WCAG 2.0/2.1/2.2 A and AA tags) | No violations on every screen and key state at all 7 viewports after fixing two rules (`label-content-name-mismatch`, `aria-prohibited-attr`); details in `ACCESSIBILITY_SPECIFICATION.md` §9 |
| Lint (ESLint), format (Prettier), types (`tsc --strict`) | Clean |
| Build | First-load JS 184.8 KB gzip by Vite's count after the scope refinement (191.5 KB before; budget 250 KB); CSS 13.8 KB gzip |
| Performance (development machine) | Idle 0 % main thread with no layouts; tap to drawn card median 2.1 ms (9.6 ms at 4× CPU throttle); no leak across three visits to every screen. Full table and caveats: `PERFORMANCE_BUDGET.md` §11a |
| Secrets and personal data | No secrets, credentials, location or private photos in the diff; `docs/references/` untouched; the owner's room files go to the git-ignored `frontend/room-private/` |
| Private preview | Published as a private (owner-only) Claude artifact built from `npm run build:artifact` (placeholder art only); loaded in the real viewer with no console errors. Republished in place after the scope refinement (same link; old files replaced), from the same code the tests above ran against |

## 5. Screenshots

33 screenshots of the prototype (35 before the assistant and music screens were removed) (panel at 1280 × 720 device pixels, compact panel, phone, phone landscape, tablet, desktop) are in [`design/previews/prototype/`](../../design/previews/prototype/README.md), generated by `npm run screenshots` with a fixed clock (8 December 2026, 19:42). They show simulated data and placeholder room art.

## 6. Known issues

- On screens shorter than the compact panel (the kiosk view on a phone held sideways, 390 px tall), Home's left column scrolls. The panel sizes do not scroll.
- No manual VoiceOver pass, manual keyboard walkthrough or colour-vision screenshots yet.
- Zod, React DOM and React Router make up most of the first bundle; `zod/mini` is a possible Phase 5 saving.
- Everything about the Pi (Chromium version, GPU compositing, touch latency, wake-shield on the real backlight) is unverified until Phase 6.

## 7. Decisions for the owner

| ID | Decision | Built default |
|---|---|---|
| — | Approve the Phase 4 prototype (look, feel, flows) after the iPhone review | — |
| Q-30 | Should All lights → On restore the last scene? | Each light on at its last level |
| Q-31 | Climate comfort ranges | 19–24 °C, 40–60 % `[PROPOSED]` |
| Q-32 | Settings unlock time after the PIN | 5 minutes from the last change `[PROPOSED]` |
| Q-23/24/25 | Room artwork viewpoint, day variant, fish tank glow | Owner's Blender model |
| Q-27 | May the final room artwork be committed? | No: Pi and backups only |

## 8. Approval

**Approved** by the owner at `a50b04f` on 2026-12-08, together with the Phase 5 authorization and its product decisions (see `PHASE-05-BACKEND.md`).
