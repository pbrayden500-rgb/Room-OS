# ROOM OS

**A premium, self-hosted smart-room control system for one real bedroom, running on a Raspberry Pi 5 with a 7-inch touchscreen.**

ROOM OS brings seven existing lights (infrared, Bluetooth and proprietary 2.4 GHz RF devices) and future room accessories together in one calm, cinematic interface. It runs on a wall-powered touchscreen control centre, and the same server is reachable from phones, tablets and computers on the home network.

> **Status: Phase 3 (Architecture and Design), initialization stage.**
> There is no application code yet. This repository currently holds the project's requirements, research, architecture proposal and plans. Each phase starts only after explicit owner approval. See [`docs/PROJECT_STATUS.md`](docs/PROJECT_STATUS.md).

---

## What ROOM OS will do

- **Lighting:** per-device and whole-room control, brightness, colour, white temperature and RGBIC segments, shown only where the device really supports them.
- **Scenes:** Gaming, Movie, Study, Relax, Sleep, Morning, plus scenes you create, edit, rename and delete.
- **Routines:** schedules, sunrise and night routines, conditions, manual overrides and history.
- **Environment:** room temperature and humidity, system temperature and device connectivity.
- **Interactive bedroom model:** a 3D representation of the actual room. Tap a light to control it, and the model reflects the lighting state.
- **Touchscreen product experience:** kiosk mode, screen sleep with touch-to-wake, and night dimming.
- **Works without the internet:** core room control never depends on cloud services or an AI subscription.
- **Optional later:** AI assistant, music sync, motion sensing, secure remote access and battery portability.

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

## Proposed architecture (pending approval)

A single Python service (FastAPI, asyncio, SQLite) owns devices, state, scenes and routines. It serves a React and TypeScript web app over HTTP and WebSocket. Chromium in kiosk mode shows that web app on the touchscreen, and phones and computers open the same app in a browser. Device integrations are swappable **adapters** (simulated, BroadLink IR, Govee BLE, RF bridge and others), so the UI never changes when a simulated light is replaced with real hardware.

See [`docs/SYSTEM_ARCHITECTURE.md`](docs/SYSTEM_ARCHITECTURE.md).

## Repository layout

```
room-os/
├── README.md                  ← you are here
├── CLAUDE.md                  ← persistent instructions for AI coding sessions
├── CHANGELOG.md               ← change history
├── .env.example               ← example configuration (no real values)
├── docs/                      ← requirements, architecture, plans, status
│   ├── references/            ← PRIVATE reference images (never publish)
│   └── phases/                ← per-phase implementation records
├── backend/                   ← (Phase 5) Python service — placeholder only
├── frontend/                  ← (Phase 4) React/TypeScript app — placeholder only
├── deploy/                    ← (Phase 6) Raspberry Pi install, systemd, kiosk — placeholder only
├── config/                    ← example configuration and device profiles — placeholder only
└── hardware/                  ← enclosure notes, IR/RF investigation records — placeholder only
```

## Documentation index

| Document | Purpose |
|---|---|
| [PRODUCT_REQUIREMENTS](docs/PRODUCT_REQUIREMENTS.md) | What ROOM OS must do, with requirement IDs |
| [HARDWARE_INVENTORY](docs/HARDWARE_INVENTORY.md) | Every hardware item, with known facts and unknowns |
| [SYSTEM_ARCHITECTURE](docs/SYSTEM_ARCHITECTURE.md) | Proposed software architecture and trade-offs |
| [DEVICE_PROTOCOLS](docs/DEVICE_PROTOCOLS.md) | IR, BLE and RF protocol research and investigation plan |
| [DESIGN_DIRECTION](docs/DESIGN_DIRECTION.md) | Visual language, design tokens, information architecture |
| [ROOM_MODEL_SPECIFICATION](docs/ROOM_MODEL_SPECIFICATION.md) | Interactive 3D bedroom model plan |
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
