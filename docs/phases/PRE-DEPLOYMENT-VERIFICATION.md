# ROOM OS — pre-deployment verification

Verification completed on the owner's Mac; physical hardware was not available.
Requested 2026-12-19; continuation 2026-12-20. Final browser run is recorded below.

**Follow-up approved 2026-12-20:** The owner approved these software results and authorized
photo untracking, final checks and development-branch publication. This document preserves the
original review record. See [SOFTWARE-FREEZE.md](SOFTWARE-FREEZE.md) for the completed cleanup
scope and remaining historical-photo limitation. Physical installation is still untested.

## Scope and source

[VERIFIED] GitHub access works and `pbrayden500-rgb/Room-OS` remains **private**. The branch heads
match the source downloaded for this local preview:

| Branch | Commit |
| --- | --- |
| `phase-5/room-integration` | `20d99d5ac785807a90cbb4e22d84351ddc21910b` |
| `main` | `6c1d4175a3d2ed928d1d449b0a25998201962136` |
| `phase-5/lan-simplification` | `5f544c284384a1d8682241455b63a07e151df6fa` |
| `phase-5/backend` | `0efc58c40aa649d5b16d539f13cc4f45f3959a30` |
| `phase-5/ui-refinement` | `1d35f8e753eb94a8d4e815a6f6fef59aad444a29` |
| `phase-4/prototype` | `a50b04f5e5f8d6db3a1b50bb7f9abe8b5c266133` |
| `phase-3b/design` | `d138498eb4c22cc29f4811faa4863e9f1b41d917` |
| Default: `claude/room-os-init-2agltn` | `37d8e3b1181bdd60956ec14f4b7e62400f2c517c` |

The integration branch includes the display-only Home picture after the main merge. This remains
unchanged. The local folder is an independently tracked, byte-verified source snapshot, **not a
clone containing upstream Git history**; `SOURCE_SNAPSHOT.json` records its origin. Existing local
commits and upstream history are preserved. Verification work is on
`codex/pre-deployment-verification`; no remote is configured and nothing was pushed or merged.

The owner's preview remains at `http://127.0.0.1:8780/`. Its database and saved Normal scene were
not modified by the tests. Browser verification starts a separate real FastAPI process on port
8781, with a fresh temporary SQLite database, the production `pi` frontend build and the local
private B13 artwork. Desktop and phone-sized Chromium contexts have separate browser storage.

## Requirement results

PASS here means tested **in simulation on this Mac**, not physical hardware compatibility.

| Requirement | Result | Evidence and limits |
| --- | --- | --- |
| Frontend connected to actual backend | PASS | UI actions changed FastAPI snapshots and the second browser through WebSocket events. Stopping the backend process displayed the disconnected banner; restarting restored the connection. |
| Simulated devices respond correctly | PASS | Nine actual backend simulated adapters exercised; L06 reports confirmed after simulated readback, one-way lights report assumed. Toggle-only unknown states are handled explicitly. |
| All nine Blender zones mapped correctly | PASS | Actual package zone order and persisted room map both equal L01–L09, each mapped to its matching device. Each light switched on individually; other devices stayed off; the live compositor redrew. See mapping below and the Blender comparison. |
| Power, brightness and RGB controls | PASS | All nine UI power controls; every declared brightness control at minimum and maximum; red, green and blue swatches on every RGB-capable device, checking exact backend RGB values. L01–L04 do not claim RGB support. |
| Both bedroom viewpoints share lighting state | PASS | Independent Room and Posters clients; view switching preserved state and changes from either client appeared in the other. |
| Scenes created, saved and activated | PASS | Captured nine lights as a new scene through the UI, saved to backend, activated from another client after changing the lights, refreshed and restarted with scene actions preserved. |
| Scheduled routines execute | PASS | Created a routine through the UI; scheduled its backend definition for the next real-clock minute; closed both app pages; it ran with trigger `schedule` and changed L06 to 73%. The run record survived an actual process restart without duplication. |
| Settings persist after refresh/restart | PASS | Changed wall-power sleep to five minutes through the UI; checked the backend, browser refresh and an actual process stop/start on the same SQLite database. Existing backend tests also cover names, definitions, defaults and migration persistence. |
| Multiple clients synchronize | PASS | Two independent Chromium contexts synchronized all nine power states via the running backend, including changes originating from each client and reconnecting after process restart. Real phone/Wi-Fi testing is still required. |
| Disconnected devices handled gracefully | PASS | Injected a simulated L06 outage and RF hub outage: five devices showed Offline, the offline switch was unavailable, a stale client's command failed explicitly without changing power, L05 still worked, and recovery synchronized both clients. |
| Private bedroom artwork excluded from GitHub | FAIL | B13/Dashboard runtime artwork is excluded, but two older bedroom reference photos are already tracked in the upstream repository. Details below. |
| Physical hardware / Pi startup / kiosk | NOT TESTED | No Pi, touchscreen, IR, RF or BLE device was tested. Installation and kiosk files are prepared for approval only. |

### Nine-zone mapping

