# Phase 5 — Production backend: Implementation Record

| | |
|---|---|
| Phase | 5 — Software implementation (production backend), **simulation only** |
| Authorized | 2026-12-08, with approval of the Phase 4 prototype at `a50b04f` |
| Branch | `phase-5/backend` (from `a50b04f`). Not merged into `main` |
| Status | **Complete, awaiting owner approval.** Phase 6 has not started |
| Versions | App 0.5.0; contract 0.3.0 |

---

## 1. Objectives

Build the ROOM OS service that will run on the Pi: persistent devices, scenes, routines and settings; capability-based control through per-transport command queues; secure owner authentication; REST and WebSocket sync; offline-first operation; and connect the approved Phase 4 interface to it without redesigning it. Real hardware stays out of scope (Phase 7).

## 2. Milestones and commits

| Milestone | Commit | What it delivered |
|---|---|---|
| M1 Skeleton | `bb7d79c` | Package, settings from `ROOMOS_*` variables, JSON logging, contract models, SQLite (WAL) on one worker thread with migrations, CI |
| M2 Devices | `b0cbecd` | Inventory file, capability profiles, registry, simulated and unavailable adapters, command lanes, scenes and groups |
| M3 Engines | `52c37ed` | Routine engine, clock trust, climate history, activity log, settings, restart recovery |
| M4 API | `94c7b72`, `b2f4d9c` | REST and WebSocket API, auth, sessions, rate limits, OpenAPI export; complete schemas and the restart close code |
| M5 Integration | `a1dce2b`, `6435422`, `3b66a3d` | `HttpApi`, generated contract types, sign-in, °F/12h defaults, All On restore in both implementations; real-backend end-to-end tests; parity and CI checks |
| M6 Hardening and docs | `eb76f5e` and the final docs commit | Adapter contract suite, randomized state-machine tests, measurement tool, idle-socket fix, deployment drafts, measurements, documentation |

## 3. How the directive was met

| Directive item | Where |
|---|---|
| §1 Product decisions | All Lights On restores previous settings (`services/commands.py`, `services/registry.py`; simulator too). Comfort 66–75 °F, 40–60 %. °F and 12-hour defaults (`services/settings.py`, frontend defaults). 5-minute unlock (`services/auth.py`). Assistant and music absent. Artwork stays private; Blender work deferred |
| §2 Backend architecture | FastAPI, Pydantic v2, SQLite; REST and WebSocket; OpenAPI-generated client types; per-transport queues; capability-based controls; structured JSON logs; automatic resync after reconnection; Argon2id PIN, sessions with expiry, rate limits; the frontend contains no hardware code |
| §3 Lighting architecture | Device count, hubs and capabilities come from the inventory file (tests with 1 and 12 devices); 11 room zones mapped to fewer devices (`test_eleven_zones_map_to_fewer_devices`); groups; editable names; requested (`pending`), assumed, confirmed and unknown state; offline and unsupported handling |
| §4 Offline-first | Routines, read-back and climate run with no client; all state in SQLite; restart recovery; untrusted clock holds time-based routines; `test_offline.py` blocks every non-loopback socket |
| §5 Hardware constraints | No hardware command exists. Real adapter names map to an `unavailable` adapter that sends nothing. No compatibility claims |
| §6 Performance | §5 below. Container figures only |
| §7 Security | Loopback by default, no port forwarding, no credentials in Git (the PIN is set at setup, stored as Argon2id), owner-only system actions, Origin checks, strict headers |
| §8 Preserve Phase 4 | Same screens and layouts; only additions are the sign-in screen and the °F/12h defaults. Simulator kept for development, tests and the preview |
| §9 Tests | §4 below |
| §10 Git | One commit per milestone on `phase-5/backend`; docs, changelog, decisions (AD-13 to AD-17) and open questions updated |

## 4. Verification

All results are from the development container (x86-64, 4 CPUs), 2026-12-08, unless marked CI.

