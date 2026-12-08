# ROOM OS — API Contract

| | |
|---|---|
| Document version | 0.3 (Phase 5 backend) |
| Contract version | `0.3.0` (`CONTRACT_VERSION` in `backend/src/roomos/models/contracts.py` and `frontend/src/contracts/schemas.ts`) |
| Status | **Implemented** by the FastAPI backend (Phase 5, simulated devices only) and by the in-browser simulator. The backend's OpenAPI document, [`api/openapi.json`](api/openapi.json), is the source of truth (CLAUDE.md §7); this page explains it |
| Last updated | 2026-12-08 |

---

## 1. Purpose

The UI talks to ROOM OS only through the `RoomApi` interface (`frontend/src/contracts/api.ts`). Two implementations exist:

- **`HttpApi`** (`frontend/src/api/HttpApi.ts`): REST and WebSocket against the FastAPI backend (`backend/`). The Pi build and `npm run dev:backend` use it.
- **`SimApi`** (`frontend/src/sim/`): the in-browser simulator, kept for development, tests and the private preview.

Screens, scenes, routines and the room view do not change when the implementation is swapped; only `frontend/src/state/api.ts` chooses which one to create.

This document records:

1. the data objects (Pydantic in `backend/src/roomos/models/`, Zod in `frontend/src/contracts/`; JSON Schema in [`docs/api/`](api/)),
2. how each `RoomApi` method maps to a REST endpoint,
3. the WebSocket protocol and its events,
4. the rules that both implementations keep (state confidence, validation, errors and security).

### 1.1 How the two sides are kept identical

| Check | Where | Fails when |
|---|---|---|
| Committed OpenAPI is current | `backend/tests/test_api.py::test_committed_openapi_is_current` | `docs/api/openapi.json` differs from what the backend generates (`uv run room-os export-openapi`) |
| Every schema is complete | `test_openapi_schemas_are_complete` | A schema is empty or split into input and output variants |
| Generated client types are current | `npm run api:types:check` (CI) | `frontend/src/api/openapi.d.ts` differs from what `openapi-typescript` generates |
| Types are identical | `frontend/src/api/contractTypes.test.ts` (compile time) | Any of 25 OpenAPI types and the matching Zod type are not mutually assignable |
| Zod JSON Schema files are current | `frontend/src/contracts/contract.test.ts` | `docs/api/*.schema.json` is stale |
| Simulated inventory matches the simulator | `frontend/src/sim/inventoryParity.test.ts` | `config/inventory/simulated-bedroom.json` and the simulator's devices, scenes or routines differ |
| Both work end to end | `frontend/e2e-backend/` (`npm run e2e:backend`) | The Pi build fails against the real service |

## 2. Schemas

The backend's Pydantic models (`backend/src/roomos/models/contracts.py`) produce `docs/api/openapi.json`. The frontend's Zod schemas (`frontend/src/contracts/`) are exported as JSON Schema (draft 2020-12) to `docs/api/*.schema.json`. §1.1 lists the checks that keep them identical.

- Regenerate after an intentional change: `cd backend && uv run room-os export-openapi`, then `cd frontend && npm run api:types && npm run schemas`.
- `src/contracts/contract.test.ts` fails if the committed files are stale, so drift between code and documentation is caught in CI.
- Every object is **strict**: unknown keys are rejected.
- Every number is **bounded** (for example, brightness 0–100, colour temperature 1500–9000 K, RGB 0–255).
- Every string that becomes an identifier is pattern-checked.
- Refinements that JSON Schema cannot express are listed in §7.

| Group | Schemas |
|---|---|
| Devices | `Device`, `DeviceUpdate`, `DeviceState`, `Sensor`, `Hub` |
| Commands | `StatePatch`, `CommandRequest`, `CommandAck`, `CommandResult`, `StateCorrection` |
| Groups and scenes | `Group`, `Scene`, `SceneActivation` |
| Routines | `Routine`, `RoutineRun` |
| System | `Settings`, `SystemStatus`, `ClimateReading`, `LogEntry`, `UpdateInfo`, `SetupData`, `ApiErrorBody` |
| Room | `RoomManifest` (schema 2; see `ROOM_VISUALIZATION_PLAN.md` and `ROOM_ARTWORK_INTEGRATION.md`) |
| Sync | `Snapshot`, `ApiEvent` |

## 3. Device state and confidence (rules for every implementation)

`DeviceState` is what ROOM OS **believes**, together with how it knows:

