# config/ — committed configuration (no secrets)

| Path | What it is |
|---|---|
| `inventory/simulated-bedroom.json` | The **device inventory** the backend loads (Phase 5): hubs, named capability profiles, devices (each with its adapter), the climate sensor, and the first-run groups, scenes and routines. Today every entry uses the `simulated` adapter; the seven lights and their profiles are **provisional** (`[ASSUMPTION]`, `[NEEDS-TEST]`) and mirror the Phase 4 simulator. |
| `room/placeholder-room.json` | The room manifest used on first start: a labelled **placeholder** (not the real room). Kept in step with `frontend/src/room/placeholder-room.json`. |

How the inventory works:

- The number of devices is not fixed: add, remove or change entries and restart the service. Light names, locations and aliases the owner edits in ROOM OS are kept in the database and survive inventory changes; a removed device leaves its groups and scenes.
- Several room lighting zones can point at one device (the bedroom model has 11 zones; that does not mean 11 controllers).
- An entry whose `adapter` names real hardware (`broadlink_ir`, `govee_ble`, `rf_bridge`, `broadlink_sensor`) shows as **offline** until that adapter is written and verified in Phase 7; nothing is sent to it.
- `simulation.initial` only seeds the simulator. `unknownAtStart` starts a light as unknown (as a toggle-only IR light would be).

`config/local/` is git-ignored for local overrides. Production configuration will live on the Pi in `/etc/room-os/` (Phase 6). Never commit secrets, Wi-Fi credentials or location data.