| Check | Result |
|---|---|
| Backend `pytest` | **154 passed, 1 skipped, 1 deselected** (the skip: the availability check does not apply to the stand-in adapter; the deselected test is the Phase 7 hardware placeholder) |
| Backend `ruff check`, `ruff format --check`, `mypy --strict` | Clean |
| Frontend unit tests (Vitest) | **249 passed** (34 files), including the compile-time contract type check and the inventory parity test |
| Frontend lint, format, type check, builds | Clean |
| End-to-end against the simulator (Playwright, 7 viewports, axe) | **463 passed, 6 skipped, 0 failed**; no accessibility violations |
| End-to-end against the real backend (Pi build served by the service) | **5 passed**: first-run setup, control with read-back confirmation, °F and 12-hour display, resync after a service restart, sign-in on a new browser (session cookie not readable by scripts) |
| CI (GitHub Actions) | Backend and frontend workflows green on this branch |

Directive §9 coverage:

| Area | Tests |
|---|---|
| API endpoints, invalid requests | `test_api.py` (32 tests: every route group, 422 validation, id mismatch, conflicts) |
| WebSocket sync, lost connections | `test_ws.py` (snapshot first, ordered `seq`, two clients, restart 4503, signed-out 4401, silent 4408, slow subscriber); `HttpApi.test.ts` (sequence gaps, restart handover, sign-out, pings, offline); e2e restart test |
| Authentication | `test_api.py` (setup local only, 401, sign-in, lockout 429, owner gating, session revoke, PIN change, PIN never stored in clear, cross-site refused) |
| Command queues, concurrent commands | `test_commands.py` (24 tests), `test_state_machine.py` (12 seeded random sequences, about 80 operations each), `test_adapter_contract.py` |
| Scene execution | `test_commands.py`, `test_api.py` |
| Routine scheduling | `test_routines.py` (15), `test_domain.py` (DST, catch-up, missed, sun offsets) |
| Database persistence, restart recovery | `test_persistence.py` (16), restart tests in `test_routines.py` and `test_api.py` |
| Offline operation | `test_offline.py` |
| Frontend regression | Full simulator e2e and unit suites above |

<!--PERF-->

## 6. Known limitations

- **Simulation only.** Every light, hub and sensor is simulated. Nothing about real hardware was verified. `[NEEDS-TEST]` in Phase 7.
- **Loopback only.** The service listens on `127.0.0.1`, so phones on the home network cannot reach it yet (Q-33, Phase 6). The panel and a development computer can.
- **Sun times** are fixed simulated values until a location is set (Q-12); `astral` is not yet added.
- **Shut down** is logged but does not power off the Pi, and **Updates** report "not available"; both need Phase 6 system helpers.
- **No systemd watchdog** yet: the draft unit uses `Type=exec`. sd_notify readiness and watchdog pings are Phase 6 work.
- **Soak length:** 15 minutes in a container, not the roadmap's 24 hours. A 24-hour soak belongs on the Pi in Phase 6, where it means something.
- **Comfort ranges** are fixed defaults; editing them in Settings is not built.
- `HEAD /` returns 405 (GET works). Harmless for browsers; noted for health checks.
- A hidden browser tab may be throttled by the browser to one timer a minute, so the server can close its socket for missing pings; it reconnects as soon as the page is visible again.
- The room editor and artwork import remain on hold for the owner's Blender model, as in Phase 4.

## 7. Pi deployment preparation (not installed)

`deploy/systemd/room-os.service` (hardened draft unit, loopback-only, memory guard) and `deploy/room-os.env.example` (placeholders only; no secrets are needed) are drafts for Phase 6. The unit passes `systemd-analyze verify` apart from the missing install path. Nothing was installed on any machine.

## 8. Decisions for the owner

| Item | Built as | Your call |
|---|---|---|
| Q-11 | The panel controls lights without a PIN; settings and system actions need it; other browsers sign in once | Confirm, or say how guests should be treated |
| Q-14 | One-way lights show **unknown** after a restart (AD-16) | Confirm, or prefer "last assumed, flagged stale" |
| Q-33 | Loopback only for now | Choose how phones reach the Pi, for Phase 6 |
| AD-13 to AD-17 | Implemented | Approve with the phase |

## 9. Approval

Pending. Phase 6 starts only after explicit owner approval. Nothing is merged into `main`.
