# ROOM OS — System Architecture

| | |
|---|---|
| Document version | 1.3 (Phase 5: backend implemented in simulation; see §15) |
| Status | **Stack APPROVED** by the owner in the Phase 3B directive (§2): Python/FastAPI, React/TypeScript/Vite, SQLite, WebSockets, direct modular adapters, Chromium kiosk, ARM64 Raspberry Pi OS, Home Assistant optional, Tailscale later. Room visualization changed to the **image-based hybrid** approach (AD-10). Details not covered by that approval remain PROPOSED. **Phase 5 implemented the backend for simulated devices**; §15 records what was built and where it differs from the plan below. Hardware adapters (Phase 7) and Pi deployment (Phase 6) are not implemented |
| Last updated | 2026-12-08 |

---

## 1. Architectural goals (in priority order)

1. **Reliability:** lights respond every time. A failure in one part (room artwork, weather, one adapter) never takes down room control.
2. **Simplicity:** the fewest processes, frameworks and moving parts that meet the requirements.
3. **Hardware fit:** ARM64 Pi 5 with 4 GB shared with Chromium; low idle CPU; low SD card write rates.
4. **Honest device modelling:** capabilities, one-way devices, and assumed versus confirmed state.
5. **Extensibility:** new device types are added as adapters without touching the UI.
6. **Security:** authenticated, least-privilege, no command execution surface.
7. **Maintainability:** typed, tested and documented code that a future session can pick up from `CLAUDE.md`.

## 2. Options evaluated

### Option A: Home Assistant as the core, with a custom ROOM OS UI on top

Home Assistant (HA) runs on the Pi (Container or Core) and owns devices, automations and auth. ROOM OS is a custom frontend that talks to the HA WebSocket API.

| Pros | Cons |
|---|---|
| Mature integrations: BroadLink, ESPHome, BLE proxies, a community BLE-advertising lamp integration | Heavy: HA plus its dependencies uses hundreds of MB of RAM and many processes, competing with Chromium on 4 GB `[ASSUMPTION; measure]` |
| Automations, history, auth and a mobile app included | ROOM OS concepts (assumed or confirmed state, IR preset colours, per-transport rate limits) don't map cleanly onto HA's entity model |
| Large community | Two sources of truth for scenes and routines, or ROOM OS becomes "just a skin" |
| | Frequent HA releases and breaking changes create maintenance load |
| | HA OS would take over the whole Pi and doesn't suit a custom kiosk; HA Core on Pi OS is a less common install path |
| | The Govee H617A is **not** supported by an official HA integration `[REPORTED]`; the RF lights need custom work either way |

### Option B: Single ROOM OS service with direct device adapters (**recommended**)

One Python service owns everything. It uses the **same open-source libraries HA uses internally** (`python-broadlink`, `bleak`, `aioesphomeapi` and others) directly.

| Pros | Cons |
|---|---|
| One process, a small footprint and a clear data model built for this product | Automations, scheduling, auth and history must be written (scoped, but real work) |
| Full control of command queues, rate limits, state confidence and simulation | Fewer integrations available out of the box |
| Simulators and real adapters share one interface, so the UI never changes | Must track upstream library changes ourselves |
| Easy to test, deploy, back up and roll back | |
| A Home Assistant **bridge adapter** can still be added later for any device that only HA supports | |

### Option C: Node.js/TypeScript backend

| Pros | Cons |
|---|---|
| One language end to end | Weaker device libraries: BLE support in Node (noble forks) is less actively maintained than Python's `bleak`; BroadLink Node libraries are less widely used than `python-broadlink` `[ASSUMPTION]` |
| | Linux-specific integrations (evdev, D-Bus/BlueZ, sysfs, local sun calculations) have more mature Python options |

### Option D: Microservices (separate services per adapter, an MQTT broker, and so on)

Rejected for v1. It adds processes, configuration and failure modes without a matching benefit for a single-room, single-device product. The adapter interface leaves room to move one adapter out of process later; the RF bridge on an ESP32 is already effectively out of process.

### Decision matrix (1 = poor, 5 = excellent; judgement-based, not measured)

