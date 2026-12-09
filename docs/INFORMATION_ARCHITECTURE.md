# ROOM OS — Information Architecture

| | |
|---|---|
| Document version | 1.0 (Phase 3B) |
| Status | **PROPOSED, pending owner approval** |
| Related | `SCREEN_INVENTORY.md` (every screen), `RESPONSIVE_LAYOUTS.md` (navigation per device), `INTERACTION_SPECIFICATION.md` |
| Last updated | 2026-12-09 (UI refinement note) |

> **UI refinement (2026-12-09, awaiting owner review; record `docs/phases/PHASE-05-UI-REFINEMENT.md`).** Where this document differs, the refinement wins:
> - Primary navigation is **Home, Devices, Scenes, Routines, Climate, Settings**. **More is removed.** Customize and Diagnostics are tabs of Settings (`/settings?tab=appearance`, `/settings?tab=diagnostics`); the old addresses `/customize`, `/diagnostics` and `/more` redirect there.
> - **No first-run setup, sign-in or owner PIN** in the app. `/setup` redirects to Home.
> - **Home** holds only the room view (dominant), master power and the light list with brightness sliders. Scenes live only on Scenes; the next-routine card, the activity widget and the greeting are gone. Temperature and humidity are in the top bar.
> - Battery status and battery settings, and the administrative actions (restart, shut down, updates, backup and restore, reset, manual clock), are **deferred**: they have no UI for now.

---

## 1. Principles

1. **Lights first.** Every light, scene and master power is reachable in **one tap from Home** on every device.
2. **Shallow.** No more than three levels: section → item → sheet or editor.
3. **Same map everywhere.** The kiosk, iPhone and desktop share one structure; only the navigation component changes (rail, tab bar or top pills).
4. **Protect settings, not light switches.** Controlling lights, scenes and routines on/off needs no PIN on the kiosk. Changing configuration needs the owner PIN (Q-11).
5. **Honest status is global.** Connection, simulation, clock validity and alerts appear in the status strip on every screen.

## 2. Primary navigation

| Slot | Panel rail | iPhone tab bar | Desktop top pills | Contents |
|---|---|---|---|---|
| 1 | Home | Home | Home | Room view, greeting, scenes, environment glance, master power |
| 2 | Devices | Devices | Devices | All seven lights, groups, discovery, device sheets |
| 3 | Scenes | Scenes | Scenes | Library, favourites, editor |
| 4 | Routines | Routines | Routines | List, editor, history, overrides |
| 5 | Climate | (in More) | Climate | Temperature, humidity, history, future sensors |
| 6 | More | More | More | Everything below |

The iPhone has five tabs (Apple HIG guidance is up to five `[REPORTED]`), so Climate moves into More on phones. `[PROPOSED]`

**More** contains: Room editor, Customize, Settings, Diagnostics, Help and About (and Climate on phones). The AI assistant and music sync were removed permanently on 2026-12-08, so the menu is shorter and every entry is about the room, the screen or the system.

The panel uses "Devices" rather than the 3A draft's "Lights" so future accessories (sensors, a TV) fit without renaming. `[PROPOSED]`

## 3. Site map

```text
ROOM OS
├── Home  /                                   H-01
│   ├── Room view (image) ⇄ List view           H-01 / H-02
│   ├── Device sheet (from hotspot)             D-02
│   ├── Hotspot cluster picker                  H-03
│   └── Scene quick tiles → activate
├── Devices  /devices                         D-01
│   ├── Device sheet  /devices/:id              D-02   (capability-driven)
│   ├── Device details & history /devices/:id/info  D-03
│   ├── Fix shown state (one-way devices)       D-04
│   ├── Groups  /devices/groups                 D-05   + group editor D-06
│   └── Add / discover  /devices/add            D-07   (IR learn, BLE scan, RF bridge)
├── Scenes  /scenes                           SC-01
│   ├── Scene editor  /scenes/:id/edit          SC-02
│   └── Capture current room → editor           SC-02
├── Routines  /routines                       RT-01
│   ├── Routine editor  /routines/:id/edit      RT-02
│   ├── History  /routines/history              RT-03
│   └── Overrides (skip, pause)                 RT-04
├── Climate  /climate                         EN-01
├── More  /more                               MO-01
│   ├── Room editor  /room/edit               R-01    (PIN)
│   │   └── Replace artwork wizard            R-02
│   ├── Customize  /customize                 CU-01
│   ├── Settings  /settings                   ST-*    (PIN)
│   │   ├── Display & sleep                   ST-01
│   │   ├── Network                           ST-02
│   │   ├── Access & PIN (users, sessions)    ST-03
│   │   ├── Remote access (Tailscale)         ST-04
│   │   ├── Updates                           ST-05
│   │   ├── Backups & restore                 ST-06
│   │   ├── Power & battery                   ST-07
│   │   ├── Location, units & time            ST-08
│   │   └── About & licences                  ST-09
│   ├── Diagnostics  /diagnostics             DG-01   (PIN for actions)
│   │   ├── Command history                   DG-02
│   │   ├── Logs & errors                     DG-03
│   │   └── Hardware tests                    DG-04
│   └── Help                                  MO-02
├── First-run setup  /setup/*                 SU-01 … SU-06
└── System overlays (any screen)
    ├── Status strip, Simulation badge        G-01
    ├── Connection lost / reconnecting        G-02
    ├── Toasts (result, undo)                 G-03
    ├── Confirmation dialogs                  G-04
    ├── PIN prompt                            G-05
    ├── On-screen keyboard / number pad       G-06  (kiosk only)
    └── Power states: dimmed, ambient, asleep, wake shield, battery alerts  PW-01 … PW-08
```

