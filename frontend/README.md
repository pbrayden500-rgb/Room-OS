# ROOM OS — frontend prototype (Phase 4)

Interactive, **simulation-only** prototype of the ROOM OS interface. No real lights are controlled, there is no backend, and no data leaves the browser. Every light, hub, sensor, battery and assistant reply comes from the in-browser simulator (`src/sim/`) and is labelled as simulated on screen. The room picture is **generated placeholder art**, not the owner's room.

## Requirements

- Node.js 22 (see `.nvmrc`) and npm. Works on Linux, macOS, Windows and ARM64.
- For end-to-end tests and screenshots: Playwright's Chromium (`npx playwright install chromium` once on a new machine).

## Start (development)

```bash
cd frontend
npm ci            # install the exact locked versions
npm run dev       # http://localhost:5173
```

The first visit opens first-run setup. Choose **Skip with the demo setup (PIN 1234)** to go straight to Home, or add `?setup=skip`.

Useful URL options (put them before the `#`):

| Option         | Effect                                                                  |
| -------------- | ----------------------------------------------------------------------- |
| `?kiosk=1`     | Raspberry Pi kiosk behaviour: idle sleep, night dimming, on-screen keys |
| `?frame=panel` | Shows the 1024 × 576 touchscreen layout scaled to fit this screen       |
| `?setup=skip`  | Skips first-run setup with demo defaults (owner PIN 1234)               |
| `?seed=7`      | Makes the simulator repeatable (tests use it)                           |

The simulator saves its state in this browser's local storage. **Settings → System → Erase everything** (PIN 1234) or clearing site data starts again.

Fault and hardware situations are simulated from **More → Diagnostics → Simulator controls**: lights offline or unreliable, a light's own remote used, hub and sensor outages, the link to ROOM OS lost, the clock lost, a simulated battery, a restart.

## Review on an iPhone

**Private Claude preview (no computer needed).** The owner has a private preview link (an artifact visible only to the owner's account; see the Phase 4 report). It runs this same app, built with `npm run build:artifact`, with placeholder art only. Differences from the local app: addresses cannot carry options, so the preview opens with first-run setup (or add `#demo` to the link to skip it, or `#panel` for the panel layout scaled to fit); downloads are blocked there, so **Save configuration file** becomes **Copy configuration**; state is kept per browser.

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
npm run e2e              # Playwright at 7 viewports (builds and serves the app itself)
npm run screenshots      # regenerates design/previews/prototype/ (placeholder art only)
npm run perf             # development-machine timings; needs `npx vite preview --port 4173` running
```

`npm run e2e` includes an axe-core accessibility sweep of every screen (`e2e/a11y.spec.ts`).

## Layout of the code

| Folder           | What it holds                                                                       |
| ---------------- | ----------------------------------------------------------------------------------- |
| `src/contracts/` | Zod schemas and the `RoomApi` interface (the contract Phase 5's backend implements) |
| `src/sim/`       | The device simulator behind `RoomApi`, and the simulated link to ROOM OS            |
| `src/state/`     | Room store (fed only by API snapshots and events), UI, preferences, owner PIN       |
| `src/room/`      | Room view: CSS and static-canvas compositors, hotspots, artwork manifest            |
| `src/devices/`   | Device sheet, master power, groups                                                  |
| `src/screens/`   | One file per screen; all but Home, Devices and Scenes load on first visit           |
| `src/power/`     | Screen sleep, wake-shield, simulated battery                                        |
| `e2e/`           | Playwright tests; `e2e/gallery/` makes the screenshot gallery                       |
| `tools/`         | Placeholder room generator, private-artwork dev plugin, performance measurement     |
| `room-private/`  | The owner's own room artwork for local previews. **Git-ignored, never bundled**     |

The owner's Blender room renders go in `room-private/` (see `docs/ROOM_ARTWORK_INTEGRATION.md`); they are never committed or included in a build.
