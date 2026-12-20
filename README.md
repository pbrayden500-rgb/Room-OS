# ROOM OS

**A premium, self-hosted smart-room control system for one real bedroom, running on a Raspberry Pi 5 with a 7-inch touchscreen.**

ROOM OS brings seven existing lights (infrared, Bluetooth and proprietary 2.4 GHz RF devices) and future room accessories together in one calm, cinematic interface. It runs on a wall-powered touchscreen control centre, and the same server is reachable from phones, tablets and computers on the home network.

> **Status: Phase 5 — working React/FastAPI prototype, all devices simulated.**

Pre-deployment review: [functional verification and privacy findings](docs/phases/PRE-DEPLOYMENT-VERIFICATION.md).
Owner-approved software freeze: [final checks and remaining limitations](docs/phases/SOFTWARE-FREEZE.md).
Installation instructions: [Raspberry Pi setup and fullscreen kiosk](deploy/PI_INSTALL.md), still untested on hardware.
> The B13 bedroom visualization, nine zones (L01–L09), scenes, routines and local service are implemented. Home's room is display-only; controls are in the light list. Private runtime artwork is installed separately and excluded from Git and builds. Two older photographs are removed from the development branch but remain in earlier history and unchanged branches. Physical deployment has not started. See [`docs/PROJECT_STATUS.md`](docs/PROJECT_STATUS.md).

For this Mac's private local preview, see [`LOCAL_PREVIEW.md`](LOCAL_PREVIEW.md). Source provenance is recorded in [`SOURCE_SNAPSHOT.json`](SOURCE_SNAPSHOT.json).

---

## Product roadmap (future items are outside the software freeze)

- **Lighting:** per-device and whole-room control, brightness, colour, white temperature and RGBIC segments, shown only where the device really supports them.
- **Scenes:** Gaming, Movie, Study, Relax, Sleep, Morning, plus scenes you create, edit, rename and delete.
- **Routines:** schedules, sunrise and night routines, conditions, manual overrides and history.
- **Environment:** room temperature and humidity, system temperature and device connectivity.
- **Interactive room view:** an illustrated, unlit image of the actual room with tappable light hotspots and separate lighting overlays that show each light's real colour and brightness. The artwork, hotspots and overlays are independently replaceable, and a list view is always available. A 3D view is an optional future idea.
- **Touchscreen product experience:** kiosk mode, screen sleep with touch-to-wake, and night dimming.
- **Works without the internet:** core room control never depends on cloud services.
- **Optional later:** motion sensing, secure remote access and battery portability. (An AI assistant and music sync were considered and removed permanently on 2026-12-08, to keep ROOM OS simple and focused on reliable lighting.)

## Hardware at a glance

| Role | Hardware | Status |
|---|---|---|
| Controller | Raspberry Pi 5 (4 GB) | Ordered, not yet received |
| Display | Raspberry Pi Touch Display 2, 7-inch, used in landscape | Requested |
| Enclosure | SmartiPi Touch Pro 3 (Large) | Requested |
| Cooling / power / storage | Pi 5 Active Cooler, 27 W USB-C PSU, 64 GB microSD | Requested |
| IR blaster + sensor | BroadLink RM4 Mini + HTS2 temperature/humidity cable | Requested |
| Lights | 2 × IR LED lights, 1 × Govee H617A strip, 4 × RF ceiling lights | Owned |

Full details, known limitations and verification status are in [`docs/HARDWARE_INVENTORY.md`](docs/HARDWARE_INVENTORY.md).

## Architecture (approved in Phase 3B)

A single Python service (FastAPI, asyncio, SQLite) owns devices, state, scenes and routines. It serves a React and TypeScript web app over HTTP and WebSocket. Chromium in kiosk mode shows that web app on the touchscreen, and phones and computers open the same app in a browser. Device integrations are swappable **adapters** (simulated, BroadLink IR, Govee BLE, RF bridge and others), so the UI never changes when a simulated light is replaced with real hardware.

Home Assistant is optional, not a core dependency; remote access will use Tailscale later. See [`docs/SYSTEM_ARCHITECTURE.md`](docs/SYSTEM_ARCHITECTURE.md).

## Design

The design system, tokens, wireframes and specifications are in [`design/`](design/README.md) and the `docs/` files listed below. Rendered previews of every wireframe (touchscreen, iPhone, desktop, sleep states and the room visualization) are in [`design/previews/`](design/previews/README.md).

## Repository layout

```
room-os/
├── README.md                  ← you are here
├── CLAUDE.md                  ← persistent instructions for AI coding sessions
├── CHANGELOG.md               ← change history
├── .env.example               ← example configuration (no real values)
├── docs/                      ← requirements, architecture, design specs, plans, status
│   ├── references/            ← PRIVATE reference images (never publish)
│   └── phases/                ← per-phase implementation records
├── design/                    ← tokens, wireframes (HTML), rendered previews, placeholder art
├── backend/                   ← FastAPI service, SQLite state, simulated adapters and tests
├── frontend/                  ← React/TypeScript app, room renderer and tests
├── deploy/                    ← Raspberry Pi preparation drafts; not installed
├── config/                    ← simulated inventory and room manifests
└── hardware/                  ← enclosure notes, IR/RF investigation records — placeholder only
```

