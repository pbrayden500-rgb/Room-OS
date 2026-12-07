# ROOM OS — frontend prototype (Phase 4)

Interactive, **simulation-only** prototype of the ROOM OS interface. No real lights are controlled, nothing talks to a backend, and no data leaves the browser.

## Requirements

- Node.js 22 (see `.nvmrc`) and npm.
- For end-to-end tests: Playwright with Chromium (`npx playwright install chromium` on a new machine).

## Start

```bash
cd frontend
npm ci            # install exact locked versions
npm run dev       # http://localhost:5173
```

Useful URL options (put them before the `#`):

| Option         | Effect                                                            |
| -------------- | ----------------------------------------------------------------- |
| `?kiosk=1`     | Panel layout and idle sleep, as on the Raspberry Pi kiosk         |
| `?frame=panel` | Shows the 1024 × 576 touchscreen layout scaled to fit this screen |
| `?setup=skip`  | Skips first-run setup with demo defaults                          |

## Checks

```bash
npm run lint && npm run typecheck && npm test && npm run build
npm run e2e       # Playwright at 7 viewports (builds and serves the app itself)
```