| `confidence` | Meaning | When it is used |
|---|---|---|
| `confirmed` | The device reported its state back | Only for devices with `feedback: "readback"`, and only after a successful read-back. A Bluetooth write acknowledgement alone is **not** confirmation |
| `assumed` | A command was sent but nothing reported back | All one-way devices (IR, RF) after any command; read-back devices whose read-back failed; any device after a manual "Set state" correction |
| `unknown` | ROOM OS has no information | After a restart, for devices that cannot report back; `power` and the other fields are `null` |

Other rules:

- `pending` describes an in-flight command. Its `stage` is `queued`, then `sending`, then, for read-back devices only, `verifying`.
- A newer command for the same device replaces a queued command that has not started. The older command's result is `superseded`, and the newer one carries both changes.
- A device whose power control is a **toggle** (`capabilities.power.mode: "toggle"`) rejects a power command with `state_unknown` while its power state is unknown, because a blind toggle could turn the light the wrong way. The owner first corrects the state with "Set state" (`correctState`), which sends nothing.
- `correctState` is refused for read-back devices: they report their own state.
- Requests are normalized to what the device can do. Stepped brightness and preset colours or whites snap to the nearest supported value, and the result's `note` says so. Features a device lacks are rejected with `unsupported`.
- Setting brightness, a colour, a white or an effect implies `power: true` unless the patch sets `power` explicitly.

## 4. Method → REST mapping

All paths are under `/api/v1`. Bodies and responses use the schemas above. Every endpoint needs a signed-in session (an HttpOnly cookie) except `GET /health`, `GET /auth/status`, `POST /auth/session` and first-run setup; owner-only actions also need the owner PIN (see §6).

| `RoomApi` method | Phase 5 endpoint | Request | Response |
|---|---|---|---|
| `connect()` | `WS /ws` (its first message is the snapshot); `GET /snapshot` when already connected | — | `Snapshot`; the REST response carries `X-RoomOS-Seq` |
| `subscribe(listener)` | WebSocket messages | — | `ApiEvent` stream |
| `link`, `onLinkChange(listener)` | WebSocket state (client side) | — | `'online' \| 'reconnecting' \| 'offline'` |
| `signIn(pin)` | `POST /auth/session` | `{ pin, kind }` | `AuthStatus`, sets the session cookie |
| `signOut()` | `DELETE /auth/session` | — | `204`, clears the cookie |
| — | `GET /auth/status` | — | `AuthStatus` (works signed out) |
| — | `GET /auth/sessions` / `DELETE /auth/sessions` | — | `SessionInfo[]` / `204` (owner only: sign out every other browser) |
| `lockOwner()` | `POST /auth/lock` | — | `204`; ends the 5-minute owner unlock now |
| — | `GET /health` | — | `Health` (works signed out; for systemd and monitoring) |
| `sendCommand(req)` | `POST /commands` | `CommandRequest` | `202 CommandAck`; outcome arrives as a `command` event |
| `setAllLights(power, source)` | `POST /commands/all` | `{ power, source }` | `CommandAck[]` |
| `correctState(id, c)` | `PUT /devices/{id}/state` | `StateCorrection` | `DeviceState` |
| `updateDevice(id, u)` | `PATCH /devices/{id}` | `DeviceUpdate` | `Device` |
| `saveGroup(g)` / `deleteGroup(id)` | `PUT /groups/{id}` / `DELETE /groups/{id}` | `Group` | `Group` / `204` |
| `saveScene(s)` / `deleteScene(id)` | `PUT /scenes/{id}` / `DELETE /scenes/{id}` | `Scene` | `Scene` / `204`; `409` if a routine uses the scene |
| `activateScene(id, source)` | `POST /scenes/{id}/activate` | `{ source }` | `SceneActivation` |
| `saveRoutine(r)` / `deleteRoutine(id)` | `PUT /routines/{id}` / `DELETE /routines/{id}` | `Routine` | `Routine` / `204` |
| `runRoutine(id)` | `POST /routines/{id}/run` | — | `RoutineRun` |
| `listRoutineRuns(limit)` | `GET /routines/runs?limit=` | — | `RoutineRun[]` (newest first) |
| `getClimateHistory(hours)` | `GET /climate/history?hours=` (1–720, clamped) | — | `ClimateReading[]`, oldest first, about 150–240 points (10 min, 1 h or 3 h apart) |
| `saveRoom(m)` | `PUT /room` | `RoomManifest` | `RoomManifest` (server sets `version`) |
| `listRoomVersions()` | `GET /room/versions` | — | `{ n, savedAt, by }[]` |
| `restoreRoomVersion(n)` | `POST /room/versions/{n}/restore` | — | `RoomManifest` |
| `saveSettings(s)` | `PUT /settings` | `Settings` | `Settings` |
| `verifyPin(pin)` | `POST /auth/pin` | `{ pin }` | `{ ok }`; `403` while locked |
| `changePin(cur, next)` | `PUT /auth/pin` | `{ currentPin, newPin }` | `204` |
| `completeSetup(d)` | `POST /setup` | `SetupData` | `AuthStatus` and a `panel` session cookie; allowed once, from the panel (loopback) only by default |
| `setClock(iso, pin)` | `PUT /system/clock` | `{ time, pin }` | `SystemStatus`; times before the build date are refused |
| `getLog(limit)` | `GET /system/log?limit=` | — | `LogEntry[]` |
| `checkForUpdates()` / `applyUpdate(pin)` | `GET /system/update` / `POST /system/update` | — | `UpdateInfo` |
| `restart(pin)` / `shutdown(pin)` | `POST /system/restart` / `POST /system/shutdown` | — | `202` |
| `exportConfig()` / `importConfig(json, pin)` | `GET /config` / `PUT /config` | config JSON | JSON / `204` |
| `resetAll(pin)` | `POST /system/reset` | — | `202` |