## Documentation index

| Document | Purpose |
|---|---|
| [PRODUCT_REQUIREMENTS](docs/PRODUCT_REQUIREMENTS.md) | What ROOM OS must do, with requirement IDs |
| [HARDWARE_INVENTORY](docs/HARDWARE_INVENTORY.md) | Every hardware item, with known facts and unknowns |
| [SYSTEM_ARCHITECTURE](docs/SYSTEM_ARCHITECTURE.md) | Proposed software architecture and trade-offs |
| [DEVICE_PROTOCOLS](docs/DEVICE_PROTOCOLS.md) | IR, BLE and RF protocol research and investigation plan |
| [DESIGN_DIRECTION](docs/DESIGN_DIRECTION.md) | Original visual direction (3A); superseded in detail by DESIGN_SYSTEM |
| [DESIGN_SYSTEM](docs/DESIGN_SYSTEM.md) | Colours, type, spacing, touch sizes, motion and state language |
| [INFORMATION_ARCHITECTURE](docs/INFORMATION_ARCHITECTURE.md) | Navigation, site map, routes and access levels |
| [SCREEN_INVENTORY](docs/SCREEN_INVENTORY.md) | Every screen and state, with IDs and wireframe links |
| [COMPONENT_SPECIFICATION](docs/COMPONENT_SPECIFICATION.md) | UI components, props, states and behaviour |
| [INTERACTION_SPECIFICATION](docs/INTERACTION_SPECIFICATION.md) | Gestures, command lifecycle, confirmations, errors |
| [RESPONSIVE_LAYOUTS](docs/RESPONSIVE_LAYOUTS.md) | Touchscreen, iPhone and desktop layout rules |
| [ROOM_VISUALIZATION_PLAN](docs/ROOM_VISUALIZATION_PLAN.md) | Hybrid image-based room view: layers, masks, hotspots, manifest |
| [ROOM_SURVEY_GUIDE](docs/ROOM_SURVEY_GUIDE.md) | What to measure and photograph, and how to share it privately |
| [ACCESSIBILITY_SPECIFICATION](docs/ACCESSIBILITY_SPECIFICATION.md) | WCAG 2.2 AA targets and kiosk accessibility |
| [POWER_MANAGEMENT_UI](docs/POWER_MANAGEMENT_UI.md) | Screen sleep, wake-shield, battery states and clock validity |
| [PROTOTYPE_REVIEW_PLAN](docs/PROTOTYPE_REVIEW_PLAN.md) | How to review designs on the iPhone without public hosting |
| [PHASE_4_IMPLEMENTATION_PLAN](docs/PHASE_4_IMPLEMENTATION_PLAN.md) | Proposed plan for the interactive prototype (not started) |
| [ROOM_MODEL_SPECIFICATION](docs/ROOM_MODEL_SPECIFICATION.md) | Optional future 3D room model (no longer the primary view) |
| [DEVELOPMENT_ROADMAP](docs/DEVELOPMENT_ROADMAP.md) | Phases, deliverables, acceptance criteria, approval gates |
| [RASPBERRY_PI_DEPLOYMENT_PLAN](docs/RASPBERRY_PI_DEPLOYMENT_PLAN.md) | OS, services, kiosk, updates, rollback |
| [SECURITY_PLAN](docs/SECURITY_PLAN.md) | Threat model and security controls |
| [TESTING_STRATEGY](docs/TESTING_STRATEGY.md) | How everything will be tested |
| [PERFORMANCE_BUDGET](docs/PERFORMANCE_BUDGET.md) | Resource and responsiveness targets |
| [BUDGET](docs/BUDGET.md) | Hardware budget tracking ($300 cap) |
| [OPEN_QUESTIONS](docs/OPEN_QUESTIONS.md) | Unresolved decisions and unknowns |
| [PROJECT_STATUS](docs/PROJECT_STATUS.md) | Where the project is right now |

## Development workflow

- `main` is the stable branch. Work happens on dedicated branches and merges into `main` only with explicit owner approval.
- Each phase ends with a written report and a stop for approval.
- Never commit secrets, Wi-Fi credentials, API keys, location data or other personal information. See [`docs/SECURITY_PLAN.md`](docs/SECURITY_PLAN.md).

## Privacy

This repository is **private** and must stay private. `docs/references/` contains photographs of a private bedroom, which must not be uploaded to public services or third-party tools without explicit owner approval.

## License

No license is granted. This is a private personal project, and all rights are reserved.
