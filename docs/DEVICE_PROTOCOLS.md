# ROOM OS — Device Protocols and Integration Research

| | |
|---|---|
| Document version | 1.0 (initialization) |
| Status | Research and investigation plan. **No device has been tested by ROOM OS yet** |
| Last updated | 2026-12-07 |

Labels follow `CLAUDE.md` §4. Hardware facts come from `HARDWARE_INVENTORY.md`.

---

## 1. Summary

| Device(s) | Transport | Integration path | Feasibility today | Key unknowns |
|---|---|---|---|---|
| L-01, L-02 | Infrared (consumer IR, protocol unknown) | BroadLink RM4 Mini, learned codes | **High** `[REPORTED]` for BroadLink learning in general | Toggle or discrete power; code overlap between L-01 and L-02 |
| L-03 Govee H617A | BLE GATT | Direct BLE with `bleak`, using a community reverse-engineered protocol | **Medium** | Exact framing for H617A; segments; state read-back; connection exclusivity |
| L-04 to L-07 ceiling lights | Proprietary RF, probably 2.4 GHz | Unknown, staged investigation | **Unknown** | Everything about the radio protocol |
| HTS2 sensor | BroadLink local API | `python-broadlink` sensor read | **Medium–High** `[REPORTED]` | Firmware and local-API behaviour of the specific unit |

## 2. Infrared: L-01 and L-02 through the BroadLink RM4 Mini

### 2.1 What we know

- Both remotes emit IR, confirmed with an iPhone camera. `[USER-OBSERVED]`
- The RM4 Mini learns IR codes and replays them. `python-broadlink` provides local learning (`enter_learning` / `check_data`) and sending (`send_data`) for RM4-family devices. `[REPORTED]`
- IR is one-way: **no state feedback**. `[VERIFIED]`

### 2.2 Capture procedure (Phase 7)

1. Provision the RM4 Mini onto the home Wi-Fi (BroadLink app or `python-broadlink` setup), and make sure "Lock device" is **off** in the app. Give it a static DHCP reservation.
2. Use a ROOM OS developer tool (built in Phase 7, CLI or UI) to learn each button of each remote, one at a time.
3. Store each code with its device, button and type (discrete, toggle or step). Learn each button **2–3 times** and compare the captures for consistency.
4. Record the full button layout of each remote, with a photo kept privately or a written list.
5. Test each code from the expected blaster position: response rate over 20 sends, and the minimum reliable spacing between consecutive sends.

### 2.3 Investigating L-01 / L-02 command overlap

Generic IR LED controllers often share the same code set, so a "red" command meant for one light may also change the other. `[ASSUMPTION]`

**Tests**

1. Compare learned codes for the same function on both remotes (raw pulse timings and, if decodable, protocol, address and command).
2. Functional cross-test: point the white remote at L-02 and the black remote at L-01. Does each light respond to the other's remote?
3. Blaster test: send L-01's "ON" from the planned position and observe both lights.

**Outcomes and mitigations**

| Result | Mitigation |
|---|---|
| Codes differ | No action needed |
| Codes identical, lights far apart | Directional placement and shielding of the blaster; test reflections (IR bounces off white walls) |
| Codes identical, lights close together | (a) **IR satellite**: an ESP32 driving a small IR LED on a short lead placed right at one light's receiver, possibly shrouded (future hardware, not approved); (b) a second blaster near one light; (c) treat L-01 and L-02 as one group if that suits how the owner uses them |
| Codes partially overlap | Map overlap per function; expose only safe combinations |

### 2.4 Expected IR capabilities `[ASSUMPTION]`, to be confirmed by capture

| Capability | Likely form |
|---|---|
| Power | Separate ON/OFF buttons (best) or a single toggle (worse: state can drift) |
| Brightness | Up/down **steps**. "Absolute" brightness can be emulated by stepping from a known extreme, but slowly and only if the step count is reliable |
| Colour | **Preset colours only** (the buttons on the remote). No arbitrary RGB |
| White | Possibly a "W" button |
| Effects | FLASH, STROBE, FADE, SMOOTH or similar, if present on the remote |

