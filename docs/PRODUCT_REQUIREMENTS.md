# ROOM OS — Product Requirements

| | |
|---|---|
| Document version | 1.1 (Phase 3B) |
| Source | Owner's *Master Project Directive v1.0*, the *Phase 3B Authorization and Design Directive*, plus earlier Phase 1–2 discussions |
| Status | **Draft, pending owner approval.** 3B change: the room model requirements (MDL) now describe the image-based hybrid visualization; 3D is optional future |
| Last updated | 2026-12-07 |

Labels follow `CLAUDE.md` §4. **Priority**: `P0` is needed for first daily use, `P1` is needed for a complete v1, and `P2` is a later or advanced feature. **Phase** is the roadmap phase where the requirement is first delivered (see `DEVELOPMENT_ROADMAP.md`).

---

## 1. Product vision

ROOM OS is a dedicated, premium control centre for one bedroom. It should feel like a consumer product, not a Raspberry Pi project: calm, cinematic, immediate and reliable. It unifies lights that were never designed to work together (infrared, Bluetooth and proprietary 2.4 GHz RF) behind one interface. That interface is a wall-powered 7-inch touchscreen, a phone or a computer, and all of them share the same state.

### 1.1 Product principles

1. **Reliability before spectacle.** Lights must respond even if the room artwork, the internet or the AI service fails.
2. **Honest state.** The UI never claims to know a light's state when it can't. One-way devices show *assumed* state.
3. **Capability-driven UI.** Controls appear only for features the device actually supports.
4. **Local-first and private.** No cloud dependency for core control, and no personal data leaves the device without approval.
5. **Touch-first.** The 7-inch landscape screen is the primary design target.
6. **One server, many screens.** The kiosk, phone and desktop are views of the same system.

### 1.2 Users

| User | Description | Access |
|---|---|---|
| Owner | Lives in the room; administers the system | Full, including settings, devices, users and updates |
| Household member / guest | Uses the room or touchscreen occasionally | Lights and scenes; no settings without a PIN (configurable) |
| Kiosk device | The physical touchscreen itself | Control by default; admin actions need a PIN |
| Maintainer | The owner acting as developer via SSH | Full system access outside the app |

## 2. Functional requirements

### 2.1 Lighting control (LGT)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| LGT-01 | Individual power control for each light | P0 | 4 (sim) / 7 (real) |
| LGT-02 | Master "room" on/off for all lights | P0 | 4 / 7 |
| LGT-03 | Brightness adjustment where supported, as absolute or step-based depending on capability | P0 | 4 / 7 |
| LGT-04 | RGB colour selection where supported. IR lights may only offer their remote's **preset colours** | P0 | 4 / 7 |
| LGT-05 | White colour temperature where supported, as continuous or step-based | P1 | 4 / 7 |
| LGT-06 | RGBIC segment control where the Govee H617A and its integration support it `[UNVERIFIED]` | P2 | 4 / 7 |
| LGT-07 | Device groups (for example "Ceiling", "Accent") with group commands | P1 | 5 |
| LGT-08 | Favourite devices and favourite colours | P1 | 5 |
| LGT-09 | Lighting presets (saved colour and brightness combinations per device) | P1 | 5 |
| LGT-10 | Per-device capability declaration that drives which controls are shown | P0 | 4 |
| LGT-11 | Every light shows its state confidence (confirmed, assumed or unknown) and its connectivity | P0 | 4 |
| LGT-12 | Manual state correction for one-way devices ("this light is actually off") | P0 | 5 |
| LGT-13 | Animated effects where the device supports them natively | P2 | 7 |

### 2.2 Scenes (SCN)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| SCN-01 | Built-in scenes: Gaming, Movie, Study, Relax, Sleep, Morning | P0 | 4 |
| SCN-02 | Create, edit, rename, duplicate and delete custom scenes | P0 | 4 (UI) / 5 (persisted) |
| SCN-03 | A scene stores target settings per device, limited to what each device supports | P0 | 5 |
| SCN-04 | Scene activation reports results per device (sent, confirmed or failed) | P0 | 5 |
| SCN-05 | Scene transitions respect IR/RF rate limits and send commands in a defined order | P0 | 5 |
| SCN-06 | Scenes can be favourited and reordered | P1 | 5 |
| SCN-07 | Built-in scenes can be edited and reset to their defaults | P1 | 5 |

