# ROOM OS — prototype screenshots (UI refinement)

Captured from the working prototype by `npm run screenshots` (in `frontend/`). Every image shows **placeholder artwork and simulated devices**: nothing here is the real bedroom, real hardware or a measurement on the Raspberry Pi. The time is fixed at 19:42 so the set is repeatable. Touchscreen images are at the kiosk scale (1280 × 720 physical pixels for the main set).

These are still pictures. The interactive prototype is reviewed through the private preview or the local development server (`frontend/README.md`).

## Touchscreen 1280 × 720 (kiosk scale 1.25)

### Home: the room view dominates; master power and one row per light (brightness slider with its percentage, power switch); temperature and humidity in the top bar

![Home: the room view dominates; master power and one row per light (brightness slider with its percentage, power switch); temperature and humidity in the top bar](panel-01-home.png)

### Tapping a light opens its full controls: an RF ceiling light with a stepped brightness slider (10 levels, assumed state) and white presets

![Tapping a light opens its full controls: an RF ceiling light with a stepped brightness slider (10 levels, assumed state) and white presets](panel-02-home-light-rf.png)

### Tapping the bed strip in the room opens its controls: continuous brightness, colour and white (confirmed state)

![Tapping the bed strip in the room opens its controls: continuous brightness, colour and white (confirmed state)](panel-03-home-light-ble.png)

### Devices: all seven simulated lights with transport, confidence and SIM tags; groups and master power

![Devices: all seven simulated lights with transport, confidence and SIM tags; groups and master power](panel-04-devices.png)

### A one-way IR light: assumed state, five-level brightness slider and the remote’s preset colours

![A one-way IR light: assumed state, five-level brightness slider and the remote’s preset colours](panel-05-device-sheet-ir.png)

### Scenes (now only here, not on Home): run at once with Undo, favourites, edit and capture

![Scenes (now only here, not on Home): run at once with Undo, favourites, edit and capture](panel-06-scenes.png)

### Scene editor: per-light settings and a no-send room preview

![Scene editor: per-light settings and a no-send room preview](panel-07-scene-editor.png)

### Routines: next run, status, test run and pause

![Routines: next run, status, test run and pause](panel-08-routines.png)

### Routine editor: when, only if, then, options

![Routine editor: when, only if, then, options](panel-09-routine-editor.png)

### Climate: simulated temperature and humidity, comfort ranges and 24 h history

![Climate: simulated temperature and humidity, comfort ranges and 24 h history](panel-10-climate.png)

### Settings › General (no PIN): display and sleep, room and time, units, about

![Settings › General (no PIN): display and sleep, room and time, units, about](panel-11-settings.png)

### Settings › Appearance: accent, motion, text size, contrast and room view

![Settings › Appearance: accent, motion, text size, contrast and room view](panel-12-settings-appearance.png)

### Settings › Diagnostics: system, hubs, lights, activity and labelled simulator controls

![Settings › Diagnostics: system, hubs, lights, activity and labelled simulator controls](panel-13-settings-diagnostics.png)

### Simulated RF bridge outage on Home: the four ceiling lights say Offline and their sliders are disabled

![Simulated RF bridge outage on Home: the four ceiling lights say Offline and their sliders are disabled](panel-14-fault.png)

### Link to ROOM OS lost: last known state, requests refused, Try again

![Link to ROOM OS lost: last known state, requests refused, Try again](panel-15-link-lost.png)

### Screen sleep: ambient clock after two minutes idle (the next touch only wakes)

![Screen sleep: ambient clock after two minutes idle (the next touch only wakes)](panel-16-ambient.png)

## Touchscreen fallback 1280 × 720 at scale 1.5 (853 × 480)

### Home at the compact fallback scale (icon-only navigation, 50 px = 9 mm rows)

![Home at the compact fallback scale (icon-only navigation, 50 px = 9 mm rows)](compact-01-home.png)

### Devices at the compact fallback scale

![Devices at the compact fallback scale](compact-02-devices.png)

## iPhone portrait (390 × 844)

### Home on an iPhone: room, climate, master power and light rows

![Home on an iPhone: room, climate, master power and light rows](phone-01-home.png)

### Light controls on an iPhone

![Light controls on an iPhone](phone-02-home-light.png)

### Devices on an iPhone

![Devices on an iPhone](phone-03-devices.png)

### Scenes on an iPhone

![Scenes on an iPhone](phone-04-scenes.png)

### Routines on an iPhone

![Routines on an iPhone](phone-05-routines.png)

### Climate on an iPhone (from the climate chip on Home)

![Climate on an iPhone (from the climate chip on Home)](phone-06-climate.png)

### Settings on an iPhone

![Settings on an iPhone](phone-07-settings.png)

## iPhone landscape (844 × 390)

### Home on an iPhone in landscape

![Home on an iPhone in landscape](phone-landscape-01-home.png)

## Tablet portrait (820 × 1180)

### Home on a tablet in portrait

![Home on a tablet in portrait](tablet-01-home.png)

## Desktop (1440 × 900)

### Home on a desktop browser

![Home on a desktop browser](desktop-01-home.png)

### Devices on a desktop browser

![Devices on a desktop browser](desktop-02-devices.png)

### Routine editor on a desktop browser

![Routine editor on a desktop browser](desktop-03-routine-editor.png)