| Criterion (weight) | A: HA core | B: Direct adapters | C: Node backend | D: Microservices |
|---|---|---|---|---|
| Performance / RAM (3) | 2 | 5 | 4 | 3 |
| Reliability (3) | 4 | 4 | 4 | 3 |
| Simplicity (3) | 2 | 4 | 4 | 1 |
| Maintainability (2) | 3 | 4 | 4 | 2 |
| Hardware compatibility (3) | 4 | 4 | 3 | 4 |
| Security (2) | 4 | 4 | 4 | 3 |
| Extensibility (2) | 5 | 4 | 4 | 5 |
| Fit with ROOM OS state model (3) | 2 | 5 | 5 | 4 |
| **Weighted total (max 105)** | **66** | **90** | **84** | **65** |

**Recommendation: Option B**, with an optional HA bridge adapter kept as a future escape hatch.

## 3. Recommended architecture overview

```mermaid
flowchart LR
  subgraph Clients
    K["Kiosk: Chromium on 7-inch Touch Display 2"]
    P["iPhone / phones (browser or PWA)"]
    D["Desktop / laptop browser"]
  end

  subgraph Pi["Raspberry Pi 5 — ROOM OS Core (one Python process)"]
    API["HTTP API + WebSocket hub (FastAPI)"]
    AUTH["Local-network access checks"]
    REG["Device registry and capability model"]
    STATE["State store (requested / assumed / confirmed)"]
    CMD["Command bus: per-transport queues, rate limits, retries, coalescing"]
    SCN["Scene engine"]
    RTN["Routine engine (time, sun, sensor, conditions)"]
    DSP["Display manager (idle, backlight, wake)"]
    PWR["Power manager (wall / battery providers)"]
    SYS["System monitor (temp, CPU, RAM, network)"]
    WX["Weather (optional, cached)"]
    DB[("SQLite (WAL)")]
    subgraph Adapters
      SIM["simulated"]
      IR["broadlink_ir"]
      GOV["govee_ble"]
      RF["rf_bridge"]
      SEN["broadlink_sensor"]
    end
  end

  K & P & D -->|HTTPS/HTTP + WS| API
  API --> AUTH
  API --> REG & STATE & SCN & RTN & DSP & SYS
  SCN & RTN --> CMD
  API --> CMD
  CMD --> SIM & IR & GOV & RF
  SEN --> STATE
  IR -->|Wi-Fi LAN| BL["BroadLink RM4 Mini"]
  SEN -->|Wi-Fi LAN| BL
  BL -->|IR| L12["L-01, L-02 IR lights"]
  GOV -->|BLE| L3["L-03 Govee H617A"]
  RF -->|USB serial or Wi-Fi| ESP["ESP32 RF bridge (provisional)"]
  ESP -->|2.4 GHz| L47["L-04 to L-07 ceiling lights"]
  DSP -->|sysfs / compositor| SCR["Touch Display 2 backlight"]
  STATE & SCN & RTN & AUTH --> DB
```

### 3.1 Process model on the Pi

| Process | Runs as | Started by | Purpose |
|---|---|---|---|
| `room-os.service` | system user `roomos` | systemd (boot) | The ROOM OS Core: API, engines, adapters and static file serving |
| Kiosk session: labwc and Chromium | desktop user `kiosk` | autologin, then labwc autostart | Displays `http://localhost:<port>` fullscreen |
| `room-os-backup.timer` | `roomos` | systemd | Nightly SQLite backup |
| Optional: `tailscaled` | root (vendor service) | systemd | Private remote access (Phase 9) |
| Optional: reverse proxy (e.g. Caddy) | `caddy` | systemd | Only if HTTPS on the LAN is chosen (see `SECURITY_PLAN.md` §6) |

There is one application process. The backend keeps working whether or not Chromium is running.

## 4. Technology selection

