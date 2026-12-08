# ROOM OS — Preliminary API Contract

| | |
|---|---|
| Document version | 0.2 (Phase 4 scope refinement) |
| Contract version | `0.2.0` (`CONTRACT_VERSION` in `frontend/src/contracts/schemas.ts`) |
| Status | **PRELIMINARY.** Implemented by the in-browser simulator only. Phase 5 implements it in FastAPI and, from then on, the backend's OpenAPI schema becomes the source of truth (CLAUDE.md §7) |
| Last updated | 2026-12-08 |

---

## 1. Purpose

The prototype UI talks to ROOM OS only through the `RoomApi` interface (`frontend/src/contracts/api.ts`). In Phase 4 the interface is implemented by `SimApi`, a simulator that runs in the browser. In Phase 5 an `HttpApi` will implement the same interface over REST and WebSocket against the FastAPI backend. Screens, scenes, routines, the room view and the assistant will not change when the implementation is swapped; only `frontend/src/state/api.ts` chooses which one to create.

This document records:

1. the data objects (with JSON Schema files in [`docs/api/`](api/)),
2. how each `RoomApi` method maps to a future REST endpoint,
3. the events that the future WebSocket will carry,
4. the rules that both implementations must keep (state confidence, validation, errors and security).

## 2. Schemas

All schemas are written in Zod in `frontend/src/contracts/` and exported as JSON Schema (draft 2020-12) to `docs/api/*.schema.json`.

- Regenerate after an intentional change: `cd frontend && npm run schemas`.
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

## 4. Method → REST mapping (proposed for Phase 5)

All paths are under `/api/v1`. Bodies and responses use the schemas above. Owner-only actions need the owner PIN or an owner session (see §6).

| `RoomApi` method | Phase 5 endpoint | Request | Response |
|---|---|---|---|
| `connect()` | `GET /snapshot`, then open `WS /ws` | — | `Snapshot` |
| `subscribe(listener)` | WebSocket messages | — | `ApiEvent` stream |
| `link`, `onLinkChange(listener)` | WebSocket state (client side) | — | `'online' \| 'reconnecting' \| 'offline'` |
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
| `completeSetup(d)` | `POST /setup` | `SetupData` | `204`; allowed once |
| `setClock(iso, pin)` | `PUT /system/clock` | `{ time }` | `SystemStatus` |
| `getLog(limit)` | `GET /system/log?limit=` | — | `LogEntry[]` |
| `checkForUpdates()` / `applyUpdate(pin)` | `GET /system/update` / `POST /system/update` | — | `UpdateInfo` |
| `restart(pin)` / `shutdown(pin)` | `POST /system/restart` / `POST /system/shutdown` | — | `202` |
| `exportConfig()` / `importConfig(json, pin)` | `GET /config` / `PUT /config` | config JSON | JSON / `204` |
| `resetAll(pin)` | `POST /system/reset` | — | `202` |

Errors use `ApiErrorBody` (`{ code, message }`). The suggested HTTP status for each code is:

| Code | HTTP | Meaning |
|---|---|---|
| `invalid` | 422 | The request failed validation |
| `unsupported` | 422 | The device lacks the requested capability |
| `state_unknown` | 409 | A toggle cannot be used while the state is unknown |
| `conflict` | 409 | Duplicate name, or the object is in use |
| `not_found` | 404 | Unknown id |
| `forbidden` | 403 | Wrong PIN, PIN locked or not authorised |
| `offline`, `hub_offline`, `timeout`, `rejected` | (in a `command` event) | Delivery failures, reported asynchronously |
| `offline` | (thrown by the client) | ROOM OS itself cannot be reached: the request was not sent |

## 5. Events (future WebSocket messages)

`ApiEvent` is a discriminated union on `type`. Phase 5 wraps each event in an envelope `{ "seq": <int>, "event": ApiEvent }`. If a client sees a gap in `seq`, it fetches a new snapshot (`SYSTEM_ARCHITECTURE.md` §6).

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

`RoomApi.link` and `onLinkChange` describe the client's own connection to the service, not a server event. While the link is not `online`, every request fails at once with `ApiError` code `offline` ("Not connected to ROOM OS, so nothing was sent.") and no events arrive; the UI keeps showing the last known state under a banner. When the link returns to `online`, the client loads a new snapshot, because events were missed. The Phase 5 WebSocket client sets `reconnecting` while it retries with backoff. The simulator can drop and restore the link (Diagnostics → Simulator controls → Link to ROOM OS); its own room, routines and scheduler keep running, as the Pi would.

The event names in `SYSTEM_ARCHITECTURE.md` §6 (`device.state`, `command.status` and others) were placeholders; this list replaces them, and the architecture document points here.

## 6. Security rules that carry into Phase 5

- **No command execution surface.** There is no endpoint that runs shell commands or arbitrary code, and no natural-language or assistant endpoint. Every change is one of the typed, validated methods in §4.
- **Owner-only actions** (`setClock`, `applyUpdate`, `restart`, `shutdown`, `importConfig`, `resetAll`, `changePin`) need the owner PIN in Phase 4. In Phase 5 they need an owner session as well (`SECURITY_PLAN.md`).
- **PIN storage.** The prototype stores a salted SHA-256 hash in browser storage. That is a prototype only: Phase 5 stores an Argon2id hash on the Pi and enforces the lockout on the server. The prototype locks PIN entry for 60 s after five wrong attempts.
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

`SimApi.sim` (Diagnostics → Simulator) exists only in the simulator and is **not** part of the contract. It sets faults (offline, timeouts, missed IR/RF commands, failed read-backs, latency), takes hubs and the sensor offline, drops the link between the screen and ROOM OS, simulates physical-remote presses (drift), restarts, clock trust, NTP availability, a simulated battery and climate offsets. Phase 5 has no equivalent endpoint.

## 9. Versioning

- `CONTRACT_VERSION` follows semantic versioning. Phase 4 changes bump the patch or minor version and regenerate `docs/api/`.
- `Snapshot.contractVersion` lets a client refuse a backend it doesn't understand.
- **0.2.0 (2026-12-08):** the AI assistant and music sync were removed from ROOM OS. Removed: `RoomApi.assistant()` and `POST /assistant`; the `AssistantRequest`, `AssistantAction` and `AssistantReply` schemas (and their files in `docs/api/`); `Settings.assistant`; `Capabilities.music`; the `assistant` and `music` values of `CommandSource` (and so of `StateSource`); the `assistant` log category. The simulator drops these fields from data saved by an earlier prototype and from older configuration files, so they still load.
- The room manifest has its own `schema` number (currently 2) because room packages are files that live outside the database.
