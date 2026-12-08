# ROOM OS — Phase 3B wireframe previews

Static renders of the HTML wireframes in [`../wireframes/`](../wireframes/). Every image uses **placeholder artwork and placeholder data**; nothing here is the final bedroom artwork or a hardware result. Regenerate with the commands in [`../README.md`](../README.md).

**Superseded in part (2026-12-08):** P-08 (AI assistant) and P-09 (music sync) show features the owner later removed from ROOM OS permanently, and the Home boards show an assistant button that no longer exists. They are kept as the record of the approved Phase 3B design. The current prototype's screens are in [`prototype/`](prototype/README.md).

Panel previews are exactly 1280 × 720, the native resolution of the 7-inch Touch Display 2 in landscape, so they show what the panel would display at kiosk scale 1.25 (P-17 shows scale 1.5).

## Touchscreen panel (1280 × 720, the real Touch Display 2 resolution)

### P-01 — Home dashboard · night · mixed states

![P-01 Home dashboard · night · mixed states](panel-01-home.png)

### P-02 — Devices · all seven lights · groups · discovery

![P-02 Devices · all seven lights · groups · discovery](panel-02-devices.png)

### P-03 — Device control sheet · LED strip (BLE, RGB) · opened from a hotspot or card

![P-03 Device control sheet · LED strip (BLE, RGB) · opened from a hotspot or card](panel-03-device-sheet.png)

### P-04 — Scenes library · favourites · one-tap activation

![P-04 Scenes library · favourites · one-tap activation](panel-04-scenes.png)

### P-05 — Scene editor · per-device settings · live preview

![P-05 Scene editor · per-device settings · live preview](panel-05-scene-editor.png)

### P-06 — Routines · next run · invalid-clock safety banner · history tab

![P-06 Routines · next run · invalid-clock safety banner · history tab](panel-06-routines.png)

### P-07 — Routine editor · When / Only if / Then / Options

![P-07 Routine editor · When / Only if / Then / Options](panel-07-routine-editor.png)

### P-08 — AI assistant · validated actions with confirmation · optional, off by default (removed 2026-12-08)

![P-08 AI assistant · validated actions with confirmation · optional, off by default](panel-08-assistant.png)

### P-09 — Music sync · capability-aware participation · honest limitations (removed 2026-12-08)

![P-09 Music sync · capability-aware participation · honest limitations](panel-09-music.png)

### P-10 — Environment · temperature & humidity · history · future sensors

![P-10 Environment · temperature & humidity · history · future sensors](panel-10-environment.png)

### P-11 — Room editor · drag hotspots · overlay handles · safe area · replace artwork

![P-11 Room editor · drag hotspots · overlay handles · safe area · replace artwork](panel-11-room-editor.png)

### P-12 — Customization · accent · home widgets · motion · accessibility

![P-12 Customization · accent · home widgets · motion · accessibility](panel-12-customization.png)

### P-13 — System settings · Display & sleep · wall vs battery timers · wake-shield

![P-13 System settings · Display & sleep · wall vs battery timers · wake-shield](panel-13-settings-display.png)

### P-14 — Diagnostics · Pi health · adapters simulated vs physical · command history · errors

![P-14 Diagnostics · Pi health · adapters simulated vs physical · command history · errors](panel-14-diagnostics.png)

### P-15 — First launch · welcome · simulation mode choice

![P-15 First launch · welcome · simulation mode choice](panel-15-setup-welcome.png)

### P-16 — First launch · owner PIN with on-screen keyboard

![P-16 First launch · owner PIN with on-screen keyboard](panel-16-setup-account.png)

### P-17 — Home at kiosk scale 1.5 (853 × 480 CSS) — fallback if 1.25 feels too small

![P-17 Home at kiosk scale 1.5 (853 × 480 CSS) — fallback if 1.25 feels too small](panel-17-home-scale150.png)

## Sleep, wake and power states (panel)

### S-01 — Normal · active use · full brightness (70% default)

![S-01 Normal · active use · full brightness (70% default)](power-01-normal.png)

### S-02 — Dimmed · after 90 s idle · backlight lowered, UI unchanged

![S-02 Dimmed · after 90 s idle · backlight lowered, UI unchanged](power-02-dimmed.png)

### S-03 — Ambient clock (optional) · before full sleep · no controls

![S-03 Ambient clock (optional) · before full sleep · no controls](power-03-ambient.png)

### S-04 — Asleep · backlight off · everything else keeps running

![S-04 Asleep · backlight off · everything else keeps running](power-04-asleep.png)

### S-05 — Wake transition · first touch is swallowed by the wake-shield

![S-05 Wake transition · first touch is swallowed by the wake-shield](power-05-wake.png)

### S-06 — Low battery · future battery feature · saver profile

![S-06 Low battery · future battery feature · saver profile](power-06-low-battery.png)

### S-07 — Charging · wall power restored · normal timers return

![S-07 Charging · wall power restored · normal timers return](power-07-charging.png)

### S-08 — Critical battery · safe shutdown countdown

![S-08 Critical battery · safe shutdown countdown](power-08-critical.png)

## iPhone (390 × 844 CSS, rendered @2×)

### M-01 — iPhone · Home · room card with clustered ceiling hotspots

![M-01 iPhone · Home · room card with clustered ceiling hotspots](phone-01-home.png)

### M-02 — iPhone · Devices · grouped list with confidence chips

![M-02 iPhone · Devices · grouped list with confidence chips](phone-02-devices.png)

### M-03 — iPhone · IR light sheet · fixed remote colours · step-only brightness

![M-03 iPhone · IR light sheet · fixed remote colours · step-only brightness](phone-03-device-sheet.png)

### M-04 — iPhone · Scenes

![M-04 iPhone · Scenes](phone-04-scenes.png)

### M-05 — iPhone · Routines · invalid-clock banner

![M-05 iPhone · Routines · invalid-clock banner](phone-05-routines.png)

### M-06 — iPhone · More · connection status

![M-06 iPhone · More · connection status](phone-06-more.png)

## Desktop (1440 × 900)

### D-01 — Desktop · Home · hero room, scenes, light list

![D-01 Desktop · Home · hero room, scenes, light list](desktop-01-home.png)

### D-02 — Desktop · Devices · capability table + detail panel

![D-02 Desktop · Devices · capability table + detail panel](desktop-02-devices.png)

## Hybrid room visualization

### V-01 — Hybrid visualization · independent layers composited at runtime

![V-01 Hybrid visualization · independent layers composited at runtime](viz-01-layers.png)

### V-02 — Lighting-state study · same background, different overlay data

![V-02 Lighting-state study · same background, different overlay data](viz-02-states.png)

### V-03 — Responsive crop · one 3:2 artwork in panel, phone and desktop containers · safe area

![V-03 Responsive crop · one 3:2 artwork in panel, phone and desktop containers · safe area](viz-03-responsive.png)