| Layer | Choice `[PROPOSED]` | Why | Alternatives considered |
|---|---|---|---|
| OS | Raspberry Pi OS 64-bit (Desktop, current Debian-based release) | Official Touch Display 2 support, Wayland (labwc), Chromium packaged and maintained for Pi | Pi OS Lite with the `cage` kiosk compositor (lighter, but rotation and touch mapping are less documented; evaluate in Phase 6) |
| Backend language | Python ≥ 3.11 | Best ARM64-ready device libraries: `python-broadlink`, `bleak`, `aioesphomeapi`, `evdev`, `astral` | Node.js (Option C) |
| Web framework | FastAPI + Uvicorn | Async; native WebSocket support; Pydantic validation; automatic OpenAPI schema for typed frontend clients | Litestar, aiohttp |
| Validation | Pydantic v2 | Strict, bounded input models | — |
| Database | SQLite in WAL mode | Zero-ops, robust, ideal for a single device | PostgreSQL (overkill) |
| DB access | *As built:* the standard-library `sqlite3` on **one dedicated worker thread**, with versioned migrations (`PRAGMA user_version`); `aiosqlite` was not needed | Minimal dependencies, explicit SQL, no blocking on the event loop | SQLAlchemy 2 + Alembic (heavier; reconsider if the schema grows) |
| Scheduling | Custom asyncio scheduler + `astral` (local sunrise and sunset). *As built:* the scheduler exists; sun times are still the simulated settings values, because the location (Q-12) is not set and `astral` is not yet added | Small, testable, offline | APScheduler |
| IR | `python-broadlink` | De facto library for local BroadLink control `[REPORTED]` | Home Assistant bridge |
| BLE | `bleak` (BlueZ over D-Bus) | Standard async BLE library for Linux | — |
| ESP32 bridge link | ESPHome native API through `aioesphomeapi`, **or** a custom USB-serial protocol | Decided in Phase 7 after the RF investigation | MQTT (would add a broker) |
| Frontend | React + TypeScript + Vite **(approved)** | Mature, typed, fast builds | Svelte (smaller bundle) |
| UI state | Zustand (or similar small store), fed by the WebSocket | Minimal and predictable | Redux Toolkit |
| API client | Types generated from OpenAPI (`openapi-typescript`) | One contract | Hand-written types |
| Room visualization | **Image-based hybrid compositor** (CSS layers with additive blending; optional WebGL2 or canvas pre-composite) — see `ROOM_VISUALIZATION_PLAN.md` (AD-10) | Highest visual quality per Pi resource; artwork owned by the owner | 3D with React Three Fiber (now an **optional future** feature, `ROOM_MODEL_SPECIFICATION.md`) |
| Accessible primitives | Headless components (e.g. Radix UI) styled with our tokens | Accessibility without a visual framework | MUI (generic look; avoided) |
| Styling | CSS custom properties (design tokens) + CSS Modules | No runtime CSS-in-JS cost on the Pi | Tailwind (acceptable alternative) |
| Fonts | Self-hosted (OFL-licensed) | Offline and private: no Google Fonts CDN | — |
| Kiosk browser | Chromium `--kiosk` on Wayland | Official, GPU-accelerated WebGL `[NEEDS-TEST]` | Electron or WPE (more to maintain) |
| Service management | systemd units with hardening, watchdog and restart | Native, reliable | Docker (extra layer; not needed) |
| Remote access | Tailscale | Private WireGuard mesh, no port forwarding, valid HTTPS certificates through MagicDNS | WireGuard by hand; Cloudflare Tunnel (public edge; not preferred) |
| Weather | Open-Meteo (no API key) | No secret to manage; optional | Others with keys |

### 4.1 Should Home Assistant be the device integration layer? Trade-off summary

| Question | Answer |
|---|---|
| Does HA make any of *our* seven lights work that we couldn't otherwise? | **Possibly the BLE-advertising lamps** (through a community integration), *if* L-06 and L-07 turn out to be that type. Its protocol work can be studied, and its licence must be checked before any code is reused. IR and Govee need the same libraries or custom work either way. |
| What does it cost? | RAM, CPU, update churn, a second automation system and a mismatched state model. |
| Decision | **Do not make HA a core dependency.** Keep an `ha_bridge` adapter slot in the design. Revisit if the RF investigation shows a device that is practical only through HA. |

## 5. Device model

### 5.1 Device record

```text
Device
  id                stable slug, e.g. "ceiling-desk"
  name              user-editable display name
  kind              light | sensor | plug | media | ...
  adapter           simulated | broadlink_ir | govee_ble | rf_bridge | ...
  adapter_config    adapter-specific (IR code set id, BLE address, RF channel...)
  simulated         bool, always shown in the UI when true
  capabilities      list of Capability (below)
  feedback          none | partial | full   (can the device report state?)
  location          { x, y, z } in room coordinates + optional mount (ceiling/wall/shelf)
  groups            ["ceiling", "accent", ...]
  icon              icon key
  enabled           bool
```

