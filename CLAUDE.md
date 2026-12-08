# CLAUDE.md — Persistent instructions for ROOM OS coding sessions

Read this file in full at the start of every session. It overrides your general habits wherever they conflict.

## 1. What this project is

ROOM OS is a **real product for daily use** in the owner's bedroom. It is a smart-room control system on a **Raspberry Pi 5 (4 GB)** with a **7-inch Raspberry Pi Touch Display 2, used in landscape at 1280×720**, inside a **SmartiPi Touch Pro 3 (Large)** enclosure. It controls seven existing lights (2 IR, 1 Govee BLE strip and 4 proprietary RF ceiling lights) and future accessories. It is not a demo website or a generic dashboard.

The finished system must run **independently on the Pi**, without Claude, GitHub, the owner's computer or the internet for core room control.

## 2. Phase gates (most important rule)

Development proceeds in **approved phases** (see `docs/DEVELOPMENT_ROADMAP.md`). Before doing anything:

1. Read `docs/PROJECT_STATUS.md` to learn the **current phase** and what is approved.
2. Work **only** within the current approved phase. Do not start the next phase, scaffold its frameworks, install its dependencies or deploy anything early.
3. End each phase with a written report, then **stop and wait for explicit owner approval**.
4. If a request seems to need work from a later phase, say so and ask first.

## 3. Git rules