### 2.3 Routines and automations (RTN)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| RTN-01 | Time-based schedules (one-off and recurring by weekday) | P0 | 5 |
| RTN-02 | Sunrise and sunset triggers, with offsets, calculated **locally** (no internet) | P1 | 5 |
| RTN-03 | Night routine and morning routine templates | P1 | 5 |
| RTN-04 | Temperature- and humidity-based triggers, with hysteresis | P1 | 7 |
| RTN-05 | Motion and presence triggers (future sensors) | P2 | 9 |
| RTN-06 | Conditions (time window, device state, sensor range, day of week) | P1 | 5 |
| RTN-07 | Manual override: a user action can pause a routine's effect for a configurable period | P1 | 5 |
| RTN-08 | Automation history: what ran, when, why and with what result | P1 | 5 |
| RTN-09 | Enable or disable routines without deleting them | P0 | 5 |
| RTN-10 | Routines keep running while the screen sleeps, with no browser open, and through network outages | P0 | 5 |
| RTN-11 | Missed-run policy after a power cut (skip or catch up, set per routine) | P1 | 5 |
| RTN-12 | **Invalid system time is handled safely:** time- and sun-based routines never run while the clock is untrusted (no NTP and no valid RTC); the UI shows the clock as invalid; sensor and manual triggers still work; no double runs after a clock jump; catch-up limited to 10 min (added in 3B) | P0 | 4 (sim) / 5 |

### 2.4 Environmental monitoring (ENV)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| ENV-01 | Room temperature and humidity from the BroadLink HTS2 `[NEEDS-TEST]` | P1 | 7 |
| ENV-02 | Short history graph (24 h / 7 d), downsampled to limit SD card writes | P1 | 5 |
| ENV-03 | Raspberry Pi SoC temperature and throttling status | P0 | 6 |
| ENV-04 | Device connectivity status for every adapter and device | P0 | 5 |
| ENV-05 | Motion and presence (future hardware) | P2 | 9 |

### 2.5 Information and utilities (INF)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| INF-01 | Clock and date | P0 | 4 |
| INF-02 | Weather. It is optional, needs internet and degrades gracefully | P1 | 5 |
| INF-03 | Configurable dashboard widgets (show, hide and reorder) | P1 | 5 |
| INF-04 | System status: CPU, RAM, temperature, uptime, storage and version | P0 | 6 |
| INF-05 | Network status: LAN, internet and remote-access state | P1 | 6 |
| INF-06 | Battery status (future): percentage, charging, runtime estimate | P2 | 9 |

### 2.6 Entertainment (ENT)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| ENT-01 | Music sync for supported lights. Start with the device's own music mode where available `[UNVERIFIED]` | P2 | 9 |
| ENT-02 | Audio-reactive effects driven by ROOM OS, limited by BLE/IR/RF throughput | P2 | 9 |
| ENT-03 | Adjustable sync sensitivity | P2 | 9 |
| ENT-04 | Future entertainment device integration (TV, speakers) through the adapter model | P2 | 9+ |

IR and RF lights cannot follow audio in real time. Their command rates are too low and they give no feedback. Music sync is therefore expected only on lights where it is technically viable.

### 2.7 AI assistant (AI)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| AI-01 | Optional natural-language room control, disabled by default | P2 | 9 |
| AI-02 | Can activate approved scenes, explain device status, help draft routines, suggest lighting and assist troubleshooting | P2 | 9 |
| AI-03 | Acts **only** through validated, whitelisted application actions, with no shell, file or network tools | P0 (when built) | 9 |
| AI-04 | Asks for confirmation before multi-device, destructive or routine-changing actions | P0 (when built) | 9 |
| AI-05 | Modular provider interface: cloud provider or local model, swappable | P2 | 9 |
| AI-06 | Core controls never depend on the assistant or its subscription | P0 | all |
| AI-07 | Records every assistant action in history with "assistant" as the origin | P1 | 9 |

### 2.8 Interactive room visualization (MDL)