### 5.2 Capabilities (examples)

| Capability | Parameters | Example devices |
|---|---|---|
| `power` | `mode: discrete \| toggle` | All. IR may be toggle-only `[NEEDS-TEST]` |
| `brightness` | `mode: absolute(min,max) \| steps(n?)` | Govee: absolute. IR/RF: steps |
| `color_rgb` | `mode: continuous \| presets([...])` | Govee: continuous. IR: presets matching the remote |
| `color_temp` | `mode: continuous(kmin,kmax) \| steps(n?)` | RF ceiling lights (if supported) |
| `segments` | `count`, `addressable` | Govee H617A `[UNVERIFIED]` |
| `effects` | list of named native effects | IR remotes' FLASH/FADE; Govee scenes |
| `night_light` | — | Some RF ceiling lights |
| `sensor.temperature`, `sensor.humidity` | units, precision | HTS2 |

The UI renders **only** declared capabilities. Each capability states whether it is **verified on hardware** or **expected** (pre-hardware profile).

### 5.3 State model

Every controllable attribute (power, brightness, colour and so on) carries:

```text
AttributeState
  requested     last value ROOM OS asked for (or null)
  value         current best-known value (or null = unknown)
  confidence    unknown | assumed | confirmed
  source        command | device_report | user_correction | simulation | startup
  updated_at    timestamp
  pending       bool (command in flight)
```

| Device feedback | After a successful send | After a failed send | After restart |
|---|---|---|---|
| `none` (IR, RF) | `assumed` | unchanged, error shown | `unknown` (or last assumed, flagged as stale) |
| `partial` / `full` (Govee if supported, sensors) | `confirmed` when the device reports it | unchanged, error shown | re-queried |

**Drift:** someone may use a physical remote, which ROOM OS can't see. The UI shows the assumed state's age and offers a one-tap correction ("it's actually off"). Scenes prefer **discrete** codes such as ON and OFF over toggles, so applying them is idempotent.

### 5.4 Command pipeline

```text
UI / scene / routine / master power
   → validate (device exists, capability supported, values in range)
   → Command { id, device, action, params, origin, priority }
   → per-transport queue  (IR: shared by L-01/L-02 via one RM4; BLE: per device; RF: per bridge)
       · coalescing: latest-wins for continuous controls (e.g. brightness slider drags)
       · rate limiting: minimum spacing per transport (values TBD by Phase 7 measurement)
       · timeout + retry policy per adapter (IR: optional repeat burst; BLE: reconnect + retry)
   → adapter.execute()
   → result → state update → WebSocket broadcast → history log
```

Command status values are `queued`, `sending`, `sent`, `confirmed`, `failed`, `timed_out` and `superseded`.

> **As built (Phase 5):** a command is acknowledged as `pending` and its `pending.stage` moves through `queued`, `sending` and, for read-back lights, `verifying`. It ends with exactly one result: `confirmed`, `assumed`, `failed` (with a code such as `timeout` or `hub_offline`) or `superseded`. Lanes are `ir:<hub>`, `rf:<hub>` and `ble:<device>` (at most two Bluetooth lights at once), each holding at most 64 waiting commands. Details in §15.

Scene application is ordered. Group commands are expanded into per-device commands and kept within each transport's rate limit.

### 5.5 Adapter interface (sketch)

```python
class DeviceAdapter(Protocol):
    kind: str                          # "broadlink_ir", "simulated", ...
    async def start(self) -> None: ...
    async def stop(self) -> None: ...
    async def discover(self) -> list[DiscoveredDevice]: ...      # may be empty
    def capabilities(self, device: Device) -> list[Capability]: ...
    async def execute(self, device: Device, command: Command) -> CommandResult: ...
    async def refresh(self, device: Device) -> StateReport | None: ...   # None = no feedback
    def health(self) -> AdapterHealth: ...  # connected / degraded / offline + detail
```

A shared **adapter contract test suite** runs against every adapter, using the simulator in CI and real hardware when marked `hardware`.

### 5.6 Adapter catalogue

