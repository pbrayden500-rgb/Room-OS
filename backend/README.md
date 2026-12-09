# backend/ — ROOM OS service (Phase 5)

One Python 3.11 asyncio service: FastAPI on Uvicorn, Pydantic v2 and SQLite (WAL). It owns the
device registry, the per-transport command queues, scenes, routines, climate history,
the local-network access checks and the event stream. The screens (wall panel, phone, desktop) are clients: the
service keeps working when every screen is asleep or closed, and with no internet.

**Status:** Phase 5, simulation only. Every light, hub and sensor is simulated and labelled
`simulated: true`. Real adapters (BroadLink IR, Govee BLE, the RF bridge) come in Phase 7. A
device whose inventory entry names a real adapter shows as offline, and its commands fail with
`hub_offline`; nothing is sent.

## Run it locally

Requirements: Python 3.11 (Raspberry Pi OS Bookworm ships 3.11) and [uv](https://docs.astral.sh/uv/).

```bash
cd backend
uv sync                 # creates .venv from the pinned uv.lock
uv run room-os          # http://127.0.0.1:8000 (API under /api/v1)
```

Then, in another terminal, start the frontend against it (see `frontend/README.md`):

```bash
cd frontend
npm run dev:backend     # Vite on :5173, proxying /api to :8000
```

The first start creates `backend/var/room-os.db` (git-ignored) and opens straight on Home: there
is no first-run setup, PIN or sign-in. To start over, stop the service and delete `backend/var/`.

## Who can use it (no PIN, no accounts)

The owner approved PIN-free access from the wall panel and from phones and computers on the
trusted home Wi-Fi (2026-12-09). In place of sign-in, `api/security.py` checks every request
and WebSocket upgrade:

1. **Client address** must be in `ROOMOS_ALLOWED_NETWORKS` (loopback and the private,
   link-local and unique-local ranges by default). A request from a public address gets 403,
   so the service stays private even if a router forwarded a port by mistake. Never forward a
   port to the Pi; remote access is a separate, later decision (Tailscale proposed).
2. **Host header** must be an IP address, `localhost`, this machine's own name
   (`<hostname>`, `<hostname>.local`) or in `ROOMOS_ALLOWED_HOSTS`. This blocks DNS-rebinding
   attacks from web pages.
3. **Origin**: changes (POST, PUT, PATCH, DELETE) and WebSocket upgrades must come from ROOM
   OS's own pages (same origin) or from `ROOMOS_ALLOWED_ORIGINS`. Another website open on a
   phone cannot work the lights.
4. **Content type**: request bodies must be `application/json`, so plain HTML forms never
   reach a handler.

Every input is still validated with bounds, commands are rate-limited per client address, and
errors come back as `{code, message}`. There is no shell, `eval` or free-form command anywhere:
only whitelisted actions. `uvicorn` ignores `X-Forwarded-For`, so the address checked is the
real peer.

## Checks

```bash
uv run ruff check src tests
uv run ruff format --check src tests
uv run mypy                          # --strict on src/roomos
uv run pytest -q                     # simulation only; hardware tests are skipped
uv run pytest -m hardware            # Phase 7, on the Pi with real devices
uv run room-os export-openapi        # refresh docs/api/openapi.json after an API change
```

`tests/test_api.py::test_committed_openapi_is_current` fails when `docs/api/openapi.json` is stale.

## Measure

```bash
uv run python tools/measure.py --idle-seconds 60 --soak-minutes 15 --out /tmp/measure.json
```

Starts its own copy of the service (throw-away data, simulated inventory), then records start-up
time, idle CPU and memory, REST and WebSocket latency, command handling, a burst against the rate
limit, 20 screens receiving the same events, an optional soak run and the graceful stop. Linux only. Results describe the machine it runs
on; the committed results in `docs/performance/` are from a development container, **not** a
Raspberry Pi.

## Configuration (environment variables)

All variables are optional. On the Pi they will live in `/etc/room-os/room-os.env` (Phase 6).
ROOM OS needs no secret of any kind.

| Variable | Default | Meaning |
|---|---|---|
| `ROOMOS_DATA_DIR` | `backend/var` | Folder for `room-os.db` (`/var/lib/room-os` on the Pi) |
| `ROOMOS_INVENTORY` | `config/inventory/simulated-bedroom.json` | Device inventory |
| `ROOMOS_ROOM` | `config/room/placeholder-room.json` | Room manifest used on first start |
| `ROOMOS_STATIC_DIR` | (none) | Built frontend to serve at `/` |
| `ROOMOS_HOST` / `ROOMOS_PORT` | `127.0.0.1` / `8000` | Listen address. The Pi uses `0.0.0.0` so phones on the home Wi-Fi can connect |
| `ROOMOS_CLOCK_TRUST` | `host` | `system` (NTP or RTC, the Pi), `host` (development) or `untrusted` |
| `ROOMOS_TIMEZONE` | host zone | IANA zone for routines, e.g. `America/New_York` |
| `ROOMOS_ALLOWED_NETWORKS` | private ranges | Client networks accepted (comma-separated CIDRs). Default: `127.0.0.0/8, ::1/128, 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 169.254.0.0/16, fc00::/7, fe80::/10` |
| `ROOMOS_ALLOWED_HOSTS` | (none) | Extra Host-header names, e.g. a DHCP reservation's DNS name |
| `ROOMOS_ALLOWED_ORIGINS` | (none) | Extra origins for development (comma-separated) |
| `ROOMOS_READBACK_INTERVAL` | `30` | Seconds between read-back polls (0 disables) |
| `ROOMOS_CLIMATE_INTERVAL` | `60` | Seconds between climate readings |
| `ROOMOS_SIM_LATENCY_SCALE` | `1` | Multiplies simulated delays (tests use 0) |
| `ROOMOS_SIM_SEED` | `1` | Seed for simulated faults and latency |
| `ROOMOS_LOG_LEVEL` / `ROOMOS_LOG_PRETTY` | `INFO` / `false` | Logs: JSON lines on stdout (journald on the Pi) |

## Layout

```
src/roomos/
  config.py, logs.py, timeutil.py     settings, JSON logging, time helpers
  models/   contracts.py              the API contract (Pydantic; mirrors frontend/src/contracts/schemas.ts)
            room.py, events.py        room manifest; snapshot, events and WebSocket messages
  core/     db.py                     SQLite (WAL) on one worker thread, versioned migrations
            events.py                 event bus: one global seq, bounded per-client queues
            clock.py                  clock trust (NTP/RTC/host/manual) and the local time zone
            room_core.py              builds every service, start/stop/restart
  domain/   inventory.py              inventory file: hubs, profiles, devices, sensors, defaults
            lightlogic.py             capability checks, snapping, merging, drift detection
            schedule.py               routine occurrences, catch-up, DST, conditions
  adapters/ base.py                   the adapter interface
            simulated.py              simulated lights, hubs and climate sensor
            unavailable.py            stand-in for real adapters until Phase 7
  services/ registry.py               devices, believed state, All On memory, availability
            commands.py               per-transport lanes, supersede, assumed/confirmed, read-back
            library.py                groups, scenes, routines (definitions)
            routines.py               routine engine (runs with no client connected)
            climate.py, settings.py   climate history; settings and room versions
            activity.py               activity log
  api/      routes.py, ws.py          REST endpoints and the WebSocket
            security.py, app.py       network, Host, Origin and content-type checks, headers,
                                      rate limits; the app
tests/                                pytest (simulation); `-m hardware` for Phase 7
```

Architecture: `docs/SYSTEM_ARCHITECTURE.md`. Contract: `docs/API_CONTRACT.md` and
`docs/api/openapi.json`.