### 2.5 IR coverage testing

Test from candidate blaster positions: the response rate for each light over 20 sends, at different room lighting levels and with people moving around. Record the best position. The blaster stays **outside** any opaque enclosure.

## 3. Bluetooth LE: L-03 Govee H617A

### 3.1 Research findings `[REPORTED]`

- The H617A is reported to be **Bluetooth-only** (no Wi-Fi), so Govee's LAN API and cloud API do not apply.
- No official Home Assistant integration supports it. A widely used community BLE light integration (`govee_ble_lights`) was reportedly removed from GitHub in early 2026.
- A Home Assistant community thread (2025) reports reverse-engineering the H617A with a working `bleak` script for power commands. That script writes to the commonly used Govee characteristic `00010203-0405-0607-0809-0a0b0c0d2b11`. The author hardcoded a checksum, and other users reported Bluetooth adapter errors when running it.
- Community notes on Govee BLE lights in general describe **20-byte packets** that start with `0x33`, a command-type byte (`0x01` power, `0x04` brightness, `0x05` colour), the payload, zero padding and a trailing XOR checksum. **These come from other Govee models.** One community notes page lists H617A power (`33 01 01` / `33 01 00`) and brightness (`33 04 xx`) prefixes.
- **No published source documents H617A segment control, effects or music mode.** One Homebridge plugin defines separate segment-related packet types without saying which models use them.

### 3.2 Integration plan

| Step | Phase | Notes |
|---|---|---|
| 1. Scan for and identify the device with `bleak` on the Pi | 7 | Record its advertisement data and GATT services and characteristics |
| 2. Power on/off with the reported packet format | 7 | Verify the checksum algorithm (XOR of bytes 0–18 is commonly reported) |
| 3. Brightness, then RGB | 7 | Confirm value ranges |
| 4. Status query and notifications | 7 | Determine whether state can be **confirmed** (feedback `partial`) |
| 5. Keep-alive / connection behaviour | 7 | Some implementations send periodic keep-alive packets `[REPORTED]`; measure disconnect behaviour |
| 6. Segments and effects | 7 (stretch) | Needs capture of the official Govee app's BLE traffic, e.g. an **iPhone Bluetooth log via Apple's developer logging profile** or an Android HCI snoop log. Analyse locally only |
| 7. Music mode | 9 | Prefer the strip's own music mode if it can be triggered; streaming colour updates over BLE has limited throughput `[ASSUMPTION]` |

### 3.3 Known constraints

- **Single connection:** if the Govee phone app is connected, ROOM OS may not be able to connect. `[ASSUMPTION]` The setup guide will tell the owner to close the app.
- **Range:** the Pi sits inside an enclosure. BLE range to the strip must be tested from the final enclosure position. `[NEEDS-TEST]`
- **Security:** Govee BLE commands are unauthenticated, so anyone nearby with the app can control the strip. This is an inherent limitation and can't be fixed in ROOM OS.

## 4. RF ceiling lights: L-04 to L-07 (largest unresolved challenge)

### 4.1 What we know

- All four are controlled by remotes that work through obstructions, so they use RF. `[USER-OBSERVED]`
- They are probably 2.4 GHz, based on the PCB antennas and markings such as "2.4G". `[ASSUMPTION]`
- Chips and protocols are unidentified. **No chip identity or datasheet is assumed.**
- The BroadLink RM4 Mini is IR-only and cannot help with these lights.
- Matching the radio frequency does **not** establish protocol compatibility.

### 4.2 Hypotheses