| Adapter | Phase | Transport | Notes |
|---|---|---|---|
| `simulated` | 4/5 | in-process | One profile per real device; configurable latency, faults, drift and sensor curves |
| `broadlink_ir` | 7 | Wi-Fi → IR | Code sets learned and stored per device; one shared queue per blaster |
| `broadlink_sensor` | 7 | Wi-Fi | Polls the HTS2 at a modest interval (e.g. 60 s, TBD) |
| `govee_ble` | 7 | BLE GATT | Connection management, keep-alive if required, reconnect with backoff |
| `rf_bridge` | 7 | ESP32 over USB/Wi-Fi | Protocol determined by the investigation; may be BLE-advertising or 2.4 GHz GFSK |
| `system` | 6 | local | SoC temperature, throttling, CPU, RAM, disk and network |
| `power_*` | 5/9 | local / I²C | `wall` (default), `simulated_battery`, future UPS board |
| `ha_bridge` | optional | HA WebSocket API | Only if a device proves HA-only |

## 6. API and synchronization

> **Phase 5 update:** implemented. The protocol as built (snapshot first, `{seq, event}` envelopes, pings, close codes) is in [`API_CONTRACT.md`](API_CONTRACT.md) §5.
>
> **Phase 4 update:** the preliminary contract (object schemas, method-to-endpoint mapping and the event list) is now in [`API_CONTRACT.md`](API_CONTRACT.md), with JSON Schema files in [`api/`](api/). Its event names replace the placeholder names below.

- **REST** (`/api/v1/...`): devices, commands, scenes, routines, settings, users, system and history. The OpenAPI schema is the contract.
- **WebSocket** (`/api/v1/ws`): on connect the server sends a **snapshot** with a sequence number, then incremental **events** (`device.state`, `command.status`, `scene.changed`, `routine.ran`, `display.state`, `system.health`, `adapter.health`). If a client detects a sequence gap, it requests a new snapshot.
- **Optimistic UI:** a control shows its new value immediately with a pending indicator, then reconciles with the server result.
- **Reconnect:** exponential backoff with jitter, an offline banner and disabled controls when the connection can't be trusted.
- WebSocket upgrades pass the same local-network checks as requests, including an allowed `Origin` (see `SECURITY_PLAN.md` §3). There are no sessions.

## 7. Persistence

SQLite in WAL mode at `/var/lib/room-os/room-os.db`. *As built (Phase 5):* tables `meta`, `devices`, `device_state`, `groups`, `scenes`, `routines`, `settings`, `room_versions`, `routine_runs`, `sched_keys`, `event_log` and `climate` (migration 2 dropped the old `auth` and `sessions` tables, 2026-12-09) (`backend/src/roomos/core/db.py`). There are no IR codes or users yet: one owner, and IR arrives in Phase 7. The original proposal:

| Table | Contents |
|---|---|
| `devices`, `device_groups` | Registry and configuration |
| `ir_codes` | Learned IR codes per device and button (not secret, but installation-specific) |
| `scenes`, `scene_targets` | Scene definitions |
| `routines`, `routine_runs` | Definitions and history |
| `device_state_snapshot` | Last known state, written **debounced** (not on every slider tick) |
| `sensor_samples` | Downsampled (e.g. 5-min averages) with retention limits |
| `command_log` | Recent commands (bounded ring or retention days) |
| `settings` | Key/value settings |
| `schema_migrations` | Migration version |

**SD-card write discipline:** debounced state snapshots, downsampled sensor data, retention policies, journald size caps and no high-frequency logging.

## 8. Display manager (screen sleep and touch-to-wake)

The goal is to turn the display off after inactivity, wake it on touch, keep the Pi and every service running, and make sure **the wake touch never triggers a control**.

Layered design `[PROPOSED]`, with each layer verified in Phase 6:

1. **Idle tracking:** the kiosk frontend reports user activity to the backend (throttled). The backend owns the timers: 2 min on wall power and 30 s on battery by default, both configurable.
2. **Sleep action:** the backend turns the panel off through the backlight's **sysfs** interface (`bl_power` or brightness 0), with group permissions granted by a udev rule. If sysfs control proves unavailable or insufficient, a small helper in the kiosk session switches the output off through the compositor (DPMS, e.g. `wlopm`), on instruction from the backend over a local socket.
3. **Wake-shield (UI layer):** while asleep, the frontend renders a full-screen transparent layer that **captures** the first `pointerdown`, stops it from propagating, calls `wake` and ignores input for a short grace period (e.g. 300–500 ms, tuned on hardware). This is what stops accidental commands.
4. **Hardware wake fallback:** if Chromium is unresponsive, a backend listener on the touch input device (`evdev`, `input` group) wakes the backlight directly.
5. **Night dimming:** a brightness schedule (time- or sunset-based).