Screen IDs match `SCREEN_INVENTORY.md`. Routes are the proposed Phase 4 router paths; the kiosk hides the URL bar.

## 4. Content model

| Object | Key fields | Lives in | Shown on |
|---|---|---|---|
| Device (light) | id (L-01…), name, type, transport, capabilities, state (per attribute: requested, value, confidence, source), adapter mode (simulated or physical), health | Device registry | Home (hotspot, list), Devices, sheets, Diagnostics |
| Group | name, members, icon | Groups | Devices, scene editor, Home list |
| Scene | name, icon/gradient, favourite, actions per device, fade | Scenes | Home tiles, Scenes, routines |
| Routine | name, enabled, trigger, conditions, actions, options, next run | Routines | Routines, Home "next up" widget |
| Room layout | artwork variants, focal point, per-light hotspot and overlays, version | Room editor | Home, editor |
| Sensor reading | temperature, humidity, time, source, confidence | Climate | Status strip, Home, Climate, routine conditions |
| Command record | time, origin (panel, phone, scene, routine, master power), target, action, result, confidence | History | Diagnostics, device info, routine history |
| User and session | name, role, PIN hash, devices | Access | Settings |
| System status | adapters, health, clock validity, network, power source | System | Status strip, Diagnostics |

## 5. Global elements

| Element | Where | Contents |
|---|---|---|
| Status strip (panel/desktop) | Top of every screen | Screen title; SIMULATION chip when any device is simulated; temperature; humidity; Wi-Fi; battery (future); time (shows `--:--` when the clock is invalid) |
| Phone header | Top of each tab | Title, SIM chip, one primary action |
| Connection banner | Below the status strip | "Reconnecting to ROOM OS…" and disabled controls when the client loses the server |
| Alerts | Banner in the relevant screen; badge on the "More" item | Clock not synchronised, adapter faults, low battery (future) |
| Toasts | Bottom centre | Command results, undo |

## 6. Access levels `[PROPOSED; Q-11]`

| Level | Can do | Needs |
|---|---|---|
| Room (anyone at the panel) | Control lights, activate scenes, skip or pause routines, view climate | Nothing |
| Owner | Everything: edit scenes and routines, devices, room editor, settings, remote access | Owner PIN on the panel; session login on phone/desktop |
| Remote (phone over VPN) | Same as owner after login | Tailscale + login (Phase 6/9) |

Scene and routine **editing** asks for the PIN on the panel the first time in a session, then stays unlocked for 5 minutes of activity. `[PROPOSED]`

## 7. Labels and wording

- Plain words, sentence case: "Devices", "Scenes", "Routines", "Climate", "More".
- Device names are the owner's (Q-09); until then: Ceiling 1–4, LED Strip, Accent A, Accent B.
- State words are fixed: **Confirmed, Assumed, Unknown, Offline, Simulated, Pending**.
- Never claim certainty the system does not have ("Light is on" only when confirmed; otherwise "On (assumed)").

## 8. Requirement coverage

| Directive area | Screens |
|---|---|
| Home (visualization, time/date, weather, temperature/humidity, master power, quick scenes, device status, widgets) | H-01, H-02, CU-01 |
| Devices (all 7, controls, groups, discovery, connection and confidence) | D-01 … D-07 |
| Scenes (library, create, edit, favourites, device config) | SC-01, SC-02 |
| Routines (schedule, recurrence, conditions, motion and temperature triggers, history, overrides) | RT-01 … RT-04 |
| Environment | EN-01 |
| Room editor | R-01, R-02 |
| Customization | CU-01 |
| System settings | ST-01 … ST-09 |
| Diagnostics | DG-01 … DG-04 |
| Initial setup | SU-01 … SU-06 |
| Sleep and ambient states | PW-01 … PW-08 |