| Zone/device | Name | Simulated controls |
| --- | --- | --- |
| L01 | Entrance ceiling light | Power, brightness |
| L02 | Suspended desk light | Power, brightness |
| L03 | Suspended aquarium light | Power, brightness |
| L04 | Middle ceiling light | Power, brightness |
| L05 | Monitor LED bars | Power, brightness, RGB |
| L06 | Under-bed LED strip | Power, brightness, RGB, simulated readback |
| L07 | Right poster light | Power, brightness, RGB |
| L08 | Middle poster light | Power, brightness, RGB |
| L09 | Left poster light | Power, brightness, RGB |

Facing the poster wall, the order is L09, L08, L07. L10/L11 are retired. This verifies the supplied
Blender package and software mapping; it does not identify or test future physical wiring/controllers.

## Test record

- Backend: **164 passed, 1 skipped, 1 hardware test deselected**. Ruff lint/format and strict mypy passed.
- Frontend unit tests: **272 passed across 38 files**. ESLint and TypeScript checks passed.
- Existing real-backend browser suite: **7 passed**.
- Expanded real-backend/private-art browser suite: **7 passed (3.2 minutes)**, including the real-clock scheduler and actual process restarts.
- Private Blender reference comparison: **16/16 passed**, two viewpoints × two resolutions (480/960) × four presets. Worst mean error 0.178/255, maximum channel error 8/255, no pixels above 8/255. Tested using Chromium's SwiftShader renderer on this Mac; these are not Pi performance measurements.
- Production Pi frontend build: passed. Existing 350 kB chunk-size warning remains; Pi performance is unmeasured.
- Installation scripts: shell syntax passed; first-install script correctly refused execution on the Mac.
  Linux/systemd execution, ARM64 dependency installation and kiosk autostart remain NOT TESTED.

The expanded suite uses `backend/tests/live_server.py` to run the production ASGI app and scheduler.
Only fault injection differs: a test-owned local file calls the existing simulated adapter fault
controls. There is no production fault endpoint or physical device command. Screenshots, video and
traces are disabled; Blender comparisons report only numeric errors. Test data is removed after
the test process stops. The fault fixture is excluded from the Pi installation bundle.

Earlier attempts exposed incorrect assertions in the new test: the renderer calls its mode
`webgl`, the Green swatch is RGB (30,220,70), and offline switches are replaced by status icons.
These test assumptions were corrected; the interface was not changed to satisfy them.

To repeat from `frontend/` after installing the private package with reference images:

```sh
npm run build:pi
ROOMOS_VERIFY_PRIVATE_ART=1 npx playwright test -c playwright.verification.config.ts
```

Without the environment flag, the suite uses synthetic artwork and skips the private-image
comparison. Port 8781 must be free; the suite refuses to reuse an existing service on it.

## Genuine bug fixed

The shipped Pi environment example set `ROOMOS_ALLOWED_NETWORKS=` while claiming an empty value
used defaults. In fact an empty list rejects every client, including `127.0.0.1`. A new regression
test reproduced the failure before the fix. The example now explicitly lists the existing private
network defaults, and the test confirms loopback/home-network acceptance and public-client refusal.
The backend's intentional empty-list behavior remains unchanged.

No frontend behavior, layout or hardware adapter was changed. `.gitignore` now also excludes
Blender source files and new private reference-image copies. This does not remove already tracked
upstream files.

## Privacy finding requiring owner review

The upstream tree at `20d99d5` already contains:

- `docs/references/02-bedroom-bed-side.png` (1,863,948 bytes)
- `docs/references/03-bedroom-desk-side.png` (1,951,157 bytes)

Those are pre-existing files, explicitly identified by the repository's own instructions as private
bedroom photographs. They were not downloaded into this snapshot or uploaded by this work. The
repository is private, but that does **not** satisfy the requirement that bedroom artwork be absent
from GitHub.

The current B13/Dashboard package and original ZIP/EXR/Blender files are absent from the current
upstream tree. Local checks found no private package content among tracked source files or in the
Pi frontend build. Runtime artwork remains under ignored `frontend/room-private/` and is transferred
separately for Pi installation.

The prepared `room-os-pi-code.tar.gz` bundle contains 158 files (about 1.3 MB). Its file list and
content hashes were checked: no private package content, database, Git directory, virtual
environment, reference photos or original artwork files are included. No credentials were added.

**No history cleanup was attempted.** Removing the old photos from a future branch tip would leave
their historical copies. Complete historical removal conflicts with preserving the existing history
and requires a separate explicit decision. Keep the repository private. Do not treat this finding
as resolved by the new ignore rules.

## Prepared installation and remaining limits

See [`deploy/PI_INSTALL.md`](../../deploy/PI_INSTALL.md): code-only transfer, guarded first install,
dedicated backend systemd service, private artwork transfer, desktop auto-login and a Chromium
fullscreen user service started from labwc. Scripts are drafts until verified on the actual Pi.

Sunrise/sunset times remain simulated defaults until configured with real data. One-way light state
becomes unknown after restart by design; stored settings and scenes persist. Physical shutdown,
backlight and touch-to-wake are not implemented/verified by this software-only pass. No long Pi soak
test, physical network test or actual hardware adapter compatibility is claimed.

**Stopped for owner approval before installation, GitHub changes or merging.**