**Critical unknown `[NEEDS-TEST]`:** whether the Touch Display 2 still reports touches while its backlight or panel is off. Community reports about touch-to-wake under labwc with `swayidle`/`wlopm` are **mixed**. If touch stops when the panel is powered down, fall back to backlight-to-zero (the panel stays powered, so the touch controller stays active).

## 9. Power manager (battery-ready)

```text
PowerProvider (interface)
  source()          wall | battery | unknown
  battery_percent() float | None
  charging()        bool | None
  runtime_estimate()   minutes | None
  events            on_source_change, on_low_battery, on_critical
```

| Provider | When |
|---|---|
| `wall` | Default: always reports wall power, no battery |
| `simulated_battery` | Development: exercises the UI, sleep timers and shutdown logic |
| `ups_<model>` | Future, after a specific certified board is approved and verified |

The policy engine maps events to actions: the battery sleep timer, a battery-saving profile (lower brightness, static pre-composited room image, reduced polling), warnings, and an **orderly shutdown** at a critical threshold.

## 10. Routine engine

- **Triggers:** time (cron-like weekday schedules), sun events (local `astral` calculation with offset), sensor thresholds (with hysteresis), device state changes, and future motion events.
- **Conditions:** time window, weekday, device state, sensor range and "not overridden".
- **Actions:** apply a scene, set a device, a group command, a display action, or a notification.
- **Manual override:** a manual change to a device or scene can suspend routine actions on that device for N minutes (configurable).
- **History:** every evaluation that fires is logged with trigger, conditions, actions and results.
- **Time integrity:** if the system time can't be trusted (no NTP since boot and no valid RTC), the UI shows a warning and time-based and sun-based routines are **always held** rather than run at a wrong time. This is not configurable. Sensor and manual triggers still run. Catch-up after the clock becomes valid is limited to 10 minutes, and a clock jump never causes double runs. See `POWER_MANAGEMENT_UI.md` §7.

## 11. (Removed) Assistant gateway

The AI assistant was removed from ROOM OS permanently by the owner on 2026-12-08 (AD-12). There is no assistant gateway, no language-model provider and no natural-language command path. The section number is kept so references to §12–14 stay valid. The security rule still stands for any future feature: nothing in ROOM OS may run shell commands, `eval` or arbitrary code; every change goes through the validated command pipeline (§5.4).

## 12. Frontend architecture

- **Single SPA** with three responsive layout modes:
  - **Panel** (kiosk 7-inch landscape): left rail navigation, the hybrid room image as hero, large controls.
  - **Phone:** bottom tab bar, the room image as a compact card with clustered hotspots, sheets for device controls.
  - **Desktop:** a top or side navigation, a multi-column dashboard closer to the reference image.
- Kiosk mode is detected by a query parameter or device token, not by user agent.
- **The room view is lazy-loaded** (code-split). The app is fully usable before and without it, and falls back to 2D on WebGL failure or low FPS.
- **Room visualization** (`ROOM_VISUALIZATION_PLAN.md`): background artwork + additive light overlays + hotspots in normalized coordinates. Nothing animates at rest; overlays change only on state changes, so idle GPU and CPU stay near zero. If layer compositing is slow on the Pi, the client pre-composites to one bitmap per state change.
- The list view is the always-available accessible alternative to the room image (replaces the earlier "2D fallback" for the 3D model).
- PWA manifest and service worker (where HTTPS allows) for an app-like iPhone experience.

## 13. Failure modes and behaviour

