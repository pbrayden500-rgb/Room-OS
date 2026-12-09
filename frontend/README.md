# ROOM OS — frontend (Phase 5)

The ROOM OS interface: one React app for the touchscreen, phones and desktops. It talks to ROOM OS through the `RoomApi` interface (`src/contracts/api.ts`), which has two implementations:

- **`HttpApi`** (`src/api/`): REST and WebSocket to the Python backend (`backend/`). Used by `npm run dev:backend` and by the Pi build (`npm run build:pi`).
- **The in-browser simulator** (`src/sim/`): used by `npm run dev`, the unit tests, the main end-to-end suite and the private preview. No data leaves the browser.

In Phase 5 the backend itself drives only **simulated** devices, so no real lights are controlled either way. Everything simulated is labelled on screen. The room picture is **generated placeholder art**, not the owner's room.

## Requirements

- Node.js 22 (see `.nvmrc`) and npm. Works on Linux, macOS, Windows and ARM64.
- For end-to-end tests and screenshots: Playwright's Chromium (`npx playwright install chromium` once on a new machine).

## Start (development)

```bash
cd frontend
npm ci            # install the exact locked versions
npm run dev       # http://localhost:5173
```

The app opens on Home. There is no first-run setup, sign-in or owner PIN (removed in the UI refinement; ROOM OS is for the trusted local network only).

Useful URL options (put them before the `#`):

| Option         | Effect                                                                  |
| -------------- | ----------------------------------------------------------------------- |
| `?kiosk=1`     | Raspberry Pi kiosk behaviour: idle sleep, night dimming, on-screen keys |
| `?frame=panel` | Shows the 1024 × 576 touchscreen layout scaled to fit this screen       |
| `?setup=skip`  | Marks the simulated room as set up (kept for tests; sets no PIN)        |
| `?seed=7`      | Makes the simulator repeatable (tests use it)                           |

The simulator saves its state in this browser's local storage. Clearing this site's data starts again.

Fault and hardware situations are simulated from **Settings → Diagnostics → Simulator controls**: lights offline or unreliable, a light's own remote used, hub and sensor outages, the link to ROOM OS lost, the clock lost, a restart.

## Start against the backend

```bash
# terminal 1: the service on http://127.0.0.1:8000 (see backend/README.md)
cd backend && uv sync && uv run room-os
# terminal 2: this app on http://localhost:5173, with /api proxied to the service
cd frontend && npm run dev:backend
```

The app no longer shows setup, sign-in or a PIN. The service still contains its Phase 5 PIN and session code, unused while no PIN is set; backend changes are paused until the UI refinement is reviewed. By default the service accepts only this computer (loopback); reaching it from phones on the home network is open question Q-33. If the app cannot reach the room controls, it says so and offers **Try again**.

To try the production arrangement, build with `npm run build:pi` (output in `dist-pi/`) and start the service with `ROOMOS_STATIC_DIR=../frontend/dist-pi`; the service then serves the app itself on one address.

## API types

The backend's OpenAPI schema (`docs/api/openapi.json`, written by `uv run room-os export-openapi`) is the contract. `src/api/openapi.d.ts` is generated from it:

```bash
npm run api:types        # regenerate after the backend contract changes
npm run api:types:check  # fails if the generated file is out of date (CI runs this)
```

The generator lives in `tools/openapi-types/` with its own lockfile, so its TypeScript version does not affect the app's. `src/api/contractTypes.test.ts` fails to compile if the generated types and the app's Zod schemas ever disagree.

## Review on an iPhone

**Private Claude preview (no computer needed).** The owner has a private preview link (an artifact visible only to the owner's account; see the Phase 4 report). It runs this same app, built with `npm run build:artifact`, with placeholder art only. Differences from the local app: addresses cannot carry options, so the preview opens on Home (add `#panel` to the link for the panel layout scaled to fit); downloads are blocked there, so **Save configuration file** becomes **Copy configuration**; state is kept per browser.

**Same Wi-Fi as a computer running the app.** On the computer:

```bash
npm run dev:lan        # development server, reachable on the home network
# or, closer to production:
npm run build && npm run preview:lan
```

Vite prints a `Network:` address such as `http://192.168.1.20:5173`. Open it in Safari on the iPhone (same Wi-Fi). Use **Share → Add to Home Screen** for a full-screen feel. This is reachable only inside the home network: never forward the port on the router, and do not use public tunnels.

## Checks

```bash
npm run check            # lint, type check, unit tests, production build
npm run e2e              # Playwright at 7 viewports against the simulator (builds and serves the app itself)
npm run e2e:backend      # Pi build against the real Python service (needs uv; see backend/README.md)
npm run screenshots      # regenerates design/previews/prototype/ (placeholder art only)
npm run perf             # development-machine timings; needs `npx vite preview --port 4173` running
```

`npm run e2e` includes an axe-core accessibility sweep of every screen (`e2e/a11y.spec.ts`).

## Layout of the code

| Folder           | What it holds                                                                   |
| ---------------- | ------------------------------------------------------------------------------- |
| `src/contracts/` | Zod schemas and the `RoomApi` interface (the contract the backend implements)   |
| `src/api/`       | `HttpApi` (REST + WebSocket client) and the generated OpenAPI types             |
| `src/sim/`       | The device simulator behind `RoomApi`, and the simulated link to ROOM OS        |
| `src/state/`     | Room store (fed only by API snapshots and events), UI and preferences           |
| `src/room/`      | Room view: CSS and static-canvas compositors, hotspots, artwork manifest        |
| `src/devices/`   | Device sheet, master power, groups                                              |
| `src/screens/`   | One file per screen; all but Home, Devices and Scenes load on first visit       |
| `src/power/`     | Screen sleep, wake-shield, simulated battery                                    |
| `e2e/`           | Playwright tests; `e2e/gallery/` makes the screenshot gallery                   |
| `e2e-backend/`   | Playwright tests of the Pi build against the real backend                       |
| `tools/`         | Placeholder room generator, private-artwork dev plugin, performance measurement |
| `room-private/`  | The owner's own room artwork for local previews. **Git-ignored, never bundled** |

The owner's Blender room renders go in `room-private/` (see `docs/ROOM_ARTWORK_INTEGRATION.md`); they are never committed or included in a build.
