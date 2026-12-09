# ROOM OS — Testing Strategy

| | |
|---|---|
| Document version | 1.1 (Phase 3B: room visualization, hotspot mapping, wake-shield and invalid-clock tests) |
| Status | Proposed. No tests exist yet (no code exists yet) |
| Last updated | 2026-12-07 |

---

## 1. Principles

1. **Simulation first:** every feature is testable without hardware.
2. **One adapter contract:** the same contract tests run against simulators (always) and real hardware (when marked).
3. **Test the honest-state logic hard:** assumed, confirmed and unknown transitions are the core of trust.
4. **Results are reported, not claimed:** phase reports include actual test output, failures included.
5. **Hardware results are recorded:** each physical test produces a dated record in `docs/phases/` or `hardware/`.

## 2. Test layers

| Layer | Tooling `[PROPOSED]` | Scope | Runs where |
|---|---|---|---|
| Static analysis | `ruff`, `mypy`; `tsc --noEmit`, ESLint | All code | Dev + CI |
| Backend unit | `pytest`, `pytest-asyncio` | Capability validation, state machine, command bus (coalescing, rate limits, retries), scene and routine logic, auth | Dev + CI |
| Property-based | `hypothesis` | State-confidence transitions; command ordering; routine schedule calculations (incl. DST) | Dev + CI |
| Backend integration | `pytest` + `httpx` + WebSocket client | REST + WS end to end with the simulated adapter and a temporary SQLite DB | Dev + CI |
| Adapter contract | Shared pytest suite | Every adapter: start/stop, capabilities, execute, failure modes, health | CI (sim); Pi (hardware marker) |
| Frontend unit / component | Vitest + React Testing Library | Controls, capability-driven rendering, state chips, wake-shield | Dev + CI |
| End-to-end | **Playwright** (Chromium) | Primary user flows against the backend in sim mode | Dev + CI |
| Visual | Playwright screenshots | Panel (1024×576, 853×480), phone (390×844), desktop (1440×900) | Dev + CI (review artifacts) |
| Accessibility | `@axe-core/playwright` | WCAG violations per screen | CI |
| Performance (UI) | Playwright traces + an in-app frame-time harness | Room compositor frame time during lighting transitions; bundle size; decoded image memory; time to interactive | Dev; **authoritative on the Pi** |
| Load / soak | Custom asyncio client swarm | N WebSocket clients; 24 h simulated routine soak | Dev / Pi |
| Hardware | Manual + scripted procedures | IR, BLE and RF reliability; coverage; latency | Pi (Phase 7) |
| System | Scripted on the Pi | Boot time, sleep/wake, power loss, update/rollback, thermal | Pi (Phase 6/8) |
| Security | pytest security suite + `pip-audit` / `npm audit` + `gitleaks` | AuthN/AuthZ, CSRF/Origin, input fuzzing, no-exec guarantee, secret scanning | CI + Phase 10 review |

## 3. Simulation-based testing

The simulator is the main test harness before hardware arrives.

| Simulated condition | How |
|---|---|
| Latency | Per-device distribution (e.g. IR fast and constant, BLE variable with occasional reconnect delay) `[values are assumptions until measured]` |
| Failed commands | Configurable failure probability; deterministic with a seed |
| Offline devices | Toggle per device; scheduled outages |
| Unknown state | Startup with no snapshot; after a simulated power cycle of the light |
| **Drift** | "Someone used the physical remote": state changes without a report |
| Unsupported capabilities | Device profiles mirror *expected* real capabilities (e.g. IR preset colours only) |
| Sensors | Diurnal temperature and humidity curves with noise; dropouts; implausible-value injection (e.g. zero readings, as reported for the HTS2) |
| Power | `simulated_battery` provider: discharge, charge, wall-to-battery switch, critical level |
| Display | Simulated idle timeout and wake events |

Scenario files make test runs **repeatable** (fixed seed, scripted events).

## 4. Critical test cases (initial catalogue)

### State and commands

- A one-way device command succeeds, so the state becomes `assumed` and never `confirmed`.
- A feedback device reports, so the state becomes `confirmed`. If its report contradicts the requested state, the reported value wins and a discrepancy is flagged.
- Slider drag of 50 events within 1 s produces **one or a few** coalesced device commands, not 50.
- Two IR devices sharing one blaster: commands are serialized with minimum spacing.
- A command timeout produces state `unchanged`, an error surfaced and a retry per policy.
- Backend restart: one-way devices restore as `assumed (stale)` or `unknown` per policy, never `confirmed`.

### Scenes and routines

- Applying a scene with a mix of capabilities sends only supported attributes and reports results per device.
- Scene CRUD: create, rename, edit, duplicate, delete; built-in scene reset.
- Routine at 07:00 daily fires once per day, including across **DST transitions**.
- Sunrise trigger is computed offline for the configured location and date.
- A manual override suspends the routine's effect for N minutes.
- Missed-run policy after simulated downtime (skip versus catch up).
- Time-not-synced **always** holds time and sun routines (not configurable), still runs sensor/manual triggers and shows `--:--` plus a warning.
- A clock jump forward or backward never causes a double run; catch-up after the clock becomes valid is limited to 10 minutes.

