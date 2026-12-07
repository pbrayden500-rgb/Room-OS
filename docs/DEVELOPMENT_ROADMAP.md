# ROOM OS — Development Roadmap

| | |
|---|---|
| Document version | 1.0 (initialization) |
| Status | Proposed. **Each phase requires explicit owner approval to begin** |
| Last updated | 2026-12-07 |

## Approval gate rules (apply to every phase)

1. A phase starts only after the owner explicitly approves it in conversation.
2. Each phase ends with a **phase report**: what was done, test results, known issues, risks, and verified versus assumed facts. A record is saved in `docs/phases/`.
3. Work happens on a dedicated branch. Merging into `main` requires separate explicit approval.
4. A phase may be split into sub-phases (e.g. 3A, 3B), each with its own gate.
5. If new information invalidates the plan, stop, report and re-plan rather than improvise.

## Timeline context

- **Today:** 2026-12-07. The Pi is ordered; the remaining primary hardware is requested for Christmas.
- **Phases 3–5 need no hardware** (simulation-first).
- **Phases 6–8 need hardware.** Realistically they start after it arrives (late December 2026 or later). `[ASSUMPTION]`
- No calendar commitments are made. Progress is gated by approval and hardware availability.

```mermaid
flowchart LR
  P1[1 Planning ✓] --> P2[2 Hardware ✓*] --> P3[3 Architecture and Design]
  P3 --> P4[4 Interactive Prototype] --> P5[5 Software Implementation]
  P5 --> P6[6 Pi Deployment] --> P7[7 Physical Lighting]
  P7 --> P8[8 Physical Assembly] --> P9[9 Advanced Features] --> P10[10 Final Testing]
  HW{{Hardware arrives}} -.-> P6
  P7 -. RF results .-> P9
```

\* Core hardware is selected. Battery and RF hardware remain provisional.

---

## Phase 1 — Product planning ✅ (completed through prior discussions)

- **Objective:** define the product and its requirements.
- **Deliverable:** the Master Project Directive v1.0, captured in `PRODUCT_REQUIREMENTS.md`.
- **Gate:** complete. Requirements are still pending approval as documented in this initialization.

## Phase 2 — Hardware selection ✅ (core); provisional (battery, RF)

- **Objective:** choose the core control hardware within budget.
- **Deliverables:** the selection recorded in `HARDWARE_INVENTORY.md` and `BUDGET.md`.
- **Open:** battery/UPS board, RF tooling, RTC battery and possible IR satellite. All need approval before purchase.

## Phase 3 — Architecture and design (in progress)

| | |
|---|---|
| **Objectives** | Initialize the repository; research; propose the architecture; define the design system, information architecture, interface specifications and room model plan |
| **3A deliverables (this initialization)** | Repository structure, `.gitignore`, the 16 initialization docs, preserved private references, research findings and the initialization report |
| **3B deliverables (after approval)** | Design token file; moodboard and type samples; wireframes (Home, Lights, device sheet, Scenes and editor, Routines and editor, Display & Sleep settings); interface specification per screen; API contract draft (OpenAPI outline); device profile drafts for L-01 to L-07; Room Survey checklist |
| **Acceptance criteria** | The owner approves the architecture (AD-01 to AD-08), the design direction and the roadmap; open questions in the "before Phase 4" list are answered or deliberately deferred |
| **Testing** | Documentation review; contrast calculations for tokens; wireframe review at panel, phone and desktop sizes |
| **Known limitations** | No hardware to validate assumptions; some primary sources could not be fetched from the dev environment |
| **Risks** | Architecture assumptions invalidated by hardware findings (mitigated by the adapter abstraction) |
| **Approval gate** | Owner approves 3A, then 3B, before Phase 4 starts |

## Phase 4 — Interactive prototype

| | |
|---|---|
| **Objectives** | Build a reviewable, premium, simulation-backed prototype of the full UI |
| **Deliverables** | React/TS/Vite app; design tokens; panel, phone and desktop layouts; navigation; Home with the room **blockout** model plus 2D fallback; Lights, device sheet, Scenes (create, edit, rename, delete) and Settings screens; an **in-browser simulator** for the seven lights (clearly labelled); the wake-shield UI; loading, empty, error and offline states; an FPS harness for the 3D view |
| **Acceptance criteria** | All primary flows usable at 1024×576 and 853×480 (panel), 390×844 (iPhone) and 1440×900 (desktop); every simulated device labelled; WCAG AA contrast; owner reviews on an iPhone and approves the look and feel |
| **Testing** | Vitest component tests; Playwright end-to-end tests at three viewports; axe accessibility checks; visual screenshots for review; manual iPhone review |
| **Known limitations** | No real backend persistence (or a minimal one); 3D performance unknown until Phase 6; room geometry approximate |
| **Risks** | 3D too heavy for the Pi (mitigated by render-on-demand and the 2D fallback); how the iPhone review is hosted (open question Q-17) |
| **Approval gate** | Owner approves the prototype's design before backend work is locked in |

## Phase 5 — Software implementation

