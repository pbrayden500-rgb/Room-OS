# ROOM OS — Power Management and Sleep UI

| | |
|---|---|
| Document version | 1.0 (Phase 3B) |
| Status | **PROPOSED, pending owner approval.** All display behaviour is `[NEEDS-TEST]` on the Pi and Touch Display 2 (Phase 6). Battery states are a **future** feature; no battery purchase is approved |
| Related | `SYSTEM_ARCHITECTURE.md` §8–10, `RASPBERRY_PI_DEPLOYMENT_PLAN.md` §5 and §7, `PRODUCT_REQUIREMENTS.md` DSP-01…09, PWR-01…07 |
| Wireframes | `design/previews/power-01-normal.png` … `power-08-critical.png`, `panel-13-settings-display.png` |
| Last updated | 2026-12-09 (UI refinement note) |

> **UI refinement (2026-12-09, awaiting owner review; record `docs/phases/PHASE-05-UI-REFINEMENT.md`).** **Battery UI is deferred**: no battery chip in the status area, no battery settings row and no battery simulator controls. Screen sleep, the wake shield, the ambient clock and **Sleep now** are unchanged. **Restart** and **Shut down** have no UI for now (deferred administrative features).

---

## 1. Goals

1. The screen goes dark when nobody is using it, and wakes instantly on touch.
2. **The touch that wakes the screen never triggers a command** (DSP-04).
3. Lights, routines, phone/desktop access, Bluetooth and sensors keep running while the screen sleeps (DSP-08).
4. Behaviour is identical whether the screen is dimmed, showing the ambient clock or fully off: first touch = wake only.
5. Battery-ready from day one in software, without any battery hardware (PWR-07).

## 2. Display states

```mermaid
stateDiagram-v2
  [*] --> Active
  Active --> Dimmed: idle ≥ dim timer
  Dimmed --> Ambient: idle ≥ sleep timer and ambient clock on
  Dimmed --> Asleep: idle ≥ sleep timer and ambient clock off
  Ambient --> Asleep: ambient period ends
  Active --> Asleep: "Sleep now"
  Dimmed --> Waking: touch
  Ambient --> Waking: touch
  Asleep --> Waking: touch
  Waking --> Active: fade done and finger lifted + grace
```

| State | Backlight | UI | Touch | Wireframe |
|---|---|---|---|---|
| **Active** | User brightness (default 70 %), or night level when night dimming applies | Normal | Normal | S-01 |
| **Dimmed** | 20 % (configurable) | Unchanged | **Wake-shield armed**: first touch restores brightness only | S-02 |
| **Ambient** (optional) | 5–10 % | Pure-black ambient clock, date, temperature, "n lights on"; no controls; shifts a few px per minute | Wake-shield | S-03 |
| **Asleep** | Off (`bl_power`) or 0 % | Page kept alive, rendering paused where possible | Wake-shield; hardware wake fallback | S-04 |
| **Waking** | Fading to Active level over 450 ms | UI fades in | Shield stays until the finger lifts + 300 ms, and never less than 450 ms | S-05 |

Proposed default timers (DSP-02):

| Timer | Wall power | Battery (future) |
|---|---|---|
| Dim after | 90 s | 15 s |
| Sleep after (from last touch) | **2 min** | **30 s** |
| Ambient clock duration before full sleep | 1 min (if enabled) | Off |

The settings screen (ST-01) exposes "Sleep after" for each power source, night dimming, ambient clock on/off and brightness; the dim timer is derived (75 % of the sleep timer) `[PROPOSED]`.

## 3. What resets the idle timer

- Any touch on the panel (including touches that only wake it).
- On-screen keyboard input.
- **Not** commands from phones or routines; a phone turning on a light should not wake the panel. `[PROPOSED]`
- Optional later: a motion sensor may wake the panel to Dimmed (never straight to Active) (Phase 9).

## 4. Wake-shield specification

| Rule | Value |
|---|---|
| Armed in | Dimmed, Ambient, Asleep |
| Layer | Full-screen, transparent, `--z-wake-shield` (above dialogs and toasts) |
| Captures | `pointerdown`, `touchstart`, `mousedown`, `click`, `contextmenu` on the capture phase; `preventDefault` and `stopPropagation` |
| On first capture | Calls `wake` (backend restores the backlight); UI fades in over `--dur-wake` (450 ms); a soft ring appears under the finger to confirm |
| Lifted when | The finger has lifted **and** 300 ms have passed **and** the fade has finished (≥ 450 ms) `[PROPOSED; tune on hardware]` |
| Multi-touch | All pointers during the shield period are swallowed |
| Hardware fallback | If the UI does not respond within 1 s, the backend's `evdev` listener wakes the backlight; the UI still discards the first touch it receives after wake |
| Never | Never forwards the waking touch to a control, even if the screen was only dimmed |

Why the shield applies to Dimmed too: the dimmed UI is visible and tempting to tap, but a half-awake tap aimed at the screen should not send a command. An option "Allow direct taps while dimmed" may be offered later, off by default. `[PROPOSED; Q-28]`

## 5. Night dimming

- Schedule (default 22:00–07:00) or sunset/sunrise if a location is set (Q-12).
- During the schedule, Active brightness uses the night level (default 30 %) and Dimmed uses 10 %.
- The ambient clock uses the warmest text colour at ≥ 3 : 1 against black `[NEEDS-TEST at night]`.