Errors use `ApiErrorBody` (`{ code, message }`). The HTTP status for each code is:

| Code | HTTP | Meaning |
|---|---|---|
| `invalid` | 422 | The request failed validation |
| `unsupported` | 422 | The device lacks the requested capability |
| `state_unknown` | 409 | A toggle cannot be used while the state is unknown |
| `conflict` | 409 | Duplicate name, or the object is in use |
| `not_found` | 404 | Unknown id |
| `unauthenticated` | 401 | No valid session: sign in with the owner PIN |
| `forbidden` | 403 | Wrong PIN, owner PIN needed, or setup attempted from another device |
| `rate_limited` | 429 | Too many requests or PIN attempts; `Retry-After` gives the seconds to wait |
| `offline` | 503 | The service is restarting; `Retry-After: 2` |
| `offline`, `hub_offline`, `timeout`, `rejected` | (in a `command` event) | Delivery failures, reported asynchronously |
| `offline` | (thrown by the client) | ROOM OS itself cannot be reached: the request was not sent |

## 5. WebSocket and events

`WS /api/v1/ws` needs the session cookie and an allowed `Origin`, like any request.

1. The first message is `{ "type": "snapshot", "seq", "serverTime", "snapshot" }`. The subscription starts in the same step, so no event falls between the snapshot and the stream.
2. Every later message is `{ "seq": <int>, "event": ApiEvent }`, with `seq` rising by one. A client that sees a gap closes the socket and reconnects, which delivers a fresh snapshot.
3. The client sends `{ "type": "ping" }` about every 15 s and gets `{ "type": "pong", "serverTime" }`. The server closes a connection that stays silent for 60 s.
4. Close codes: `4401` not signed in, `4403` refused (Origin or setup), `4408` timed out (no ping for 60 s, or more than 512 events behind), `4503` the service is restarting. The client reconnects with backoff (0.3 s rising to 10 s) except after `4401`, when it shows **Sign in**.

`ApiEvent` is a discriminated union on `type`:

| `type` | Payload | Sent when |
|---|---|---|
| `state` | `state: DeviceState` | Believed state, `pending` or `online` changes |
| `command` | `result: CommandResult` | A command finishes: `confirmed`, `assumed`, `failed` or `superseded` |
| `devices` | `devices: Device[]` | A device is renamed or regrouped |
| `sensors` | `sensors: Sensor[]` | A sensor goes online or offline |
| `groups`, `scenes`, `routines` | the full list | Any create, edit or delete |
| `scene.activated` | `activation: SceneActivation` | A scene is activated by anyone |
| `routine.run` | `run: RoutineRun` | A routine ran, was skipped, was missed or failed |
| `room` | `room: RoomManifest` | The room layout is saved or restored |
| `settings` | `settings: Settings` | Settings change |
| `system` | `system: SystemStatus` | Clock trust, power source, battery, hubs or setup change |
| `climate` | `reading: ClimateReading \| null` | New reading (`null` when the sensor is offline) |
| `log` | `entry: LogEntry` | A log entry is written |

### 5.1 Link to ROOM OS (added in M9)

`RoomApi.link` and `onLinkChange` describe the client's own connection to the service, not a server event. While the link is not `online`, every request fails at once with `ApiError` code `offline` ("Not connected to ROOM OS, so nothing was sent.") and no events arrive; the UI keeps showing the last known state under a banner. When the link returns to `online`, the client loads a new snapshot, because events were missed. `HttpApi` sets `reconnecting` while it retries with backoff, and reconnects at once when the browser comes back online or the page becomes visible. The simulator can drop and restore the link (Diagnostics → Simulator controls → Link to ROOM OS); its own room, routines and scheduler keep running, as the Pi would.