| ID | Hypothesis | Evidence for | How to test | If true |
|---|---|---|---|---|
| RF-H1 | The remote and light use **BLE advertisements** (the "BLE-adv lamp" family: LampSmart Pro, Zhi Jia, FanLamp Pro and similar apps) | L-06/L-07 have a **SETUP button with a wireless symbol**; this lamp family is common; Smart Life (a Wi-Fi/Tuya app) found nothing, which is consistent with a non-Tuya BLE device | Free: BLE scanner app on iPhone (e.g. Nordic **nRF Connect**) while pressing buttons, watching for new advertisements that appear only on button presses; later `btmon` on the Pi. Also try the candidate apps to see whether the lamp pairs | Pi Bluetooth or an ESP32 can emit the advertisements. Study the open-source `ha-ble-adv` codec work, check its licence before reusing anything, and implement our own adapter |
| RF-H2 | **nRF24-compatible / XN297-family GFSK** proprietary protocol | L-04 and L-06/L-07 have unmarked 16-pin ICs, **16 MHz crystals** and PCB antennas, the same anatomy as a published 2.4 GHz ceiling-lamp remote decoded with an nRF24L01+ (2-FSK, 250 kbps, 3-channel hopping) `[REPORTED]` | ESP32 + nRF24L01+ in "promiscuous" sniffing mode (Travis Goodspeed technique) across data rates and channels | Capture, decode and replay with nRF24L01+ (receive only for some XN297 framings, reportedly) or a matching transceiver |
| RF-H3 | **Another proprietary 2.4 GHz scheme** (e.g. a MiLight-style PL1167/LT89xx-family protocol, or other) | L-05's **24 MHz** crystal differs from the others | CC2500 or SDR capture; logic-analyser SPI sniffing if the remote has a separate radio chip | Device-specific driver if feasible |
| RF-H4 | Sub-GHz RF (315/433/868 MHz) | Nothing so far; "2.4G" markings argue against it | FCC ID lookup; RTL-SDR could check sub-GHz cheaply, but there is no reason to buy one yet | Different hardware path |

These are hypotheses, not findings. Each device may follow a different one.

### 4.3 Investigation order (follows the owner's directive §6)