| Failure | Behaviour |
|---|---|
| Internet down | Everything core works; weather shows "unavailable" |
| Wi-Fi LAN down | Kiosk keeps working through localhost; IR (BroadLink) is unavailable and marked offline; BLE and RF bridge (if USB) keep working |
| BroadLink offline | IR lights shown offline; commands fail fast with a clear message; background reconnect |
| BLE connection lost | Reconnect with backoff; commands queued briefly, then failed |
| Room artwork fails to load | Placeholder art or list view; error logged; controls unaffected |
| Chromium crash | systemd/labwc restarts it; backend unaffected; evdev wake fallback |
| Backend crash | systemd restarts it (`Restart=always`; the watchdog is Phase 6 work); UI shows "reconnecting" and resyncs from a fresh snapshot; one-way lights show **unknown** until used (AD-16) |
| Power cut | WAL keeps the DB consistent; services start at boot; missed-routine policy applies |
| Time not synced | Warning shown; time and sun routines always held; sensor/manual triggers run |

## 14. Decision log

| ID | Decision | Status |
|---|---|---|
| AD-01 | Single Python service with direct adapters (Option B) | **APPROVED** (Phase 3B directive §2) |
| AD-02 | Home Assistant not a core dependency; `ha_bridge` slot reserved | **APPROVED** (HA optional) |
| AD-03 | React + TypeScript + Vite frontend. *Amended in 3B:* React Three Fiber is no longer part of the core; 3D is an optional future feature | **APPROVED** (as amended) |
| AD-04 | SQLite (WAL) + numbered migrations. *Amended in Phase 5:* standard-library `sqlite3` on one worker thread instead of `aiosqlite` | **APPROVED** (SQLite); access layer as built in Phase 5 |
| AD-05 | Chromium kiosk on the Raspberry Pi OS Wayland desktop (labwc), ARM64 | **APPROVED**, verify in Phase 6 |
| AD-06 | Tailscale for remote access; no port forwarding; Funnel disabled | **APPROVED for later** (Phase 9) |
| AD-07 | Layered display sleep with a UI wake-shield | PROPOSED, verify in Phase 6 |
| AD-08 | RF integration through an ESP32-based bridge (protocol TBD) | PROVISIONAL, depends on the RF investigation |
| AD-09 | Build the frontend on the Pi vs. CI-built artifacts | OPEN (see `OPEN_QUESTIONS.md`) |
| AD-10 | **Image-based hybrid room visualization** as the primary room view: unlit background artwork, independent additive light overlays, normalized hotspots, editable placement; list view as the accessible alternative; 3D optional later | **APPROVED direction** (Phase 3B directive §3); implementation details PROPOSED in `ROOM_VISUALIZATION_PLAN.md` |
| AD-11 | Time-based routines never run while the clock is untrusted (not configurable) | PROPOSED (Phase 3B directive §8) |
| AD-13 | ~~Owner authentication: one owner PIN, sessions, a 5-minute owner unlock~~ **Replaced (owner, 2026-12-09):** no PIN, accounts or sessions. Access is limited to the trusted local network by client-address, Host, Origin and content-type checks in `api/security.py`, plus per-client rate limits (`SECURITY_PLAN.md` §3) | Implemented; awaiting review |
| AD-14 | The backend's OpenAPI document is the contract. The frontend's client types are generated from it, a compile-time test proves them identical to the Zod schemas, and CI fails on drift | Implemented in Phase 5; awaiting approval |
| AD-15 | The service listens on `127.0.0.1` in development and on `0.0.0.0` on the Pi (`ROOMOS_HOST`), so phones and computers on the home Wi-Fi can connect (Q-33, owner, 2026-12-09). It refuses clients outside `ROOMOS_ALLOWED_NETWORKS`; the systemd unit and the Phase 6 firewall repeat the rule. No port forwarding; HTTPS is still Q-10 | Implemented (drafts for the Pi); awaiting review |
| AD-16 | After a restart, one-way lights are `unknown` rather than last-assumed (contract §3, approved with Phase 4); read-back lights are read again. Settles Q-14 unless the owner prefers otherwise | Implemented in Phase 5; awaiting approval |
| AD-17 | The in-app "Restart ROOM OS" restarts the core inside the process (every service rebuilt from the database, clients resync); systemd restarts the process only after a crash. Shutdown is logged only until Phase 6 | Implemented in Phase 5; awaiting approval |
| AD-12 | **AI assistant and music synchronization removed permanently** to keep ROOM OS simple and focused on reliable lighting control. No assistant gateway, no audio input, no music capability in the device model or API | **APPROVED** (owner, Phase 4 scope refinement, 2026-12-08) |

## 15. Phase 5 implementation (as built)