Changed in Phase 3B: the primary room view is an **image-based hybrid visualization** (owner directive §3). Details are in `ROOM_VISUALIZATION_PLAN.md`. The earlier 3D plan (`ROOM_MODEL_SPECIFICATION.md`) is an optional future feature (MDL-12).

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| MDL-01 | High-quality architectural illustration of the real bedroom as the Home hero, using **unlit or neutrally lit** background artwork (lights are never baked in) | P1 | 4 (placeholder art) / owner art when ready |
| MDL-02 | Background artwork, hotspots and lighting masks/overlays are **independently replaceable** | P0 | 4 |
| MDL-03 | Light hotspots at **normalized coordinates**; tapping one opens that light's controls; nearby hotspots cluster instead of overlapping | P0 | 4 |
| MDL-04 | Separate per-light overlays respond to power, brightness, RGB colour and warm/cool white, blended additively | P1 | 4 |
| MDL-05 | Visually distinguishes confirmed, assumed, unknown, offline and simulated state | P0 | 4 |
| MDL-06 | Smooth lighting transitions; reduced-motion variant | P1 | 4 |
| MDL-07 | Day and night appearance (background variants) | P2 | 4 / 5 |
| MDL-08 | **Accessible alternative**: list view with the same controls, always available | P0 | 4 |
| MDL-09 | Responsive scaling: cover/contain fit, focal point and a safe area, on panel, phone and desktop | P0 | 4 |
| MDL-10 | **Editable placement mode** (room editor): move hotspots, edit overlays, replace artwork, rename and configure lights; owner PIN | P1 | 4 |
| MDL-11 | Artwork uploads are validated and re-encoded with metadata stripped | P0 (when uploads exist) | 5 |
| MDL-12 | Optional 3D view in future, never replacing the image view or list | P2 | 9+ |
| MDL-13 | Geometry, furniture and light coordinates stay placeholders until the owner's measurements are confirmed | P0 | 3B onward |

### 2.9 Customization (CUS)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| CUS-01 | Accent colour (within the design system's validated set) | P1 | 5 |
| CUS-02 | Dark theme (default) and light theme | P2 | 5 |
| CUS-03 | Dashboard widgets and widget positions | P1 | 5 |
| CUS-04 | Device names, icons and locations | P0 | 5 |
| CUS-05 | Scene names and icons | P0 | 5 |
| CUS-06 | Background appearance | P2 | 5 |
| CUS-07 | Animation preferences, including reduced motion | P1 | 5 |
| CUS-08 | Screen brightness and sleep timers | P0 | 6 |
| CUS-09 | Room artwork, hotspot and overlay placement (room editor, MDL-10) | P1 | 4 |

### 2.10 Display, sleep and touch-to-wake (DSP)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| DSP-01 | Display or backlight turns off after inactivity | P0 | 6 |
| DSP-02 | Default sleep timers: **2 min on wall power** and **30 s on battery**, both configurable | P0 | 6 (wall) / 9 (battery) |
| DSP-03 | Touch wakes the display | P0 | 6 |
| DSP-04 | **The touch that wakes the screen must not trigger a control** (wake-shield) | P0 | 4 (UI) / 6 (verified) |
| DSP-05 | Adjustable brightness | P0 | 6 |
| DSP-06 | Night-time automatic dimming (schedule- or sunset-based) | P1 | 6 |
| DSP-07 | Manual "sleep screen now" control | P0 | 6 |
| DSP-08 | Display sleep never interrupts lighting control, routines, network services, phone access or Bluetooth | P0 | 6 |
| DSP-09 | Battery-saving display profile | P2 | 9 |

### 2.11 Power and portability (PWR) — future

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| PWR-01 | Architecture keeps the option of about 18 Wh of certified rechargeable battery capacity | P1 (design) | 3 |
| PWR-02 | Seamless wall-to-battery transition without rebooting `[NEEDS-TEST]` | P2 | 9 |
| PWR-03 | Safe charging while operating | P2 | 9 |
| PWR-04 | Battery percentage, charging status and estimated runtime | P2 | 9 |
| PWR-05 | Low-battery warnings and battery-saving mode | P2 | 9 |
| PWR-06 | Automatic safe shutdown before depletion | P2 | 9 |
| PWR-07 | Software power-source abstraction from day one (`wall` provider and `simulated` battery provider) | P1 | 5 |