| Step | Action | Cost | Hardware needed | Output |
|---|---|---|---|---|
| 1 | **Open-source research**: search for each remote marking (`GM-2.4G`, `ZT17K61224`, `YMS-12`, `YMT-TM12KEY`), any FCC ID, and the light models' packaging and manuals | $0 | None | Candidate protocols and apps |
| 2 | **Inspect the lights and remotes for FCC IDs or app QR codes** (owner task, no tools). An FCC ID's public test report often states the frequency range and modulation | $0 | None | Frequency and modulation evidence |
| 3 | **BLE advertisement check (RF-H1)**: nRF Connect on the iPhone, filter by strongest RSSI, press remote buttons and look for advertisement bursts that coincide with presses | $0 | iPhone | Confirms or rules out BLE-adv for each remote |
| 4 | **Candidate app trial**: install LampSmart Pro, Zhi Jia and FanLamp Pro (one at a time, reviewing their permissions) and try pairing with L-06/L-07 by power-cycling the lamp | $0 | iPhone | If it pairs, the lamp is BLE-adv controllable without opening anything |
| 5 | **Pi 5 Bluetooth discovery** (when the Pi arrives): `bluetoothctl scan on` and `btmon` capture during button presses | $0 | Pi 5 | Raw advertisement payloads (more complete than iOS shows) |
| 6 | **Low-cost radio kit** if steps 3–5 don't explain L-04/L-07: ESP32 + nRF24L01+ (RF-H2) | ≈ $15–30 | ESP32, nRF24L01+ | Captured packets or ruled-out GFSK framings |
| 7 | **Extended kit** if still unexplained: CC2500 module (RF-H3); logic analyser for SPI sniffing **only if** the remote has a separate radio IC | ≈ $10–25 | CC2500 / logic analyser | Further protocol evidence |
| 8 | **Driver development**: replay a captured command; then generate commands; then test addressing (light A doesn't respond to commands for light B) | — | Bridge hardware | Working `rf_bridge` adapter |
| 9 | **Fallback: electronic activation of spare remotes** | ≈ $10–30 per light + bridge | Spare remotes, ESP32, optocouplers | See §4.6 |
| — | **SDR capture** (HackRF-class) only with explicit approval, if everything above fails | ≈ $200–400 `[ASSUMPTION; prices not verified]` | SDR | Full-spectrum evidence |

The order is cheap-first and evidence-first. No purchase is recommended until steps 1–5 have been tried. The exception is that an **ESP32 board** is useful under every outcome: as the RF bridge, a BLE-adv transmitter, an IR satellite and a future sensor hub.

### 4.4 Equipment rationale (nothing approved yet)

| Equipment | What it can test | What it **cannot** do | Why appropriate |
|---|---|---|---|
| iPhone + nRF Connect (free) | Whether a remote emits BLE advertisements | Raw non-BLE 2.4 GHz; iOS hides some advertisement details (e.g. real MAC addresses) | Zero cost, immediate |
| Pi 5 built-in Bluetooth | Full BLE advertisement capture through `btmon`; BLE-adv transmission (may need extra privileges) | Non-BLE protocols | Already owned |
| ESP32 dev board | BLE-adv receive and transmit; a host for nRF24/CC2500 modules; ESPHome; the eventual RF bridge | Non-BLE 2.4 GHz on its own (its radio is BLE/Wi-Fi only) | Needed for the bridge under most outcomes |
| nRF24L01+ module | Sniffing and transmitting Nordic ESB/GFSK-style packets at 250k, 1M or 2M; XN297-compatible reception with descrambling | Arbitrary modulations; reportedly can't *transmit* some XN297 framings | Directly tests RF-H2, very cheap |
| CC2500 module | Configurable 2.4 GHz FSK/GFSK/MSK/OOK with programmable sync words | BLE | Tests RF-H3 |
| Logic analyser + PulseView (sigrok) | SPI between MCU and radio **inside a battery-powered remote**, revealing radio configuration directly | Single-chip remotes (radio integrated) | Fastest route *if* the remote has a separate radio chip |
| HackRF-class SDR | Any modulation; spectrum and burst timing | — | Expensive; last resort |

Note: common RTL-SDR dongles top out well below 2.4 GHz and **cannot** observe these remotes.

### 4.5 Addressing and pairing

- L-04's remote supports **channels 1–4** and reassignment works, so the protocol must carry a channel or address. `[USER-OBSERVED]`
- L-05's remote has **A–D** channels. The protocol probably carries a group identifier. `[ASSUMPTION]`
- L-06/L-07 are **independently paired**, so each remote presumably has a unique ID and each lamp learns it during pairing. `[ASSUMPTION]`
- Driver acceptance requires proof that a command for one light never affects another (§4.3 step 8).

### 4.6 Fallback: electronic actuation of spare remotes

If decoding fails or isn't worth the effort, use the remote's own radio:

1. Buy a **spare remote** of the same model, if one is available, and pair it to the lamp as an additional remote. Check first whether the lamp supports multiple remotes. **The original remote stays untouched.**
2. Power the spare remote from 3.3 V instead of its coin cell (low voltage, no mains).
3. Bridge each button's contacts with an **optocoupler** or analog switch driven by an ESP32 GPIO, giving electrical isolation between the ESP32 and the remote circuit.
4. ROOM OS's `rf_bridge` adapter "presses" buttons over USB or Wi-Fi.

| Pros | Cons |
|---|---|
| Works regardless of protocol | Only what the buttons do (no absolute brightness) |
| Low voltage; no wiring or fixture changes; originals preserved | Soldering to a remote PCB; a spare remote must be available |
| Reliable | One-way, like the original |

**Excluded:** opening ceiling fixtures, replacing receiver modules inside mains-powered lights, or any change to household wiring.

### 4.7 Expected RF capabilities `[ASSUMPTION]`

Typical 2.4 GHz ceiling-light remotes offer on/off, brightness steps, colour-temperature steps (warm/neutral/cool), a night-light mode and sometimes memory presets. All are one-way, so state confidence will be **assumed** at best.

## 5. HTS2 temperature/humidity (through the RM4 Mini)

- Read through the local `python-broadlink` sensor call for RM4-family devices. `[REPORTED]`
- Community reports mention occasional zero or "unknown" readings. Filter and validate them: reject physically implausible values and flag stale data.
- Polling interval: about 60 s (TBD). Store 5-minute averages to limit SD card writes.

## 6. BroadLink local-control caveats `[REPORTED]`

| Caveat | Handling |
|---|---|
| "Lock device" in the BroadLink app blocks local control and discovery | Setup guide: turn the lock off; use unicast discovery by IP if needed |
| Newer firmware reportedly needs a successful cloud check-in and can reboot repeatedly without one | Don't block the device's internet access at first. Monitor for periodic reboots (adapter health). Test network isolation carefully before adopting it |
| Device IP changes | DHCP reservation, plus discovery by MAC address |

## 7. Cross-cutting: shared Bluetooth controller

The Pi 5 has one Bluetooth controller. The Govee GATT connection, BLE scanning and BLE-advertising transmission (if RF-H1 is confirmed) may contend for it. `[ASSUMPTION]`

**Test in Phase 7:** run all three at once and measure command latency and failures. **Mitigation:** move BLE-adv transmission to the ESP32 bridge.

## 8. Sources consulted

Direct fetches of community.home-assistant.io and raspberrypi.com were blocked in this development environment. The findings above come from search-result summaries and must be re-checked against the primary sources before implementation.

- Govee H617A reverse engineering (HA community): https://community.home-assistant.io/t/govee-h617a-ble-led-strip-lights-reverse-engineering/901353
- Govee BLE LED protocol notes (other models): https://github.com/chvolkmann/govee_btled · https://notes.generalzero.org/Reverse%20Engineering/Signals/Bluetooth/Govee_lights.html
- Govee community integration removal report: https://community.home-assistant.io/t/govee-ble-lights-gone/980772
- Home Assistant Govee integrations: https://www.home-assistant.io/integrations/govee_light_local/ · https://www.home-assistant.io/integrations/govee_ble
- BLE-advertising ceiling lamps: https://community.home-assistant.io/t/controlling-ble-ceiling-light-with-ha/520612 · https://community.home-assistant.io/t/ha-custom-integration-to-control-ble-adv-ceiling-fans-lamps/866888 · project listing: https://repos.ecosyste.ms/hosts/GitHub/repositories/NicoIIT%2Fha-ble-adv
- 2.4 GHz ceiling-lamp remote cloned with ESP32 + nRF24L01+: https://circuitdigest.com/news/ceiling-lamp-with-no-app-joins-home-assistant-after-an-esp32-clones-its-2-4-ghz-remote
- XN297 receive/transmit limits with nRF24L01+: https://www.eevblog.com/forum/projects/reverse-engineering-a-theme-park-interactive-lantern/ · https://www.deviationtx.com/forum/protocol-development/6355-x5c-clone-using-xn297l
- MiLight 2.4 GHz protocol reverse engineering: https://hackaday.io/project/5888-reverse-engineering-the-milight-on-air-protocol
- 2.4 GHz ceiling-light gateway decoded with HackRF: https://community.home-assistant.io/t/inspire-gdansk-2-4-ghz-rf-protocol-decoded-open-source-mqtt-home-assistant-gateway/1025528
- python-broadlink: https://github.com/mjg59/python-broadlink · cloud check-in issue: https://github.com/mjg59/python-broadlink/issues/641
- HTS2 community reports: https://community.home-assistant.io/t/broadlink-rm4-mini-and-hts2-working/235051