The event names in `SYSTEM_ARCHITECTURE.md` §6 (`device.state`, `command.status` and others) were placeholders; this list replaces them, and the architecture document points here.

## 6. Security rules

- **No command execution surface.** There is no endpoint that runs shell commands or arbitrary code, and no natural-language or assistant endpoint. Every change is one of the typed, validated methods in §4.
- **Sessions.** First-run setup gives the panel a `panel` session; any other browser signs in once with the owner PIN and gets a `personal` session. The token is a random 256-bit value in an HttpOnly, `SameSite=Strict` cookie limited to `/api`; only its SHA-256 hash is stored. Sessions end after 30 days unused (`personal`) or 365 days (`panel`), at most 32 at once.
- **Owner-only actions** (`setClock`, `applyUpdate`, `restart`, `shutdown`, `importConfig`, `resetAll`, `changePin`) carry the PIN in the request. Settings, room layout and configuration export need the owner unlock: a correct PIN within the last 5 minutes, extended by each owner action (owner decision Q-32). On the panel, settings need no PIN if the owner turned off **PIN on the panel**. The unlock lives in memory, so a restart locks it.
- **PIN storage and lockout.** The PIN is stored only as an Argon2id hash in the database. After 5 wrong attempts from one address, PIN entry locks for 60 s, doubling up to 15 min; 20 failures in 10 minutes from anywhere lock it for 5 minutes. Lockouts answer `429 rate_limited`.
- **Rate limits.** Commands are limited per client to about 20 a second with bursts of 40; each command lane holds at most 64 waiting commands.
- **Origin checks.** Every unsafe request and every WebSocket must come from the page the service serves (Origin matching Host) or an origin in `ROOMOS_ALLOWED_ORIGINS` (development). Responses carry a strict Content-Security-Policy and `no-store` for the API.
- **Local first.** The service listens on `127.0.0.1` by default. Nothing in Phase 5 opens a port to the network or the internet.
- **Room artwork** is referenced only by relative paths inside the room package or `local:<id>` for images imported into one browser. Remote URLs and `data:` URIs are rejected by the schema, so a manifest can never make the UI fetch artwork from the internet.
- **Validation at the boundary.** Both implementations validate every request with these schemas. The simulator does this today, and the tests check it.

## 7. Rules that JSON Schema does not express

| Schema | Extra rule (enforced in code) |
|---|---|
| `StatePatch` | At least one field (exported as `minProperties: 1`); `color` and `colorTemp` are not allowed together |
| `RoomManifest` | Viewpoint and element ids are unique; `defaultViewpointId` names a viewpoint; layers and hotspots refer to existing elements; asset paths contain no `..` |
| `Scene`, `Routine` | Each device action is valid for that device's capabilities; scene names are unique (case-insensitive); routine scene actions refer to existing scenes |
| `Device.name` | Unique (case-insensitive) |

## 8. Simulation-only surface

`SimApi.sim` (Diagnostics → Simulator) exists only in the in-browser simulator and is **not** part of the contract. It sets faults (offline, timeouts, missed IR/RF commands, failed read-backs, latency), takes hubs and the sensor offline, drops the link between the screen and ROOM OS, simulates physical-remote presses (drift), restarts, clock trust, NTP availability, a simulated battery and climate offsets. The backend has no equivalent endpoint: its simulated adapter's faults are set only by its own tests, so the Diagnostics simulator controls are hidden when the screen talks to the backend.

## 9. Versioning

- `CONTRACT_VERSION` follows semantic versioning. Phase 4 changes bump the patch or minor version and regenerate `docs/api/`.
- `Snapshot.contractVersion` lets a client refuse a backend it doesn't understand.
- **0.2.0 (2026-12-08):** the AI assistant and music sync were removed from ROOM OS. Removed: `RoomApi.assistant()` and `POST /assistant`; the `AssistantRequest`, `AssistantAction` and `AssistantReply` schemas (and their files in `docs/api/`); `Settings.assistant`; `Capabilities.music`; the `assistant` and `music` values of `CommandSource` (and so of `StateSource`); the `assistant` log category. The simulator drops these fields from data saved by an earlier prototype and from older configuration files, so they still load.
- **0.3.0 (Phase 5):** implemented by the backend. Added the error codes `unauthenticated` (401) and `rate_limited` (429, which replaces `forbidden` for PIN lockouts), the clock source `host` (development machines), and the auth endpoints in §4 (`AuthStatus`, `SessionInfo`, `SignInRequest`). `POST /setup` returns `AuthStatus`. Defaults changed to °F and the 12-hour clock (owner decision).
- The room manifest has its own `schema` number (currently 2) because room packages are files that live outside the database.
