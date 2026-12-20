# Local Mac preview verification

Date: 2026-12-19, America/New_York. Source: `phase-5/room-integration` at `20d99d5ac785807a90cbb4e22d84351ddc21910b`.

## Result

The existing React/FastAPI prototype runs at **http://127.0.0.1:8780/** with the actual B13 bedroom package. All nine lights and the climate sensor are simulated. The app retains its existing scenes, routines, settings, device capabilities, unknown/assumed/confirmed state and display-only Home image.

The local changes add a restartable Mac launcher and source/usage documentation; they do not replace the app or introduce hardware adapters. The README's stale Phase 3 status was corrected.

## Source and artwork

- GitHub access confirmed for private `pbrayden500-rgb/Room-OS`; all eight branches inspected.
- Integration head: `20d99d5` (2026-12-14 02:50 UTC), one commit after `main` at `6c1d417`. Default branch: `claude/room-os-init-2agltn` at `37d8e3b`.
- Downloaded 467 files through the authorized GitHub connector and verified every file against its Git blob hash. This is a source snapshot, not a clone of upstream history. Historical screenshots and private reference photos were omitted.
- The existing installer accepted the local Dashboard.zip and B13.zip, installed 33 runtime/reference files, and confirmed L01–L09 with L10/L11 retired.
- Verified all installed-file checksums, Git exclusion, and absence of private package file contents from `frontend/dist-pi`.
- No remote configured in the local snapshot; no pushes, merges, repository-setting changes, public hosting or hardware commands.

## Checks on this Mac

| Check | Result |
|---|---|
| Frontend ESLint and TypeScript | Passed |
| Frontend Vitest | 272 passed, 38 files |
| Frontend Prettier | Passed |
| Standard and backend-client production builds | Passed; existing bundle-size advisory remains |
| Backend Ruff lint and formatting | Passed, 51 files formatted |
| Backend mypy strict | Passed, 36 source files |
| Backend pytest | 163 passed, 1 skipped, 1 hardware test deselected |
| Existing browser tests against real FastAPI, simulated devices | 7 passed |
| Wider browser regression suite, panel/phone/desktop | 239 passed, 10 intentional project-specific skips, 0 failures (5.2 minutes) |
| Actual B13 renderer vs Blender references | 16/16 passed |
| Live Home view and Room/Posters switch | Visually checked with actual private artwork |
| Local launcher | Started successfully at 127.0.0.1:8780 |

The seven backend browser tests cover opening Home without setup/sign-in, brightness and colour changes, reload persistence, °F/12-hour defaults, restart/reconnect, a second client, cross-site/Host/content-type refusals and synchronized room state between phone and panel clients.

The private image comparison used the integrated app's `room-verify.html`, two views × two sizes (480/960) × four presets (all off, all on, mixed RGB, poster showcase). On this Mac's Intel Iris Plus 645 through ANGLE Metal, worst mean difference was **0.179/255**, largest channel difference **8/255**, and **zero pixels exceeded 8/255**. These are Mac results, not Raspberry Pi measurements.

## Limits

No physical Raspberry Pi, touchscreen, light, IR/RF/Bluetooth device or real climate sensor was tested. The preview is available only on this Mac, while the local service is running. The build reports an existing advisory for JavaScript chunks above its configured 350 kB warning threshold; no Pi performance claim is made.
