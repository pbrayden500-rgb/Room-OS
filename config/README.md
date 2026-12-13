# config/ — committed configuration (no secrets)

| Path | What it is |
|---|---|
| `inventory/simulated-bedroom.json` | The **device inventory** the backend loads (Phase 5): hubs, named capability profiles, devices (each with its adapter), the climate sensor, and the first-run groups, scenes and routines. Today every entry uses the `simulated` adapter; the nine lights (L01–L09, one per B13 zone) and their profiles are **provisional** (`[ASSUMPTION]`, `[NEEDS-TEST]`) and mirror the simulator. `legacyIds` maps the seven earlier ids (`L-01`…`L-07`) to the new ones, so saved scenes, groups and routines are rewritten on load. |
| `room/bedroom.json` | The room manifest the service uses by default: the B13 bedroom (views `main_iso` and `poster_wall`, zones L01–L09 each mapped to a light) with the lighting package `room-private/b13`. The package itself is private and installed separately (`tools/room-package/`); without it Home shows the light list. |
| `room/placeholder-room.json` | The earlier labelled **placeholder** room (CSS layers, no lighting package). Kept in step with `frontend/src/room/placeholder-room.json`; set `ROOMOS_ROOM` to it to use it. |

How the inventory works:

- The number of devices is not fixed: add, remove or change entries and restart the service. Light names, locations and aliases the owner edits in ROOM OS are kept in the database and survive inventory changes; a removed device leaves its groups and scenes.
- Several room lighting zones can point at one device (the bedroom has nine zones, L01–L09; L10 and L11 are retired). The mapping lives in the room manifest and is changed in Settings → Room view.
- An entry whose `adapter` names real hardware (`broadlink_ir`, `govee_ble`, `rf_bridge`, `broadlink_sensor`) shows as **offline** until that adapter is written and verified in Phase 7; nothing is sent to it.
- `simulation.initial` only seeds the simulator. `unknownAtStart` starts a light as unknown (as a toggle-only IR light would be).

`config/local/` is git-ignored for local overrides. Production configuration will live on the Pi in `/etc/room-os/` (Phase 6). Never commit secrets, Wi-Fi credentials or location data.
