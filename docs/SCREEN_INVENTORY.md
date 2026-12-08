# ROOM OS — Screen Inventory

| | |
|---|---|
| Document version | 1.0 (Phase 3B) |
| Status | **PROPOSED, pending owner approval** |
| Related | `INFORMATION_ARCHITECTURE.md` (structure and routes), `COMPONENT_SPECIFICATION.md`, `design/previews/README.md` |
| Last updated | 2026-12-07 |

Wireframe codes: **P-** panel (7-inch), **M-** iPhone, **D-** desktop, **S-** power states, **V-** visualization studies. "—" means not wireframed in Phase 3B; the screen follows the patterns of the listed sibling. **Build** is the phase in which the screen is first built (4 = prototype with simulator; later phases add real data).

Every screen must define five states (`DESIGN_DIRECTION.md` §6.5): **loading** (layout-matching skeleton), **empty**, **error**, **offline** (client lost the server) and **partial** (some devices offline).

As built in Phase 4 (M9): **loading** is the boot screen ("ROOM OS · Starting…"), "Loading…" in lists that fetch on open, and a static bar while a screen downloads on first visit (skeletons were not needed: the simulator answers in milliseconds; revisit with Phase 5 timings). **Offline** is one app-wide banner (`LinkBanner`: last known state with its time, Try again, requests refused with "Not connected to ROOM OS, so nothing was sent.", a full reload on reconnect) rather than per-screen variants. **Error** is per list where a request can fail (climate history, routine history, Diagnostics log), the boot error with Try again, and a route-level "This screen could not be opened" with Reload and Go to Home. **Partial** is per device (offline cards, sheets and hub outages).

---

## 1. Home

| ID | Screen | Purpose and key content | Empty / special states | Wireframes | Build |
|---|---|---|---|---|---|
| H-01 | Home | Room image with live overlays and hotspots; greeting, date, time (status strip); weather; temperature and humidity; 4 quick scenes; master power with "n of 7 on · n offline"; room summary ("4 on · 2 assumed · 1 unknown"); List and Day/Night toggles; customizable widgets | No artwork → placeholder art with tag; all devices offline → banner and list view; clock invalid → `--:--` and banner | P-01, P-17, M-01, D-01 | 4 |
| H-02 | Home · list view | Accessible alternative: same lights as rows with switches, grouped | — | — (see M-02) | 4 |
| H-03 | Hotspot cluster picker | Small popover listing the lights in a cluster with their states | — | (cluster in M-01, V-03) | 4 |

## 2. Devices

| ID | Screen | Purpose and key content | Special states | Wireframes | Build |
|---|---|---|---|---|---|
| D-01 | Devices | All 7 lights as cards (panel/desktop) or grouped rows (phone): icon, name, transport badge (RF/IR/BLE), state text, confidence chip, switch; filters (All, On, Groups, Attention); groups row; Discover and Add | Offline card dimmed; unknown card shows "Set state" | P-02, M-02, D-02 | 4 |
| D-02 | Device sheet | Capability-driven controls: power; brightness (slider, or stepper for step-only devices); colour (wheel and swatches for RGB, preset swatches for IR); colour temperature; effects; confidence chip; SIM chip; "Save as scene"; "Details" | Unsupported capabilities are hidden and listed in D-03; offline → controls disabled with reason | P-03 (BLE strip), M-03 (IR light), D-02 (detail panel) | 4 |
| D-03 | Device details | Identity (L-id, transport, adapter, simulated or physical), capabilities and "not supported" list, last command and result, recent history, health, room position | — | (D-02 panel shows part) | 4 |
| D-04 | Fix shown state | For one-way lights: set what the UI shows without sending a command ("It's actually off") | — | (link in M-03) | 4 |
| D-05 | Groups | List of groups with member counts and switches | No groups → "Create a group" | (groups row in P-02) | 4 |
| D-06 | Group editor | Name, icon, members | — | — | 5 |
| D-07 | Add / discover device | Choose method: IR learn (via RM4 Mini), BLE scan, RF bridge (not built), simulated device; then name, room position | Nothing found → guidance | — | 4 (simulated) / 7 (real) |

## 3. Scenes

| ID | Screen | Purpose and key content | Special states | Wireframes | Build |
|---|---|---|---|---|---|
| SC-01 | Scenes library | Tiles with gradients from the scene's colours; favourites; tabs (All, Favourites, Mine, Built-in); active scene glow; "New scene"; "Capture current room" | No custom scenes → explanation + Create | P-04, M-04 | 4 |
| SC-02 | Scene editor | Name; per-device include toggle and settings (only supported capabilities); fade time; live room preview; "Preview on lights" toggle; save/cancel; note on assumed state for IR/RF | Device offline → included but flagged | P-05 | 4 |

## 4. Routines