- `main` is stable. **Never commit or push to `main`, and never merge into it**, without explicit owner approval in the current conversation.
- Work on a dedicated branch (the session's designated branch, or `phase-N/<topic>` if none is designated).
- Use Conventional Commits, e.g. `docs: …`, `feat(backend): …`, `fix(frontend): …`, `test: …`, `chore: …`.
- Inspect the repository before modifying it. Never force-push shared branches or rewrite published history.
- Update `CHANGELOG.md` and `docs/PROJECT_STATUS.md` with every meaningful change.

## 4. Non-negotiable rules

**Honesty and verification**
- **Never invent** hardware facts, chip identities, datasheets, radio frequencies, protocol details, benchmark numbers or prices.
- Label claims in documentation consistently:
  - `[VERIFIED]`: confirmed directly in this repository or by an authoritative source.
  - `[USER-OBSERVED]`: reported by the owner from their own testing.
  - `[REPORTED]`: from community or secondary sources, not independently verified.
  - `[ASSUMPTION]`: believed true but not yet confirmed.
  - `[PROPOSED]`: a design choice awaiting approval.
  - `[UNVERIFIED]`: unknown or unconfirmed compatibility.
  - `[NEEDS-TEST]`: requires a physical test on real hardware.
- If you cannot access something (a file, a web page or hardware), say so plainly. Do not pretend.
- Performance claims are **targets** until measured on the physical Pi.

**Simulation**
- Simulated devices must be **explicitly labelled** in the API (`simulated: true`), the UI (a visible badge and a global "Simulation" indicator) and the logs.
- Never present simulated behaviour as verified hardware compatibility.

**Security and privacy**
- Never commit passwords, Wi-Fi credentials, API keys, tokens, Tailscale keys, deploy keys, latitude/longitude or other personal data. Use `.env` (git-ignored) or `/etc/room-os/` on the Pi. `.env.example` holds placeholders only.
- `docs/references/` holds **private bedroom photographs**. Never upload them, or images derived from them, to public or third-party services without explicit owner approval.
- No unrestricted command execution anywhere: no shell endpoints and no `eval`. Every change goes through **validated, whitelisted application actions**. The AI assistant and music sync were **removed permanently** by the owner (2026-12-08); do not reintroduce them, or anything like them, without explicit approval.
- Never expose the Pi to the public internet with port forwarding. Remote access goes through a private VPN (Tailscale proposed), and Tailscale Funnel must stay disabled.

**Physical safety**
- Never propose modifying household mains wiring or opening mains-powered fixtures.
- Never design a homemade lithium battery pack. Battery support uses certified, purpose-built UPS hardware only after physical and electrical verification.
- Never recommend buying experimental RF hardware without explaining what it can test and why.
- Keep IR transmitters out of opaque enclosures.

**Product quality**
- Core room controls must keep working without internet or the room artwork. The list view (no image) must always be usable.
- The room view is an **image-based hybrid**: an unlit background, separate lighting overlays/masks and normalized hotspots, each independently replaceable (`docs/ROOM_VISUALIZATION_PLAN.md`). Never bake lights into the background. Room geometry, coordinates and artwork stay **labelled placeholders** until the owner provides measurements; the owner creates the final artwork, not the assistant.
- Each device exposes **capabilities**. Never assume every light supports every feature.
- Distinguish **requested**, **assumed**, **confirmed** and **unknown** device state. IR and RF lights are one-way, so their state is *assumed* at best.
- Design for a 7-inch touchscreen first: large touch targets (≥ 9 mm physical) and no tiny text. See `docs/DESIGN_SYSTEM.md` and `docs/RESPONSIVE_LAYOUTS.md`.
- Target ARM64 Raspberry Pi OS. Avoid x86-only dependencies.

## 5. Architecture (summary; stack approved in Phase 3B)

Full details are in `docs/SYSTEM_ARCHITECTURE.md`.

- **Backend:** one Python 3.11+ asyncio service using FastAPI with Uvicorn, Pydantic v2, SQLite (WAL) and REST plus WebSocket. It contains the device registry, capability model, per-transport command queues, adapters, scene engine, routine engine, display manager, power manager, auth and diagnostics.
- **Frontend:** a React, TypeScript and Vite single-page app with a small state store and a typed API client. The room view is the hybrid image compositor (CSS layers first; Canvas/WebGL2 only if needed) with the list view as the always-available alternative. 3D (React Three Fiber) is an optional future feature only. The same app serves the kiosk, phones and desktops through responsive layouts.
- **Kiosk:** Chromium in kiosk mode on the Raspberry Pi OS Wayland desktop (labwc), started at boot under systemd. The desktop is never shown in normal use.
- **Home Assistant is not a core dependency.** Use the same open-source device libraries directly (python-broadlink, bleak and others); a Home Assistant bridge adapter remains possible later.
- **Adapters:** `simulated`, `broadlink_ir`, `govee_ble`, `rf_bridge` (ESP32-based, still provisional), `broadlink_sensor`, `system` and future adapters, all behind one interface.

## 6. Repository map

```
docs/                       Requirements, architecture, plans and status (start with PROJECT_STATUS.md)
docs/references/            PRIVATE reference images: never publish
docs/phases/                Per-phase implementation records
backend/                    Python service (from Phase 5)
frontend/                   React/TypeScript app (from Phase 4)
design/                     Tokens, wireframes, rendered previews and placeholder art (Phase 3B)
deploy/                     Pi installation, systemd units, kiosk and update scripts (from Phase 6)
config/                     Example configuration and device profiles (no secrets)
hardware/                   Enclosure, IR and RF investigation notes and decoded captures (no raw captures)
```

## 7. Conventions (apply from the phase that introduces the code)

- **Python:** type hints everywhere; `ruff` for lint and format; `mypy --strict` on core modules; `pytest` with `pytest-asyncio`. No blocking I/O on the event loop.
- **TypeScript:** `strict: true`; ESLint and Prettier; Vitest plus React Testing Library; Playwright for end-to-end tests. No `any` without a comment explaining why.
- **API:** the backend's OpenAPI schema is the contract, and the frontend client types are generated from it. Validate every input with bounds.
- **Design tokens:** all colours, spacing, radii and motion come from `design/tokens/tokens.css` (documented in `docs/DESIGN_SYSTEM.md`), never hard-coded values.
- **Dependencies:** add them only with justification and pin them with lockfiles. Prefer pure-Python or pure-JS packages, or packages with ARM64 wheels.
- **Tests:** every adapter passes the shared adapter contract tests against its simulator. Hardware-only tests are marked (`@pytest.mark.hardware`) and are skipped in CI.

## 8. Definition of done (for any implementation task)

1. The code works in simulation mode.
2. The tests are written and passing, and the report includes their output.
3. Lint and type checks are clean.
4. The touchscreen (1280×720), phone and desktop layouts are checked where the UI changed.
5. Simulated and real behaviour are clearly distinguished.
6. The docs are updated: `PROJECT_STATUS.md`, `CHANGELOG.md` and any affected spec.
7. No secrets or personal data appear in the diff.
8. The report separates verified results from assumptions and untested work.

## 9. When unsure

Check `docs/OPEN_QUESTIONS.md`. If the answer isn't there and the choice matters, ask the owner instead of guessing. For reversible, low-stakes choices, pick the sensible default, record it in the relevant doc, and mention it in your report.