### Room visualization and hotspot mapping (added in 3B)

- Cover and contain mapping: for random container sizes and focal points, artwork coordinates map to screen points and back within 0.5 px (property-based).
- Safe area: every point in x 15–85 %, y 10–90 % is visible for container aspect ratios 1.05–2.0 with 3:2 art.
- Hotspot hit testing at 1024 × 576, 853 × 480 and 390 × 844: tapping each hotspot centre opens the right device; hit areas never shrink below the mode's minimum.
- Clustering: hotspots closer than the minimum target merge; the cluster picker lists exactly the merged lights; clusters recompute on resize.
- Overlays reflect state: off → no overlay; assumed → reduced intensity and dashed ring; unknown/offline → no overlay with the right glyph; Kelvin and RGB map to the documented colours.
- Visual regression: lighting presets (off, warm, study, movie, gaming, day) at panel, phone and desktop sizes.
- Manifest validation: out-of-range coordinates, unknown keys and too many overlays are rejected.
- Room editor round trip: move, resize, save, reload and roll back; unsaved-changes guard.
- Artwork import: wrong aspect ratio warns; metadata (EXIF/GPS) is absent from the stored file (Phase 5).
- The page is usable with the room image failing to load (list view, placeholder).

### Display (wake-shield)

- In the dimmed, ambient and asleep states, the first `pointerdown` on a control **does not** trigger it (checked in command history, not only in the UI). The display wakes and the control works on the next tap after the finger lifts + grace period.
- Multi-touch during the shield period is swallowed entirely.
- Activity resets the idle timer; manual "sleep now" works.
- Wall versus battery timers (2 min / 30 s defaults) switch with the power source.

### Sync

- Two clients: a change on one appears on the other within the latency target.
- A client disconnect then reconnect triggers a snapshot resync; no stale state is shown as current.
- A sequence gap is detected and a snapshot requested.

### Security

- Unauthenticated access to every non-public endpoint is rejected (parametrized over the route table).
- Clients outside the allowed networks, unknown Host names, cross-site Origins (including `null`) and non-JSON bodies are refused, for REST and WebSocket (there are no roles or PIN since 2026-12-09).
- A cross-origin POST or WebSocket upgrade is rejected.
- Out-of-range values (brightness 101, Kelvin outside the device range, unknown device ID) are rejected with 422.
- Static guarantee: no `subprocess`/`os.system` calls outside the approved helper module (lint rule + test).

## 5. Hardware test procedures (Phase 6–8)

| Test | Procedure | Pass criterion (target) |
|---|---|---|
| IR reliability | 100 commands per device from the final blaster position | ≥ 95% observed response |
| IR overlap | Cross-remote and blaster tests (`DEVICE_PROTOCOLS.md` §2.3) | Documented result |
| Govee BLE reliability | 100 commands; disconnect/reconnect cycles | ≥ 95% success; reconnect < 10 s |
| BLE contention | Govee GATT + scanning (+ BLE-adv TX if applicable) running together | No significant degradation |
| HTS2 accuracy | Compare against a reference thermometer/hygrometer for 24 h | Offset documented; calibration offset setting |
| RF addressing | A command for light X sent 50 times | 0 responses from other lights |
| Touch-to-wake | 50 sleep/wake cycles, tapping on controls | 50/50 wakes, **0 accidental commands** |
| Power loss | 20 power pulls at random times | 20/20 clean recovery; DB `PRAGMA integrity_check` ok |
| Thermal | 60 min 3D interaction + backend load | Below the throttling threshold (see `PERFORMANCE_BUDGET.md`) |
| Soak | 72 h continuous operation with routines | No crashes; memory growth within budget |
| Update/rollback | Upgrade to test tag N+1; forced health failure | Automatic rollback succeeds |

Hardware criteria are **targets** and will be revised with justification if real-world measurements show they are unrealistic.

## 6. Continuous integration (from Phase 4/5)

- GitHub Actions on pushes to development branches and pull requests: lint, typecheck, unit, integration, end-to-end (sim), build, and dependency and secret scans.
- Standard runners are x86-64. **ARM64 compatibility is confirmed on the Pi itself**, and dependency choices favour pure-Python/JS or ARM64 wheels. Whether ARM64 CI runners are available for this private repository is to be checked. `[UNVERIFIED]`
- CI never needs secrets for tests (simulation only).

## 7. Reporting

Each phase report includes:

- The test commands run and a summary of results (pass, fail, skipped), with failures explained.
- Hardware test records: date, setup, raw results, conclusion.
- Explicitly **untested** areas and why.