| | |
|---|---|
| **Objectives** | Production-quality backend and integration with the prototype UI, still simulation-only |
| **Deliverables** | FastAPI service; SQLite schema and migrations; device registry and capabilities; state store; command bus (queues, rate limits, retries, coalescing); `simulated` adapter with fault injection; scene engine; routine engine (time, sun, conditions, overrides, history); auth (users, sessions, roles, PIN); WebSocket sync; settings; diagnostics; power-provider abstraction (`wall`, `simulated_battery`); adapter contract test suite; CI (lint, types, tests, build) |
| **Acceptance criteria** | All requirements tagged Phase 5 met in simulation; the contract tests pass for the simulator; multi-client sync works (kiosk, phone and desktop at once); a 24 h simulated soak test with routines shows no errors or leaks |
| **Testing** | pytest unit and integration tests; property-based tests for the state machine; Playwright end-to-end tests against the real backend in sim mode; load test with N WebSocket clients; security tests (auth, CSRF/Origin, input validation) |
| **Known limitations** | No real hardware adapters yet |
| **Risks** | Scope creep (keep P2 items out); scheduler or time edge cases (DST) need tests |
| **Approval gate** | Owner approves before anything is installed on the Pi |

## Phase 6 — Raspberry Pi deployment

| | |
|---|---|
| **Objectives** | ROOM OS runs on the Pi as an appliance with the touchscreen |
| **Deliverables** | OS install procedure; idempotent install script; systemd units (hardened); kiosk session; display rotation and touch mapping; **screen sleep and touch-to-wake verified**; brightness control; mDNS hostname; firewall; backups; update and rollback scripts; health monitoring; recovery from power loss |
| **Acceptance criteria** | Boots straight to ROOM OS without showing the desktop; sleep and wake works 50 out of 50 times with **no** accidental commands; 20 consecutive power-pull tests recover cleanly; performance budget measured and recorded; documented kiosk exit for maintenance |
| **Testing** | Boot timing; `chrome://gpu` WebGL check; 3D FPS benchmark; thermal under 3D load; memory over a 72 h soak; power-loss tests; update and rollback rehearsal |
| **Known limitations** | Lights still simulated (unless Phase 7 starts in parallel with approval) |
| **Risks** | Touch-to-wake not working with the panel off; WebGL performance; Chromium kiosk quirks |
| **Approval gate** | Owner approves before hardware integration |

## Phase 7 — Physical lighting integration

| | |
|---|---|
| **Objectives** | Replace simulators with real adapters, one device at a time |
| **Deliverables** | BroadLink IR adapter, an IR learning tool, learned code sets for L-01/L-02, the overlap investigation and IR coverage test; Govee BLE adapter (power, brightness, RGB, then extras); HTS2 sensor adapter; **RF investigation report** (steps 1–5 of `DEVICE_PROTOCOLS.md` §4.3), then the RF bridge if feasible; per-device test records |
| **Acceptance criteria** | Each integrated device: ≥ 95% command success over 100 commands from the final positions (target, revised if measurement shows otherwise); correct capability declaration; correct state confidence; no cross-talk between devices. For RF devices: a documented result (integrated, fallback chosen, or blocked with reasons) |
| **Testing** | Hardware-marked contract tests; reliability runs; latency measurements; BLE contention test |
| **Known limitations** | One-way devices remain *assumed* state; some features may be impossible |
| **Risks** | RF undecodable; BroadLink firmware cloud dependency; Govee protocol gaps |
| **Approval gate** | Any RF hardware purchase needs separate approval **with justification** |

## Phase 8 — Physical assembly

| | |
|---|---|
| **Objectives** | Assemble a clean, cool and robust control centre |
| **Deliverables** | SmartiPi enclosure build; Active Cooler fit check; cable management; IR blaster placement; a thermal test report; photographs (private) |
| **Acceptance criteria** | SoC temperature stays below the throttling threshold under a sustained 3D-plus-backend load for 60 min at room temperature (target in `PERFORMANCE_BUDGET.md`); no blocked vents; secure mounting; IR coverage meets the Phase 7 criteria from the final blaster spot |
| **Testing** | `vcgencmd measure_temp` / `get_throttled` logging; stress tests; IR coverage repeat |
| **Risks** | Cooler clearance; airflow inside a closed back cover |
| **Approval gate** | Owner approves the assembled unit |

## Phase 9 — Advanced features

| | |
|---|---|
| **Objectives** | Optional and advanced capabilities, each separately approved |
| **Candidates** | AI assistant (whitelisted actions); music sync; advanced routines; motion sensors; Tailscale remote access; battery integration (if a certified board is verified compatible) |
| **Acceptance criteria** | Defined per feature at approval time. The AI assistant must pass prompt-injection and permission tests. Battery: seamless switchover with no reboot over 20 cycles, and safe shutdown verified |
| **Risks** | Feature creep; battery safety (certified hardware only); AI cost and privacy |
| **Approval gate** | Per feature |

## Phase 10 — Final testing

| | |
|---|---|
| **Objectives** | Confirm ROOM OS is ready for daily use |
| **Deliverables** | Hardware verification matrix; 7-day reliability run; security review; performance optimization report; recovery drills; final user and maintainer documentation |
| **Acceptance criteria** | `PRODUCT_REQUIREMENTS.md` §5 (v1 acceptance) met; owner's final approval |
| **Approval gate** | Final owner approval, then release tag `v1.0.0` and merge to `main` (with approval) |