| ID | Screen | Purpose and key content | Special states | Wireframes | Build |
|---|---|---|---|---|---|
| RT-01 | Routines | List with trigger summary, status chip (Active, Paused · clock, Needs sensor), switch; "Next up" card; Override card (Skip tonight, Pause all 1 h); tabs (Routines, History, Overrides) | **Invalid clock banner** pauses time-based routines; sensor routines marked "Needs sensor" | P-06, M-05 | 4 (sim) / 5 |
| RT-02 | Routine editor | Four blocks: **When** (time with weekdays, sunset/sunrise if location set, sensor trigger such as temperature or future motion), **Only if** (conditions), **Then** (scene or actions, waits), **Options** (respect manual changes, catch up if missed ≤ 10 min, never run with an invalid clock: locked on); Test run (simulated); Save; Delete | Trigger needing a missing sensor → "Future" tag, disabled | P-07 | 4 (sim) / 5 |
| RT-03 | Routine history | Runs with time, trigger, result (ran, skipped and why, failed), commands sent | No runs → empty state | — | 5 |
| RT-04 | Overrides | Active overrides with expiry and "Resume now" | — | (card in P-06) | 5 |

## 5. Climate, assistant, music and More

| ID | Screen | Purpose and key content | Special states | Wireframes | Build |
|---|---|---|---|---|---|
| EN-01 | Climate | Temperature and humidity (large), comfort range, 24 h / 7 d / 30 d chart, source card (HTS2 via RM4 Mini, simulated, NEEDS-TEST), future sensors list | Sensor offline → last value with age; no history yet → empty chart text | P-10 | 4 (sim) / 7 |
| AI-01 | Assistant | Conversation; suggestions; **proposed-action card** listing each change with its expected confidence, then Run / Save as scene / Cancel; feedback buttons; "What it can do" card; voice marked Future | Off by default → explanation and enable (owner); provider offline → "Assistant unavailable; lights still work" | P-08 | 4 (sim, rule-based) / 9 |
| MU-01 | Music sync | Source (microphone, device's own music mode, line-in future); live level meter; sensitivity; effect (Pulse, Colour cycle, Ambient, Strobe); per-light participation with honest limits (strip: beat-level, NEEDS-TEST; IR: slow changes only; RF ceiling: not supported); Start/Stop | No audio input → simulated signal labelled | P-09 | 4 (sim) / 9 |
| MO-01 | More | Menu: Assistant, Music sync, Climate (phone), Room editor, Customize, Settings, Diagnostics, Help; connection card (connected, Wi-Fi or remote, SIM) **Phase 4 (as built):** connection card, Climate on phones, Assistant, Music sync, Customize, Settings, Diagnostics; Room editor listed as not available yet (Blender model); Sleep now on the panel; Help in Phase 5. | — | M-06 | 4 |
| MO-02 | Help | Short how-tos: assumed state, fixing shown state, sleep and wake, remote access; links to the owner docs | — | — | 5 |

## 6. Room editor and customization

| ID | Screen | Purpose and key content | Special states | Wireframes | Build |
|---|---|---|---|---|---|
| R-01 | Room editor | Tool column (Move, Glow, Art, Hit, Day); canvas with safe area, hit areas and overlay handles; inspector (name, coordinates, nudge pad, overlay type, strength); Replace artwork; Save/Discard; placeholder warning | Unsaved changes indicator; validation errors block save | P-11 | 4 (on hold: waits for the owner's Blender room model) |
| R-02 | Replace artwork wizard | Choose files → validate → server re-encode (metadata stripped) → preview with current hotspots → confirm | Aspect or framing change → positions flagged for review | — | 4 (local; on hold: waits for the Blender model) / 5 (upload) |
| CU-01 | Customize | Accent (curated set), theme, motion (Full/Reduced/Off), Home widgets (toggle and reorder), accessibility (larger text, hotspot labels, high-contrast outlines), units and clock format. **Phase 4 (as built):** accent, motion (with System), larger text, high-contrast outlines, light markers, greeting, one Home widget slot, chosen and ordered Home scenes (up to 4), room-view preferences, units and clock (whole room), reset with confirmation; no theme switch until a light theme exists (CUS-02) | — | P-12 | 4 |

## 7. Settings (owner PIN)

| ID | Screen | Purpose and key content | Wireframes | Build |
|---|---|---|---|---|
| ST-01 | Display & sleep | Brightness; night dimming schedule; sleep after (wall: 2 min default; battery: 30 s, future); ambient clock before sleep; wake-shield explanation (always on); Sleep now; NEEDS-TEST note **Phase 4 (as built):** all of it, with the browser shade standing in for the backlight; "Simulate panel sleep on this screen" review aid. | P-13 | 4 (UI) / 6 (real) |
| ST-02 | Network | Wi-Fi status and signal, IP and hostname (`roomos.local`), Ethernet if used; no credentials shown | — | 6 |
| ST-03 | Access & PIN | Owner PIN change, users and roles, signed-in sessions with revoke | — | 5 |
| ST-04 | Remote access | Tailscale status (connected, device name), how to connect an iPhone, Funnel shown as **disabled** and not offered | — | 9 |
| ST-05 | Updates | Current version, channel, check, install, rollback to previous; changelog | — | 6 |
| ST-06 | Backups & restore | Last backup, create now, download (owner), restore from file; room package export | — | 6 |
| ST-07 | Power & battery | Power source, battery (future: %, runtime, health), battery saver thresholds | (S-06 to S-08) | 9 |
| ST-08 | Location, units & time | Coarse location for sunrise/sunset (stored on Pi only), °F/°C, 12/24 h, time zone, time sync status, RTC status | — | 5 |
| ST-09 | About & licences | Version, open-source licences, device IDs; no personal data | — | 5 |

## 8. Diagnostics

| ID | Screen | Purpose and key content | Wireframes | Build |
|---|---|---|---|---|
| DG-01 | Diagnostics overview | SoC temperature, CPU, memory, uptime and clock state; adapters table with **SIMULATED/PHYSICAL** mode and health; latest commands; errors summary; connectivity (Wi-Fi, Bluetooth, remote access); hardware tests entry **Phase 4 (as built):** system, adapters and hubs, lights, recent activity, hardware tests ("none yet") and simulator controls; no Pi temperature, CPU or memory values are invented. | P-14 | 4 (sim) / 6 |
| DG-02 | Command history | Filterable log: time, origin, target, action, result, confidence | — | 5 |
| DG-03 | Logs & errors | Error list with plain-language text and technical detail; export (owner) | — | 5 |
| DG-04 | Hardware tests | Guided tests (IR coverage, BLE reliability, touch-wake) with recorded results; "none yet" state; every result marked physical or simulated | — | 6/7 |

## 9. First-run setup (kiosk and phone)

| ID | Step | Content | Wireframes | Build |
|---|---|---|---|---|
| SU-01 | Welcome | Choose **Start in simulation** (recommended) or **Connect real devices**; Restore backup **Phase 4 (as built):** Start in simulation, Restore from a file, and (simulation only) Skip with the demo setup; real devices named as later work. | P-15 | 4 |
| SU-02 | Owner & PIN | Name (on-screen keyboard), 6-digit PIN (large number pad) **Phase 4 (as built):** room name and an owner PIN of 4–8 digits chosen twice on the number pad (the directive allows 4–8; the owner's name is not asked because nothing uses it). | P-16 | 4 |
| SU-03 | Network guidance | Wi-Fi status; how phones reach ROOM OS (same Wi-Fi now, Tailscale later); no passwords displayed | — | 6 |
| SU-04 | Devices | Simulated set of 7 created automatically, or discovery per transport **Phase 4 (as built):** the seven simulated lights listed with transport and Simulated tag. | — | 4 / 7 |
| SU-05 | Room | Use placeholder art or import artwork; place hotspots (opens R-01) **Phase 4 (as built):** explains the placeholder room art; hotspot placement waits for the room editor (Blender model). | — | 4 |
| SU-06 | Done | Summary of simulated vs physical devices; go to Home **Phase 4 (as built):** summary (room, 7 simulated · 0 real, units, screen) and Finish setup; a units/sleep step was added before the lights. | — | 4 |

## 10. Global overlays and power states

| ID | Screen | Content | Wireframes | Build |
|---|---|---|---|---|
| G-01 | Status strip / Simulation badge | See `INFORMATION_ARCHITECTURE.md` §5 | all | 4 |
| G-02 | Reconnecting | Banner; controls disabled; resync on reconnect | — | 4 |
| G-03 | Toasts | Result, undo (5 s) | S-07 | 4 |
| G-04 | Confirmation dialog | Multi-device, destructive, routine-changing actions | S-08 pattern | 4 |
| G-05 | PIN prompt | Number pad, 5 failed attempts → 60 s lockout | — | 4 |
| G-06 | On-screen keyboard / number pad | Kiosk only, docked bottom | P-16 | 4 |
| PW-01 | Normal | Active use | S-01 | 4 (UI) / 6 |
| PW-02 | Dimmed | Backlight lowered after idle; wake-shield armed **Phase 4 (as built):** built (simulated shade). | S-02 | 4 / 6 |
| PW-03 | Ambient clock (optional) | Dim clock, no controls **Phase 4 (as built):** built. | S-03 | 4 / 6 |
| PW-04 | Asleep | Backlight off; services continue | S-04 | 6 |
| PW-05 | Wake transition | First touch swallowed; fade-in **Phase 4 (as built):** built: shield lifts 300 ms after the finger is up and ≥ 450 ms after the wake. | S-05 | 4 / 6 |
| PW-06 | Low battery (future) | Banner, saver profile | S-06 | 9 |
| PW-07 | Charging (future) | Toast, normal timers | S-07 | 9 |
| PW-08 | Critical battery (future) | Safe-shutdown countdown dialog | S-08 | 9 |

## 11. Count

| Area | Screens |
|---|---|
| Home | 3 |
| Devices | 7 |
| Scenes | 2 |
| Routines | 4 |
| Climate, assistant, music, More | 5 |
| Room editor, customization | 3 |
| Settings | 9 |
| Diagnostics | 4 |
| Setup | 6 |
| Global overlays | 6 |
| Power states | 8 |
| **Total** | **57** (36 wireframed views covering 25 distinct screens and states) |