The backend lives in `backend/` (instructions: `backend/README.md`). It is one Python 3.11 process: FastAPI on Uvicorn, Pydantic v2, SQLite in WAL mode. **Every device is simulated** (`simulated: true` in the API, a badge in the UI, `"simulated": true` in the logs). No hardware command is ever sent.

### 15.1 Components

| Component | Module | What it does |
|---|---|---|
| Inventory | `domain/inventory.py` | Reads hubs, capability profiles, devices, sensors and first-run defaults from a JSON file (`config/inventory/`). The device count is not hard-coded; several devices may share a hub, and names, locations and aliases are editable and kept in the database |
| Adapters | `adapters/` | `simulated` (latency, faults, drift, read-back, climate) and `unavailable`, a stand-in for `broadlink_ir`, `govee_ble`, `rf_bridge` and `broadlink_sensor` until Phase 7: such devices appear offline and every command fails with `hub_offline`. Both pass the shared contract suite (`tests/test_adapter_contract.py`) |
| Registry | `services/registry.py` | Devices, believed state (confirmed, assumed or unknown), availability, and each light's last "on" settings so **All Lights On** restores them (Q-30) |
| Commands | `services/commands.py` | Capability checks and snapping, per-transport lanes, supersede and merge, toggle safety, read-back confirmation, timeouts per transport, drift detection |
| Library | `services/library.py` | Groups, scenes (ordered, partly-sent results reported), routines; removes references to devices that left the inventory |
| Routines | `services/routines.py` | Runs with no client connected. Time, sun, climate and manual triggers; conditions; runs missed while ROOM OS was down are caught up within each routine's window, older ones recorded as missed; **held while the clock is untrusted** (AD-11), resuming from the moment trust returns without catching up; handled occurrences are stored, so a restart or clock jump never repeats a run |
| Clock | `core/clock.py` | Trust from NTP (`/run/systemd/timesync/synchronized`), the Pi's RTC, a manual offset, or the host (development). Times before the build date are never trusted |
| Climate | `services/climate.py` | A live reading every 60 s; one stored point every 10 minutes, kept 31 days; history averaged into 10-minute, 1-hour or 3-hour buckets for the charts |
| Access | `api/security.py` | AD-13: local-network checks (client address, Host, Origin, JSON), rate limits, security headers |
| Events | `core/events.py`, `api/ws.py` | One global `seq`; bounded per-client queues (512); WebSocket protocol in `API_CONTRACT.md` §5 |
| Activity | `services/activity.py` | Activity log (300 in memory, 5000 in the database) and JSON log lines on stdout |
| Core | `core/room_core.py` | Builds and starts everything, in-process restart (AD-17), erase, graceful stop |

### 15.2 Offline-first behaviour

The service needs no internet and no client. Routines, read-back polling and climate readings run in the background whether or not any screen is connected. All state is in SQLite and survives restarts (`tests/test_persistence.py`). `tests/test_offline.py` runs the service with every non-loopback socket blocked. In development the service listens on loopback; on the Pi it listens on the home network and refuses everything else (AD-15).

### 15.3 Restart and reconnection

- **Process restart:** the core reloads devices, scenes, routines, settings and schedule keys from the database. One-way lights become `unknown` (AD-16); read-back lights are read again.
- **In-app restart:** while the core rebuilds, requests get `503 offline` with `Retry-After: 2` and sockets close with `4503`; screens reconnect and load a fresh snapshot.
- **Lost connection:** `HttpApi` reconnects with backoff (0.3 s to 10 s), at once when the browser comes back online or becomes visible, and loads a new snapshot on every reconnect. Events that arrive before the snapshot is applied are held and replayed only if newer than it.

### 15.4 Frontend integration

`frontend/src/api/HttpApi.ts` implements the same `RoomApi` as the simulator, so no screen changed. It validates every snapshot and event with the Zod schemas. The Pi build (`npm run build:pi`) is served by the backend (`ROOMOS_STATIC_DIR`), so the panel uses one address and same-origin cookies. A browser without a session shows **Sign in to ROOM OS**. The in-browser simulator remains for development, tests and the private preview.

### 15.5 Measured (development container, not a Pi)

See `PERFORMANCE_BUDGET.md` §11b. Every Pi figure is still a target.