### 2.12 Multi-device access and synchronization (SYN)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| SYN-01 | Works on the 7-inch kiosk, iPhone, other phones, tablets, laptops and desktops | P0 | 4 |
| SYN-02 | All clients talk to one ROOM OS server | P0 | 5 |
| SYN-03 | State changes propagate live to all connected clients (WebSocket) | P0 | 5 |
| SYN-04 | Clients reconnect automatically and resynchronize after a disconnect | P0 | 5 |
| SYN-05 | Clear connection indicator and offline state on every client | P0 | 4 |
| SYN-06 | Installable on the iPhone home screen (PWA). Needs HTTPS, see `SECURITY_PLAN.md` | P1 | 6 |

### 2.13 Device architecture (DEV)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| DEV-01 | Modular adapters: simulated, BroadLink IR, Govee BLE, proprietary RF, sensors, motion, smart plugs, entertainment, future | P0 | 5 |
| DEV-02 | Discovery, configuration, connection status, validation, queues, rate limits, timeouts, retries and error handling | P0 | 5 |
| DEV-03 | Replacing a simulated adapter with a real one needs **no dashboard changes** | P0 | 5 |
| DEV-04 | Simulated devices are explicitly labelled everywhere | P0 | 4 |

### 2.14 Simulation (SIM)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| SIM-01 | Realistic simulators for all seven lights, matching their *expected* real capabilities | P0 | 4 / 5 |
| SIM-02 | Simulates power, brightness, RGB, colour temperature, connectivity, latency, failed commands, offline devices, unknown state, unsupported capabilities and sensor data | P0 | 5 |
| SIM-03 | Fault-injection controls for developers | P1 | 5 |
| SIM-04 | Prototype reviewable from an iPhone before hardware arrives | P0 | 4 |

## 3. Non-functional requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Independence | Runs entirely on the Pi. Core control has no runtime dependency on GitHub, Claude, the owner's computer or the internet |
| NFR-02 | Offline | Lights, scenes and routines work with no internet connection |
| NFR-03 | Startup | Boots straight into ROOM OS with no desktop visible. Target time from power-on to interactive is in `PERFORMANCE_BUDGET.md` |
| NFR-04 | Recovery | Survives unexpected power loss: database integrity kept, services restart automatically |
| NFR-05 | Responsiveness | UI acknowledges a touch in ≤ 100 ms (target) |
| NFR-06 | Resource use | Fits comfortably in 4 GB RAM alongside Chromium. See `PERFORMANCE_BUDGET.md` |
| NFR-07 | Security | Authenticated access; private-VPN-only remote access; no secrets in the repository. See `SECURITY_PLAN.md` |
| NFR-08 | Privacy | Bedroom images and personal data never leave the device or the private repository without approval |
| NFR-09 | Maintainability | Typed code, tests, documented architecture and phase records |
| NFR-10 | Updatability | Versioned updates with backup and rollback |
| NFR-11 | Accessibility | WCAG 2.2 AA contrast for text, large touch targets and reduced-motion support |
| NFR-12 | Platform | ARM64 Raspberry Pi OS. No x86-only dependencies |
| NFR-13 | Observability | Structured logs, health endpoint and diagnostics screen |

## 4. Out of scope for v1

- Modifying household electrical wiring or opening mains-powered fixtures.
- Homemade battery packs.
- Public-internet exposure of the Pi.
- Multi-room or whole-house control. The architecture won't prevent it, but it isn't a v1 goal.
- Cloud accounts or a ROOM OS cloud service.
- Voice control (microphone and speaker are future hardware candidates; not yet approved).

## 5. Acceptance at product level (v1)

ROOM OS v1 is accepted when:

1. All seven lights are controllable from the kiosk and from a phone, *or* each one that is not has a documented technical reason and fallback.
2. Scenes and routines run reliably for **7 consecutive days** of daily use with no manual service restarts.
3. Screen sleep and touch-to-wake work without accidental commands.
4. A power cut followed by restore returns to a working ROOM OS automatically.
5. The security review checklist in `SECURITY_PLAN.md` passes.
6. The owner gives final approval (Phase 10).
