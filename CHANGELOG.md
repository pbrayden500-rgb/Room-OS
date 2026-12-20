# Changelog

All notable changes to ROOM OS are recorded here.
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [Semantic Versioning](https://semver.org/) once application code exists.

## [Unreleased]

### Finalized — Owner-approved software freeze (2026-12-20)

- Removed the two older bedroom photographs from the development branch, keeping exact, ignored local copies. Added filename exclusions so copied versions remain ignored too. Earlier commits and other branches are preserved; this is not a history purge.
- Reviewed the Pi setup and added beginner-ready copy, checksum, extraction, installation and kiosk commands. Private artwork is a separate local transfer. The code-only bundle excludes bedroom images and runtime data.
- Re-ran final software regressions and recorded the release boundary in `docs/phases/SOFTWARE-FREEZE.md`. No interface, feature, adapter or dependency changes.
- Owner authorized publication on `codex/pre-deployment-verification`, based on upstream `20d99d5`, preserving upstream ancestry and all unrelated files. No main merge, public deployment or physical installation is authorized by this cleanup.

### Fixed and verified — Pre-deployment review (2026-12-20; local branch only)

- Fixed the Pi environment example's empty allowed-network list, which rejected even the local kiosk. Added a regression test reproducing the problem and verifying the corrected private-network defaults.
- Added a real-backend browser verification suite for all nine lights, brightness/RGB, two-client/view synchronization, scene saving, actual process restart, timed routines without browsers, simulated outages and private Blender reference comparisons. Private artwork is optional and never captured in traces or screenshots.
- Prepared `deploy/PI_INSTALL.md`, a guarded first-install script and a desktop-user Chromium kiosk service. No Pi installation or hardware testing was performed.
- Added ignore rules for Blender sources and private reference copies. The audit found two pre-existing bedroom photos already tracked upstream; ignore rules do not erase them or their history. The privacy requirement remains failed pending owner review.
- Recorded results and limitations in `docs/phases/PRE-DEPLOYMENT-VERIFICATION.md`. Existing UI behavior, local preview data and Git histories are preserved. Nothing pushed, merged or deployed.

### Added — Local Mac preview (2026-12-19; local `codex/local-preview` snapshot)

- Added `Start ROOM OS.command` to run the built React app through FastAPI at `127.0.0.1:8780`, with the simulated inventory, loopback-only access, a separate persistent preview database and the existing private artwork route.
- Restored the integration source at upstream `20d99d5` through the authorized GitHub connector; recorded the verified snapshot and omitted historical image folders in `SOURCE_SNAPSHOT.json`. No upstream history, branches or settings were changed.
- Installed the owner's B13/Dashboard runtime package into the existing ignored folder. Private pixels are neither tracked nor included in the build.
- Added `LOCAL_PREVIEW.md` and a local validation record. Corrected the README statements that application code did not yet exist or always used placeholder art. Application behaviour is unchanged.

### Changed — Home's room is a picture only (owner request 2026-12-14; branch `phase-5/room-integration`, awaiting review)

- The room on Home now only **shows** the room: its labels (L01–L04 markers, the poster group, the poster tags) and the lights' state are drawn as before, but nothing in it can be tapped or focused. Every control is in the list on the right; a light's name there opens its sheet. The Room/Posters switch stays. The scene editor's preview keeps tapping to pick a light.
- Home no longer has a room/list toggle (the list is always beside the room).
- Settings → Appearance: removed "Light markers on the room", "Start with" (room or list) and "Press and hold a light to switch it", which only changed tapping Home's room. Saved values are kept, so old preferences still load.
- Fixed: without WebGL, the "lighting is not shown" note covered the Poster wall box.

### Added — Bedroom visualization integration (owner request 2026-12-13; branch `phase-5/room-integration`, approved by the owner 2026-12-13)

- **The B13 bedroom on Home.** The owner's Blender visualization is drawn by a TypeScript port of the Dashboard's WebGL compositor (`frontend/src/room/lit/`): RGBE atlas (ambient, L01–L09, alpha), combined in linear Rec.709 as ambient + Σ on · brightness · colour · pass, then the AgX "Medium High Contrast" lookup. No glow overlays, no Three.js. Two views: **Room** (`main_iso`, default) and **Posters** (`poster_wall`).
- **Nine permanent zones, L01–L09**, one simulated light each (L01–L04 brightness only; L05–L09 brightness and RGB). L10 and L11 are retired. Facing the posters: L09 left, L08 middle, L07 right.
- Room view: subtle status markers for L01–L04, hit-mask selection for L05/L06, a poster-wall group (L09, L08, L07) in the room view, tags in the poster view, invisible focusable targets for keyboard and screen readers; every tap opens the existing light sheet. Static unlit picture with a note when WebGL is missing; the light list when the package is not installed.
- **Settings → Room view:** package status ("Check again"), drawing mode, default view, ceiling guide, and the light each zone follows (one light may drive several zones), saved through `PUT /room`.
- **Private package handling:** `tools/room-package/install_room_package.py` (installs and checks only the runtime files, records checksums), `/room-private/…` served by the service from `ROOMOS_ROOM_ASSETS_DIR` and by the dev/preview server; a synthetic package and shader-twin references for tests and the hosted preview (`tools/room-package/make_synthetic_package.py`).
- **Picture check** `room-verify.html` (the app's renderer and gain maths) and Playwright tests: compositor vs references, Home's live canvas vs the all-off reference, idle redraw, no re-decode during slider drags, GPU memory bound, view switching, keyboard, scenes, unknown state, missing package, no WebGL, and phone↔panel sync through the real service.

### Changed — Bedroom visualization integration

- **Inventory:** nine devices replace the seven provisional ones; `legacyIds` rewrites saved groups, scenes and routines on load (`L-05→L01, L-06→L02, L-07→L03, L-04→L04, L-01→L05, L-03→L06, L-02→L07`). Default scenes remapped; new **Evening**, **Movie night**, **Poster showcase** and **Mixed colours** from the B13 presets (snapped to each light's steps). New group **Poster wall**.
- The service's default room is `config/room/bedroom.json`; a stored room without a lighting package adopts it once (the old layout stays in the history).
- **Home:** the room stays still and the light list scrolls on its own (a fade marks more rows); poster lights are listed left to right; a light picked in the room scrolls into view. Phones give the square room the full width.

### Fixed — Bedroom visualization integration

- Home could scroll by the height of the hidden light rows (their screen-reader text escaped the list's clipping).
- A remount (React's development double-mount) left the room compositor feeding a disposed renderer, so nothing was drawn.
- **Backend:** the service could hang while stopping. On Python 3.11 `asyncio.wait_for` can swallow a cancellation that arrives as a command finishes, so a command lane never stopped. Command sends, read-backs, the routine timer and the WebSocket idle timeout now use `asyncio.timeout()`.


### Changed — Local-network simplification (owner approval 2026-12-09; branch `phase-5/lan-simplification`, awaiting review)

- **No PIN, sign-in, sessions or setup in the backend either.** Phones and computers on the trusted home Wi-Fi use ROOM OS directly. In their place, the service checks every request and WebSocket upgrade: the **client address** must be on the local network (`ROOMOS_ALLOWED_NETWORKS`, private ranges by default; forwarded-for headers ignored), the **Host** name must be an address, `localhost` or the Pi's own name (DNS-rebinding defence), changes and WebSockets need the **same Origin** (`null` refused), and bodies must be **JSON**. Refusals answer `403 forbidden`; WebSockets are closed before they are accepted.
- **API contract 0.4.0** (`docs/API_CONTRACT.md` §9): `/auth/*`, `POST /setup`, `POST /system/update` (apply) and `POST /system/reset` removed; no `pin` fields; `unauthenticated` error, `Settings.pinOnPanel`, `SystemStatus.setupComplete` and `pinSet` removed. Database migration 2 drops the `auth` and `sessions` tables; older databases, saved simulator data and configuration files still load.
- The frontend explains a refused screen ("ROOM OS did not accept this screen") instead of retrying for 15 seconds.
- **Shorter light names**: Ceiling 1, Ceiling 2, Desk, Fish tank (were Central ceiling 1/2, Desk ceiling, Fish tank ceiling). Names stay editable.
- **Brightness sliders** show a subtle grip at the edge of the fill.
- **Light sheet:** link type, hub, profile status, IDs and capabilities moved into a collapsed **Technical details** section; the confidence and SIM tags stay visible. Light cards on the Lights screen no longer show the link type.
- **Effects** are offered only where the light declares them (no empty section; scenes never capture an effect the light lacks). The backend already rejected unsupported effects.
- **Pi preparation (drafts, nothing installed):** `deploy/room-os.env.example` listens on the home network (`ROOMOS_HOST=0.0.0.0`) with the allowed networks and host names documented; the systemd unit's `IPAddressAllow` is limited to loopback, link-local and private ranges; install outline and network rules in `deploy/README.md`.
- The `Cross-Origin-Opener-Policy` header is no longer sent: browsers ignore it on plain-HTTP home-network addresses and log an error on every load.

### Removed — Local-network simplification

- `argon2-cffi` (and `argon2-cffi-bindings`, `cffi`, `pycparser`) from the backend; `backend/src/roomos/services/auth.py`; the frontend's SHA-256 helper; `?setup=skip`.

### Changed — UI refinement (owner request 2026-12-09; branch `phase-5/ui-refinement`, approved 2026-12-09)

- **Home** shows only the bedroom view (now about 58 % of the panel), master power as one slim row, and the seven lights, each with a name button, a **horizontal brightness slider** and a power switch. No scrolling on the 1280 × 720 panel or the compact panel at standard text size.
- **Brightness sliders** for every dimmable light, on Home and in the light sheet: the percentage is shown; stepped IR/RF lights snap to their remote's levels and send once on release; Bluetooth lights send at most every 150 ms while dragging; nothing is sent when a release changes nothing; an unknown state shows an empty track. The brightness stepper is gone.
- **Top bar** on the panel, tablet and desktop: navigation, the Simulation indicator, **temperature and humidity**, and the clock. Icons only on the compact panel and with larger text.
- **Settings** has General, **Appearance** (was Customize) and **Diagnostics** tabs; old addresses redirect.
- Clutter removed: per-row status tags replaced by one footnote; notes appear only for sending, offline, unknown, failed or an effect.
- A portrait kiosk window no longer forces the landscape panel layout.

### Removed — UI refinement

- Home scene cards, next-routine card, activity widget and greeting (scenes stay on **Scenes**).
- **Owner PIN**, PIN-protected settings, **sign-in** and **first-run setup** screens; the **More** screen. The backend's PIN code is unchanged and unused (backend work paused).
- Deferred, with no UI for now: battery status, battery settings and simulator, restart, shut down, updates, backup and restore, reset, manual clock.

### Fixed — UI refinement

- `useNow` re-subscribed on every render, which could loop ("Maximum update depth exceeded").
- The simulator's demo start no longer stores a PIN.

### Added — Phase 5: Production backend (simulation only; branch `phase-5/backend`, awaiting approval)

- **Backend service** (`backend/`, version 0.5.0): Python 3.11, FastAPI, Uvicorn, Pydantic v2 and SQLite (WAL) with versioned migrations; JSON logs; `uv` lockfile; ruff, mypy `--strict` and pytest in CI (`.github/workflows/backend.yml`).
- **Devices:** inventory file (`config/inventory/simulated-bedroom.json`) with hubs, shared capability profiles, devices, sensors and first-run defaults, so the device count is configuration, not code. The room manifest maps any number of lighting zones to one controller (the placeholder maps 10 zones onto 7 lights), ready for the 11-zone Blender model. Editable names, locations and aliases. `simulated` adapter; `unavailable` stand-in for the Phase 7 hardware adapters (nothing is ever sent).
- **Commands:** per-transport lanes (`ir:<hub>`, `rf:<hub>`, `ble:<device>`), supersede and merge, toggle safety, read-back confirmation, per-transport timeouts, drift detection; requested, assumed, confirmed and unknown state.
- **Scenes, groups and routines** stored on the server. The routine engine runs with no screen connected, catches up runs missed while stopped, records missed runs, and holds time-based routines while the clock is untrusted.
- **All Lights On restores** each light's previous brightness and colour or white (owner decision).
- **Auth:** owner PIN as an Argon2id hash; `panel` and `personal` sessions in HttpOnly `SameSite=Strict` cookies; 5-minute owner unlock; server-side PIN lockouts and command rate limits; Origin checks and strict security headers.
- **REST and WebSocket API** (`/api/v1`): snapshot-first WebSocket with ordered `seq`, pings, close codes and automatic resync; OpenAPI document committed as `docs/api/openapi.json` and checked in CI.
- **Frontend integration:** `HttpApi` (REST + WebSocket client with reconnection and resync), generated OpenAPI types with a compile-time equality test against the Zod schemas, a **Sign in to ROOM OS** screen, `npm run dev:backend` and the Pi build `npm run build:pi` (served by the backend).
- **Tests:** backend unit, API, WebSocket, persistence, restart, offline (non-loopback sockets blocked), shared adapter contract and randomized state-machine tests; frontend end-to-end tests against the real backend (`npm run e2e:backend`); simulator/inventory parity test.
- **Measurement tool** `backend/tools/measure.py` and development-container results in `docs/performance/` (not Raspberry Pi measurements).
- **Pi deployment drafts** in `deploy/` (systemd unit and settings example), not installed.

### Changed — Phase 5

- Defaults are **°F and the 12-hour clock**, and the climate comfort ranges are **66–75 °F and 40–60 % humidity** (owner decisions).
- Contract **0.3.0**: error codes `unauthenticated` (401) and `rate_limited` (429, now used for PIN lockouts), clock source `host`, auth endpoints. `docs/API_CONTRACT.md` now documents the implemented API.
- Frontend CI also checks the generated API types and runs the real-backend end-to-end suite.

### Removed — Phase 4 scope refinement (2026-12-08, owner decision)

- **AI assistant** and **music synchronization**, permanently: their screens (`/assistant`, `/music`), the Home "Ask" button and Music widget, the More entries, the Settings Assistant section, the simulator's rule-based assistant and music engine, their styles, unit and end-to-end tests, and their gallery screenshots. No package dependency was specific to them, so none was removed.
- From the contract (version **0.2.0**): `RoomApi.assistant()`, the `AssistantRequest`, `AssistantAction` and `AssistantReply` schemas and their `docs/api/` files, `Settings.assistant`, `Capabilities.music`, the `assistant` and `music` command sources and the `assistant` log category. Data saved by an earlier prototype and older configuration files still load: the simulator drops those fields.
- From the requirements (ENT-01…03 and AI-01…07 retired), architecture (assistant gateway; AD-12 records the decision), roadmap (Phase 9 candidates), information architecture, screen inventory (AI-01, MU-01), component, interaction, security and accessibility specifications, `CLAUDE.md` and the README.

### Changed — Phase 4 scope refinement

- Home rebalanced: the greeting no longer carries a button; on the panel the scene tiles take the left column's spare height (no empty gap); tablet portrait fills the screen with a 2 × 2 scene grid; the compact panel's widget drops its icon so "Lights out · Today 23:30" fits. More lists only Customize, Settings, Diagnostics and the room editor (plus Climate on phones). The Customize widget choice has four options on one row.
- The kiosk keyboard's end-to-end test now submits the light rename form instead of an assistant message.

### Added — Phase 4: Interactive prototype (complete, awaiting approval; branch `phase-4/prototype`)

- M1: React + TypeScript + Vite app shell in `frontend/` with layout modes for the touchscreen (1024 × 576 and 853 × 480), iPhone portrait and landscape, tablet and desktop; navigation; SIMULATION badge; tokens v0.2; lint, type, unit and end-to-end checks; CI workflow. Development log: `docs/phases/PHASE-04-DEVLOG.md`.
- M2: data contract (strict Zod schemas, `RoomApi`, events; JSON Schema in `docs/api/`; `docs/API_CONTRACT.md`) and the in-browser device simulator: seven provisional simulated lights, assumed/confirmed/unknown state, per-transport queues, faults, drift, toggle remotes, restart and clock trust, routine scheduler, climate, simulated battery, PIN and config import/export. Room store and boot states.
- M3: room visualization. Generated placeholder room (two viewpoints, night/day, 70 surface masks; labelled placeholder, not the real room), CSS and static-canvas renderers behind one interface, normalized hotspots with marker modes, clustering, pinning and long-press, list fallback, day/night, edge fade, interim Home. `docs/ROOM_ARTWORK_INTEGRATION.md`.
- M4: device controls. One device sheet built from each light's capabilities (slider or stepper, colour disc and swatches, white temperature, effects), honest result wording, unknown and offline handling, fix shown state, rename by location; master power and groups with all-on/all-off/some-on/unknown/offline/pending states, immediate All On/Off with Undo; Devices screen with filters and a group editor.
- M5: balanced Home dashboard (greeting with assistant shortcut, four scenes, widget slot, master power, room view; no scrolling on the panel); Scenes library with run-at-once and Undo, favourites and capture; scene editor with capability-driven controls, a no-send room preview, "Try on lights" and unsaved-changes protection.
- M6 (part 1): Routines list and editor (time, sun, climate and manual triggers; conditions; actions; skip next, pause all 1 h, catch-up; held while the clock is not set; test run; history); Climate screen with current values, comfort ranges, a source card and a 24 h / 7 d / 30 d history (two single-axis SVG charts with a shared crosshair, keyboard reading and a table view).
- M6 (part 2): simulated rule-based Assistant (the six example requests, refusals outside the whitelist, Run for multi-light changes, routine drafts opened in the editor and never saved, results that say what was sent) and simulated Music sync (honest per-light support, Pulse/Colour cycle/Ambient/Strobe, sensitivity, level meter, Start/Stop restoring previous states, strobe ≤ 3 flashes per second and disabled with reduced motion, no flashing preview); Home music widget.
- M7: Customize screen (accent, motion, larger text, new high-contrast outlines, light markers, Home greeting, widget and chosen/ordered scenes, room-view preferences, room-wide units and clock, reset with confirmation). The room editor and artwork import remain on hold for the owner's Blender model.
- M8 (part 1): screen sleep and wake (idle timers, simulated backlight, ambient clock, wake-shield that never passes the waking touch on), simulated battery toasts and critical countdown, owner PIN pad, Settings (display and sleep, room and time with Set time, owner PIN, assistant, simulated updates, configuration backup and restore, simulated restart, shutdown and erase, about) and the More screen.
- M8 (part 2): first-run setup (simulation start, restore from file, demo shortcut, room name and owner PIN, units and sleep, simulated lights, placeholder room, summary), kiosk on-screen keyboard, Diagnostics (system, hubs, lights, recent activity, hardware tests) with labelled simulator controls.
- M9 (part 1): screens other than Home, Devices and Scenes load on first visit; axe-core accessibility and overflow sweep over every screen at all seven viewports (WCAG 2.5.3 and ARIA fixes); link-lost state (banner, last known state, requests refused with a clear message, full reload on reconnect) with a simulator control; error screen for a screen that fails to load and a page-not-found screen.
- M9 (part 2): link-lost banner placed in the layout; compact scene tiles fixed; Copy configuration in the private preview; preview-only `#demo` and `#panel` shortcuts; 35-image screenshot gallery (`design/previews/prototype/`); development-machine performance script (`npm run perf`); private owner-only Claude preview; phase record `docs/phases/PHASE-04-PROTOTYPE.md`. Phase 4 complete, awaiting approval.

### Changed — Phase 4

- Room view cover-fit range corrected from 1.05–2.0 to 1.05–1.875 (`RESPONSIVE_LAYOUTS.md`, `ROOM_VISUALIZATION_PLAN.md`).
- `INTERACTION_SPECIFICATION.md`: hotspot long-press (550 ms) approved; the "more than 4 lights" confirmation removed.
- `COMPONENT_SPECIFICATION.md`: MasterPower uses separate Off and On buttons with Undo, no confirmation. `OPEN_QUESTIONS.md`: Q-04, Q-09, Q-17, Q-26, Q-28 and Q-29 resolved by the Phase 4 directive; Q-30 added.
- `COMPONENT_SPECIFICATION.md`: ClimateChart is two stacked single-axis charts (no dual axis) with chart colour tokens; `DESIGN_SYSTEM.md`: chart tokens; `API_CONTRACT.md`: climate history up to 720 h; `OPEN_QUESTIONS.md`: Q-31 (comfort ranges) added. Confirmation dialogs can name their safe button ("Keep editing").
- Assistant contract: `AssistantRequest.run` and result status `proposed`; `INTERACTION_SPECIFICATION.md` §13–14 and `SCREEN_INVENTORY.md` (AI-01, MU-01 built simulated in Phase 4).
- `ROOM_ARTWORK_INTEGRATION.md` §5.1: suggested export from the owner's Blender model. Room-model work paused at the owner's request; the M7 room editor and artwork import wait for the Blender output.
- Tokens: `[data-contrast="high"]` overrides (`--c-line`, `--c-line-strong`, `--c-text-muted`, contrast verified by calculation) and an explicit `[data-accent="amber"]` scope; `DESIGN_SYSTEM.md` §2.4 and `ACCESSIBILITY_SPECIFICATION.md` §1.1 updated; `SCREEN_INVENTORY.md` CU-01 as built.
- M8: `POWER_MANAGEMENT_UI.md` §10 (as built), tokens `--c-black` and `--c-ambient-ink`, `SCREEN_INVENTORY.md` MO-01, ST-01 and PW-02/03/05 as built, `OPEN_QUESTIONS.md` Q-32 (settings unlock time). `SCREEN_INVENTORY.md` SU-01/02/04/05/06 and DG-01 as built.
- M9: `RoomApi.link` / `onLinkChange` and the client-side `offline` error (`API_CONTRACT.md` §5.1). `ACCESSIBILITY_SPECIFICATION.md` §9 and `PERFORMANCE_BUDGET.md` §11a (Phase 4 results, development machine only); `frontend/README.md` rewritten.

### Added — Phase 3B: Design (2026-12-07, branch `phase-3b/design`)

- `design/` directory: design tokens (`design/tokens/tokens.css`); HTML wireframe boards for the touchscreen, power and sleep states, iPhone, desktop and the room visualization; 36 rendered previews at real pixel sizes (`design/previews/`, with a gallery README); labelled placeholder room art (SVG); render and optimization scripts.
- Twelve specifications: `DESIGN_SYSTEM`, `INFORMATION_ARCHITECTURE`, `SCREEN_INVENTORY`, `COMPONENT_SPECIFICATION`, `INTERACTION_SPECIFICATION`, `RESPONSIVE_LAYOUTS`, `ROOM_VISUALIZATION_PLAN`, `ROOM_SURVEY_GUIDE`, `ACCESSIBILITY_SPECIFICATION`, `POWER_MANAGEMENT_UI`, `PROTOTYPE_REVIEW_PLAN` and `PHASE_4_IMPLEMENTATION_PLAN`.
- Phase record: `docs/phases/PHASE-03B-DESIGN.md`.

### Changed — Phase 3B

- Stack approved (AD-01…AD-06); AD-03 amended to remove React Three Fiber from the core.
- **Image-based hybrid room visualization** is now the primary room view (AD-10); the 3D room model is an optional future feature (`ROOM_MODEL_SPECIFICATION.md` marked superseded).
- Time- and sun-based routines are always held while the system clock is untrusted (AD-11, RTN-12).
- Budget: Christmas items counted conservatively; separate total-value and out-of-pocket ledgers; battery approved as a future feature with no purchase; no RF purchases authorized.
- Updated: `SYSTEM_ARCHITECTURE`, `PRODUCT_REQUIREMENTS`, `PERFORMANCE_BUDGET`, `TESTING_STRATEGY`, `SECURITY_PLAN` (artwork uploads, previews), `RASPBERRY_PI_DEPLOYMENT_PLAN`, `DESIGN_DIRECTION`, `BUDGET`, `OPEN_QUESTIONS` (Q-01…Q-03 resolved; Q-23…Q-29 added), `DEVELOPMENT_ROADMAP`, `PROJECT_STATUS`, `README` and `CLAUDE.md`.
- Danger colour contrast corrected from 5.9 : 1 to 5.8 : 1.

### Repository — Phase 3B

- `main` created from the approved 3A commit `37d8e3b`; `phase-3b/design` created from the same commit; `claude/room-os-init-2agltn` preserved. GitHub's default branch could not be changed from the development environment (HTTP 403) and remains the init branch until the owner switches it.

No application code, dependencies, builds, hardware integrations or deployments.

### Added — Phase 3A: Initialization (2026-12-07)

- Repository structure: `docs/`, `docs/references/`, `docs/phases/`, plus placeholder `backend/`, `frontend/`, `deploy/`, `config/` and `hardware/` directories, each with a README stating its future phase.
- `README.md` and `CLAUDE.md` (persistent instructions for coding sessions).
- Planning documents: `PRODUCT_REQUIREMENTS`, `HARDWARE_INVENTORY`, `SYSTEM_ARCHITECTURE`, `DEVICE_PROTOCOLS`, `DESIGN_DIRECTION`, `ROOM_MODEL_SPECIFICATION`, `DEVELOPMENT_ROADMAP`, `RASPBERRY_PI_DEPLOYMENT_PLAN`, `SECURITY_PLAN`, `TESTING_STRATEGY`, `PERFORMANCE_BUDGET`, `BUDGET`, `OPEN_QUESTIONS` and `PROJECT_STATUS`.
- Private reference images preserved unmodified in `docs/references/`.
- `.gitignore`, `.gitattributes`, `.editorconfig` and `.env.example` (placeholders only).
- Phase record: `docs/phases/PHASE-03A-INITIALIZATION.md`.

No application code, dependencies, builds or deployments.