## 6. Battery states (future, PWR-01…06)

Shown only when a power provider reports a battery. Today the `wall` provider reports none, so these UI states are reachable only through the `simulated_battery` provider in development.

| State | Trigger | UI | Wireframe |
|---|---|---|---|
| On battery | Source changes to battery | Status strip battery icon and %; battery timers apply; toast "Running on battery" | — |
| Low | ≤ 20 % (configurable) | Warn banner on Home with runtime estimate; battery saver on (brightness 40 %, sleep 30 s, reduced polling) | S-06 |
| Charging | Wall power returns | Toast "Wall power restored · charging · n %"; normal timers | S-07 |
| Critical | ≤ 5 % (configurable; set after measuring the real UPS) | Dialog with 60 s countdown to safe shutdown; Hide; Shut down now; plugging in cancels | S-08 |

Thresholds are placeholders until a certified UPS board is approved and measured (U-13, U-14). The UI never claims battery runtime without a provider that reports it.

## 7. Clock validity (affects routines and the status strip)

The Pi 5 keeps time through power loss only with the optional RTC battery `[REPORTED]`. Without internet and without the RTC battery, the system time after a power cut can be wrong.

| Situation | Status strip | Routines | Other |
|---|---|---|---|
| Clock valid (NTP synced, or RTC valid) | Time | Normal | — |
| Clock **not trusted** (no NTP since boot and no valid RTC) | `--:--` with warn colour | Time-based and sun-based routines **paused** (always; not configurable); sensor and manual triggers run | Routines screen banner "Clock not synchronised" with **Set time** (owner PIN) |
| Clock jumps (e.g. NTP corrects by > 2 min) | — | No retroactive firing of skipped runs beyond the 10 min catch-up window; no double firing | Logged in Diagnostics |

Manual "Set time" marks the clock as trusted until the next reboot. This replaces the earlier "configurable" wording in `SYSTEM_ARCHITECTURE.md` §10 and `RASPBERRY_PI_DEPLOYMENT_PLAN.md` §7.

## 8. What keeps running while asleep

Backend service, adapters and command queues, routine engine, WebSocket server for phones and desktops, BLE connections, sensor polling, logging. Chromium stays open on the kiosk; the page is not reloaded on wake.

## 9. Verification plan (Phase 6, hardware)

| Test | Pass criteria |
|---|---|
| Backlight control path | Brightness and off work from the backend; path recorded (U-08) |
| Touch while backlight is off | Touch events still arrive; else use backlight 0 % instead of panel power-off |
| Wake-shield | 50 of 50 wakes from each of Dimmed, Ambient and Asleep with **no** command sent, verified in command history |
| Wake latency | Backlight on within 300 ms of touch `[TARGET]` |
| Services during sleep | Phone commands and a routine work while the panel sleeps |
| 8-hour overnight | No memory growth, no stuck states, ambient clock readable |
| Battery (Phase 9 only) | Simulated provider passes all battery UI tests; real board tested separately after approval |

## 10. Phase 4 prototype (as built, M8)

Built in the browser prototype (`frontend/src/power/`), simulated only:

- **Display states** Active, Dimmed, Ambient and Asleep with the timers in §2: sleep after 2 min on wall power and 30 s on battery (both settable in Settings → Display and sleep), dim at 75 % of the sleep time, ambient clock 1 min (not on battery). Idle sleep runs on the kiosk (`?kiosk=1`) and, as a review aid, wherever **Simulate panel sleep on this screen** is on. **Sleep now** (Settings, and More on the panel) works everywhere.
- **Wake-shield** exactly as §4: every pointer, mouse, touch, key, click, context-menu and wheel event is captured and cancelled on the window's capture phase; the shield lifts only after the finger (or key) is up for 300 ms and at least 450 ms after the wake. Dimmed is shielded too. Focus is moved off any control when the shield goes up. Verified by unit tests (taps, a second tap during the fade, a held finger, a key press) and an end-to-end test that taps exactly on **All lights → Off** while the ambient clock shows: no command is sent, then the next tap works.
- **Backlight**: the browser cannot set the panel backlight, so the prototype darkens the page relative to the owner's brightness (dimmed 20 % of 70 % → 71 % darker; asleep → black). On the Pi (Phase 6) the backend sets the real backlight instead and this shade is not used. Night dimming lowers Active to the night level only where idle sleep is simulated.
- **Ambient clock**: pure black, warm text (`--c-ambient-ink`), time (`--:--` while the clock is not set), date, temperature and lights on; shifts a few pixels each minute; animations pause while asleep or ambient.
- **Battery** (simulated provider only): toasts on switching to battery, at the low threshold (20 %) and when wall power returns; the status strip battery turns warn-coloured when low; the critical dialog (≤ 5 %) counts down 60 s, keeps counting when hidden, is cancelled by wall power, and ends in a logged **simulated** safe shutdown (nothing is powered off). Deviations, by decision: the low-battery warning is a toast and the status-strip colour instead of a Home banner (the panel Home has no room for one without scrolling), and the battery saver's 40 % brightness is not applied (battery hardware is a Phase 9 decision).

Not built in Phase 4: real backlight control, the backend `evdev` wake fallback and the motion-sensor wake (Phases 6 and 9).
