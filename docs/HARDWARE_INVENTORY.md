# ROOM OS — Hardware Inventory

| | |
|---|---|
| Document version | 1.0 (initialization) |
| Status | Draft. **No hardware has been physically inspected by ROOM OS development yet** |
| Last updated | 2026-12-08 |

Labels follow `CLAUDE.md` §4. `[USER-OBSERVED]` means the owner reported it from their own testing. `[REPORTED]` means it comes from retailer listings, community posts or secondary sources found during initialization research. It is not independently verified. Sources are listed at the end.

---

## 1. Control centre (core hardware — selected)

| # | Item | Status | Notes |
|---|---|---|---|
| H-01 | Raspberry Pi 5, 4 GB RAM | Ordered, not received | ARM64 (Cortex-A76), VideoCore VII GPU, built-in Wi-Fi and Bluetooth, onboard RTC (needs an external battery to keep time without power) |
| H-02 | Raspberry Pi Touch Display 2, 7-inch | Requested (Christmas) | See §1.1 |
| H-03 | SmartiPi Touch Pro 3 — **Large** | Requested | See §1.2 |
| H-04 | Raspberry Pi 5 Active Cooler (official) | Requested | Fit inside the enclosure is `[NEEDS-TEST]` |
| H-05 | Official Raspberry Pi 27 W USB-C PSU | Requested | 5.1 V / 5 A. Pi 5 USB peripherals get full current only with a 5 A-capable supply |
| H-06 | 64 GB microSD card | Requested | Brand and class unknown `[UNVERIFIED]`. Recommend an A2-rated card from a reputable brand |
| H-07 | Integrated Wi-Fi | — | Used for LAN and the BroadLink connection |
| H-08 | Integrated Bluetooth | — | Used for the Govee strip and possibly BLE-advertising lights. A single controller may have to be shared; see risks |

### 1.1 Raspberry Pi Touch Display 2 (7-inch)

| Property | Value | Label |
|---|---|---|
| Native resolution | 720 × 1280 (**portrait-native**). ROOM OS uses it rotated to **landscape 1280 × 720** | `[REPORTED]` official product page and retailers |
| Touch | Capacitive multi-touch, 5 points | `[REPORTED]` (CNX Software) |
| Connection | DSI ribbon cable and power from the GPIO header (5 V) | `[REPORTED]` official product page |
| Physical geometry | About 155 × 87 mm active area, about 210 ppi, **0.121 mm per pixel** | `[ASSUMPTION]` calculated from the nominal 7" 16:9 diagonal; confirm on the device |
| Rotation | On current Raspberry Pi OS, the desktop "Screen Configuration" orientation setting reportedly rotates display **and touch** together. A kernel `cmdline.txt` rotation reportedly rotates the display only | `[REPORTED]` (Waveshare guide for a Touch Display 2–class panel). `[NEEDS-TEST]` |
| Backlight control | Expected through `/sys/class/backlight/<device>/brightness` (and possibly `bl_power`). The exact device name for Touch Display 2 is unknown | `[UNVERIFIED]`, `[NEEDS-TEST]` |
| Power draw | Not found in research | `[UNVERIFIED]`. Measure with a USB-C meter |
| Touch active while panel is off | Unknown. Critical for touch-to-wake | `[NEEDS-TEST]` |

**Design implication `[VERIFIED by calculation]`:** at 1:1 scaling a 48 CSS-px touch target is only about 5.8 mm, which is too small. A kiosk device scale factor of about 1.25–1.5 is proposed; see `DESIGN_DIRECTION.md` §5.

### 1.2 SmartiPi Touch Pro 3 — Large

| Property | Value | Label |
|---|---|---|
| Compatible display | Raspberry Pi Touch Display 2 (7-inch). Not compatible with the 5-inch Touch Display 2 | `[REPORTED]` retailer listings |
| Compatible boards | Raspberry Pi 3, 4 and 5 | `[REPORTED]` |
| Clearance | The Large back cover gives about **45 mm** above the Pi for HATs or other hardware | `[REPORTED]` (Core Electronics) |
| Cooling fan | **Not included**; sold separately | `[REPORTED]` (several retailers) |
| Display power | From the Pi GPIO header, or an optional USB-C splitter cable | `[REPORTED]` |
| Pi 5 power button | Side-mounted microswitch actuator for the Pi 5 | `[REPORTED]` (Core Electronics) |
| Active Cooler fit and airflow | Unknown | `[NEEDS-TEST]` (Phase 8) |
| Room for a future UPS/battery board | The 45 mm figure looks promising, but fit, airflow and thermals are unknown | `[NEEDS-TEST]` |

## 2. External hardware (selected)

### 2.1 BroadLink RM4 Mini (IR blaster)

| Property | Value | Label |
|---|---|---|
| Function | Learns and transmits **infrared** codes. It does **not** transmit 2.4 GHz and cannot control the RF ceiling lights | `[VERIFIED]` (product category). Model-level RF absence is `[REPORTED]` |
| Connection to the Pi | Wi-Fi LAN, local API through the open-source `python-broadlink` library | `[REPORTED]` |
| Local-control caveats | (1) The "Lock device" option in the BroadLink app must be **off** or local discovery and control can fail. (2) Community reports say newer firmware uses a changed cloud check-in, and some devices reboot repeatedly when they can't reach the cloud. **Blocking its internet access may make it unstable.** (3) A locked device may need unicast discovery by IP | `[REPORTED]`, `[NEEDS-TEST]` |
| Placement | Separate from the enclosure, with line of sight to the IR receivers of devices 01 and 02. **Never inside an opaque enclosure** | Requirement |
| State feedback | None. IR is one-way | `[VERIFIED]` (nature of IR) |

### 2.2 BroadLink HTS2 temperature/humidity cable

| Property | Value | Label |
|---|---|---|
| Compatibility | Community reports say it works with the RM4 mini and RM4 Pro (not RM mini3 or RM Pro+) | `[REPORTED]` |
| Reading through the local API | `python-broadlink` exposes sensor readings for RM4-family devices. Reports mention occasional `0` or "unknown" readings | `[REPORTED]`, `[NEEDS-TEST]` |
| Setup order | Some users report the sensor must first be recognised in the BroadLink app | `[REPORTED]` |
| Placement | The sensor sits in the cable. Keep it away from the Pi enclosure exhaust, the fish tank and direct light-fixture heat | Proposed |

## 3. Existing lighting inventory (owned)

### Summary

| ID | Device | Transport | Feedback | Integration path | Confidence |
|---|---|---|---|---|---|
| L-01 | Generic IR LED light (small **white** remote) | Infrared | None | BroadLink RM4 Mini | High that it is controllable |
| L-02 | Generic IR LED light (small **black** remote) | Infrared | None | BroadLink RM4 Mini | High that it is controllable; **command overlap with L-01 possible** |
| L-03 | Govee H617A RGBIC strip | Bluetooth LE | Possibly partial `[UNVERIFIED]` | Direct BLE (community reverse-engineered) | Medium |
| L-04 | Ceiling light, white **1–4** remote ("GM-2.4G") | Proprietary 2.4 GHz `[ASSUMPTION]` | None expected | Under investigation | Unknown |
| L-05 | Ceiling light, white **A–D** remote | Proprietary 2.4 GHz `[ASSUMPTION]` | None expected | Under investigation | Unknown |
| L-06 | Ceiling light, black remote #1 | RF, probably 2.4 GHz `[ASSUMPTION]` | None expected | Under investigation | Unknown |
| L-07 | Ceiling light, black remote #2 | RF, probably 2.4 GHz `[ASSUMPTION]` | None expected | Under investigation | Unknown |

Physical locations of every light are **unknown** and must be confirmed (see `OPEN_QUESTIONS.md`). Which ceiling light is which in the room photos is also unknown.

### B13 zone ids (2026-12-13)

The owner's Blender visualization (B13) names nine permanent light zones, and ROOM OS now uses
them as device ids. The simulated inventory (`config/inventory/simulated-bedroom.json`) maps the
earlier ids through `legacyIds` so saved scenes and routines carry over. **This mapping is a
software default, not a physical finding:** which remote drives which fixture is `[NEEDS-TEST]`,
and it can be changed in Settings → Room view (zone → light) and in the inventory.

| Zone | B13 name | Earlier id | Controller as simulated | Status |
|---|---|---|---|---|
| L01 | Entrance ceiling light | L-05 | RF ceiling (brightness only) | `[ASSUMPTION]` which RF remote |
| L02 | Suspended desk light | L-06 | RF ceiling (brightness only) | `[ASSUMPTION]` |
| L03 | Suspended aquarium light | L-07 | RF ceiling (brightness only) | `[ASSUMPTION]`; the aquarium has no light of its own (B13 L11, retired) |
| L04 | Middle ceiling light | L-04 | RF ceiling (brightness only) | `[ASSUMPTION]` |
| L05 | Monitor LED bars | L-01 | IR, RGB | `[ASSUMPTION]` |
| L06 | Under-bed LED strip | L-03 | Govee H617A (BLE), RGB | `[USER-OBSERVED]` strip under the bed; protocol `[UNVERIFIED]` |
| L07 | Right poster light | L-02 | IR, toggle power, RGB | `[ASSUMPTION]` |
| L08 | Middle poster light | (none) | IR, toggle power, RGB | `[NEEDS-TEST]`: **no matching device in this inventory**; simulated only |
| L09 | Left poster light | (none) | IR, toggle power, RGB | `[NEEDS-TEST]`: **no matching device in this inventory**; simulated only |

L10 (nightstand lamp, decorative) and L11 (aquarium) are retired in B13: they have no device,
control or scene entry.

### L-01 — Generic IR LED light (white remote)

- IR emission confirmed with an iPhone camera. `[USER-OBSERVED]`
- Manufacturer unknown. `[UNVERIFIED]`
- Likely capabilities, based on typical small IR LED remotes `[ASSUMPTION]`: on/off (separate buttons or a toggle; **must be checked**), brightness up/down **steps**, a fixed set of **preset colours**, a few effects (flash, fade and similar). Arbitrary RGB and absolute brightness are probably **not** possible.
- Plan: capture each button with the RM4 Mini; record which are discrete (ON, OFF) and which are toggles. Discrete codes are strongly preferred for honest state.

### L-02 — Generic IR LED light (black remote)

- IR emission confirmed with an iPhone camera. `[USER-OBSERVED]`
- Manufacturer unknown. `[UNVERIFIED]`
- **Overlap risk:** many generic IR LED remotes share the same code set, so one blaster could change both L-01 and L-02 at once. `[ASSUMPTION]` Investigation and mitigations are in `DEVICE_PROTOCOLS.md` §2.3.

### L-03 — Govee H617A RGBIC LED strip

| Property | Value | Label |
|---|---|---|
| Model / hardware version | H617A / 3.01.01 | `[USER-OBSERVED]` |
| Connectivity | Bluetooth LE only (no Wi-Fi), per a community reverse-engineering thread | `[REPORTED]` |
| Official Home Assistant integrations | "Govee Lights Local" is for Wi-Fi/LAN models (not applicable). "Govee Bluetooth" is mainly sensors. Neither is confirmed for the H617A | `[REPORTED]` |
| Third-party BLE light integration | A popular community project (`govee_ble_lights`) was **reportedly removed** from GitHub in early 2026 | `[REPORTED]` |
| Protocol | Community reports describe 20-byte command packets starting with `0x33`, a command-type byte (power, brightness, colour) and a trailing checksum, written to a Govee GATT characteristic. H617A-specific segment and effect formats are **not published** | `[REPORTED]`, `[NEEDS-TEST]` |
| Power, brightness, RGB | Likely achievable | `[REPORTED]`, `[NEEDS-TEST]` |
| Segments | Unknown for this model | `[UNVERIFIED]` |
| Effects | The strip's own effect modes might be triggerable. Format unknown. (Its music mode is not used: music sync was removed from ROOM OS on 2026-12-08) | `[UNVERIFIED]` |
| State reporting | Unknown. Some Govee BLE devices answer status queries | `[UNVERIFIED]` |
| Connection limits | Govee BLE devices typically accept **one** BLE connection, so the phone app may block ROOM OS while connected | `[ASSUMPTION]`, `[NEEDS-TEST]` |

### L-04 — Ceiling light, white 1–4 remote

| Observation | Label |
|---|---|
| White remote with channels 1–4 | `[USER-OBSERVED]` |
| PCB marking `GM-2.4G`; date marking `23.06.13` | `[USER-OBSERVED]` |
| 16 MHz crystal; unidentified 16-pin IC | `[USER-OBSERVED]` |
| RF communication; channel reassignment tested successfully | `[USER-OBSERVED]` |
| Exact protocol | Unknown |
| No public documentation found for "GM-2.4G" during research | `[REPORTED]` (absence of results) |

The anatomy (an unmarked 16-pin IC, a 16 MHz crystal and a PCB antenna) resembles a published case where a similar 2.4 GHz ceiling-lamp remote was decoded with an nRF24L01+ radio. That remote used 2-FSK at 250 kbps hopping across three channels. **Resemblance is not proof of compatibility.** `[REPORTED]`

### L-05 — Ceiling light, white A–D remote

| Observation | Label |
|---|---|
| White remote with channels A–D | `[USER-OBSERVED]` |
| Main chip believed to be `ZT17K61224`; additional markings `B000777`, `2443HAGK`; PCB marking `9414` | `[USER-OBSERVED]` (may contain transcription errors) |
| **24 MHz** crystal; printed zigzag antenna | `[USER-OBSERVED]` |
| Suspected proprietary 2.4 GHz | `[ASSUMPTION]` |
| Chip identity | Unknown. **Do not assume a datasheet** |

The different crystal frequency (24 MHz rather than 16 MHz) suggests L-05 may use a different radio family from L-04, L-06 and L-07. `[ASSUMPTION]`

### L-06 and L-07 — Ceiling lights, black remotes

| Observation | Label |
|---|---|
| Two similar-looking black remotes, independently paired to two ceiling lights | `[USER-OBSERVED]` |
| Both work through physical obstructions, so RF rather than IR | `[USER-OBSERVED]` |
| Printed PCB antenna, 16-pin IC, suspected 2.4 GHz | `[USER-OBSERVED]` / `[ASSUMPTION]` |
| `SETUP` button with a wireless symbol | `[USER-OBSERVED]` |
| Smart Life discovery unsuccessful | `[USER-OBSERVED]` |
| Markings: `YMS-12`, `YMT-TM12KEY-V1.0` (or similar), `9115`; some hard to read | `[USER-OBSERVED]` (may contain errors) |

The `SETUP` button with a wireless symbol fits **BLE-advertising ceiling lights** sold with phone apps such as "LampSmart Pro", "Zhi Jia" or "FanLamp Pro". It is equally consistent with a plain remote-pairing button. This is a **lead to test, not a conclusion.** `[ASSUMPTION]`

## 4. Future hardware candidates (NOT approved for purchase)

| Candidate | Purpose | What it would let us test | Status |
|---|---|---|---|
| ESP32 development board | RF/BLE bridge, IR satellite, sensor hub | BLE advertising transmit and receive (tests the "BLE-adv light" hypothesis); host for nRF24L01+/CC2500 modules; ESPHome devices | Candidate, see `DEVICE_PROTOCOLS.md` §5 |
| nRF24L01+ module | 2.4 GHz GFSK sniffing and transmission | Whether L-04, L-06 and L-07 use nRF24/XN297-compatible framing | Candidate |
| CC2500 module | Flexible 2.4 GHz transceiver | Other 2.4 GHz modulations and sync words if the nRF24 approach fails | Candidate |
| Logic analyser (8 ch) | Non-destructive SPI sniffing inside a **battery-powered remote** | Radio configuration, but only if the remote has a separate MCU and radio chip | Candidate |
| Motion / presence sensor | Automations | — | Future |
| Microphone, speaker | Voice and audio features | — | Future |
| Additional IR blaster or IR satellite | Separate control of L-01 and L-02 if their codes overlap | — | Conditional |
| Certified UPS / battery board (about 18 Wh) | Portability | — | Future; **verify Pi 5 5 A capability and enclosure fit first** |
| Pi 5 RTC backup battery | Keeps correct time through power cuts without internet, which routines depend on | — | **Recommended low-cost addition** (see `BUDGET.md`) |
| USB-C power meter | Measure real power draw for battery planning | — | Recommended before any battery purchase |
| SDR covering 2.4 GHz (e.g. HackRF-class) | Full-spectrum capture | Any modulation | Expensive; last resort only. Note that common RTL-SDR dongles **do not** reach 2.4 GHz |

## 5. Battery and portability notes

- Goal: about **18 Wh** of certified rechargeable capacity for **short-term portability**, not all-day use.
- Rough runtime math `[ASSUMPTION]`: Pi 5 consumption is reported at about 3–5 W idle and up to about 9–12 W under heavy load `[REPORTED]`, plus the display (draw unknown). Assuming 5–7 W average and about 85% conversion efficiency gives 18 Wh × 0.85 ÷ 6 W ≈ **2.5 h** (range about 2–3 h). **This must be measured.**
- The Pi 5 needs 5 V at up to 5 A for full USB peripheral current. Many UPS boards supply less. A Pi-5-specific board rated for 5 A output is required `[REPORTED]`. Candidate boards appear in the community (Pi-5-targeted 18650 and 21700 UPS HATs and power HATs), but **none is approved or verified**.
- The software power-source abstraction is designed now; see `SYSTEM_ARCHITECTURE.md` §9.
- Never a homemade lithium pack. The battery must not block cooling or vents.

## 6. Hardware risks

| Risk | Impact | Mitigation |
|---|---|---|
| RF ceiling lights prove undecodable | 4 of 7 lights not controllable | Staged investigation; fallback of electronically actuating spare remotes (`DEVICE_PROTOCOLS.md` §4.6) |
| L-01 and L-02 share IR codes | Can't control them independently | Directional placement, an IR satellite or second blaster, or treat as a group |
| BroadLink cloud check-in requirement | Instability if internet is blocked | Leave internet allowed at first; test isolation carefully |
| Govee H617A protocol incomplete | Segments or effects unavailable | Ship power, brightness and RGB first; add more only when verified |
| Single Bluetooth controller contention | GATT connection plus BLE advertising and scanning may conflict | Test on the Pi; offload to an ESP32 if needed |
| Touch not active while the panel is off | Touch-to-wake fails | Backlight-only dimming fallback; test early in Phase 6 |
| Active Cooler or enclosure thermals | Throttling | Thermal testing in Phase 8; optional enclosure fan |
| No RTC battery and no internet after a power cut | Wrong time, so routines fire at the wrong time | Add the RTC battery; show a time-not-synced warning |
| microSD wear or corruption | Data loss | WAL mode, limited write rates, backups, journald limits, quality card |

## 7. Sources consulted (initialization research, 2026-12-07)

Direct page fetches from raspberrypi.com and community.home-assistant.io were **blocked by this development environment's network policy**. The information above comes from search-result summaries of these pages and must be re-checked against the primary sources.

- Raspberry Pi Touch Display 2 — product page: https://raspberrypi.com/products/touch-display-2 · documentation: https://raspberrypi.com/documentation/accessories/touch-display-2.html
- CNX Software, Touch Display 2 overview: https://www.cnx-software.com/2024/11/04/raspberry-pi-touch-display-2-with-1280x720-resolution-thinner-design/
- Adafruit product 6079 (Touch Display 2): https://www.adafruit.com/product/6079
- Waveshare Touch Display 2 wiki: https://www.waveshare.com/wiki/Raspberry_Pi_Touch_Display_2 · rotation guide: https://docs.waveshare.com/10.1inch_Raspberry_Pi_Touch_Display_2/User-Guide-Rpi
- SmartiPi Touch Pro 3 Large: https://www.pishop.us/product/smartipi-touch-pro-3-large/ · https://core-electronics.com.au/catalog/product/view/sku/SMARTI-0007 · https://thepihut.com/products/smartipi-touch-pro-3
- BroadLink RM4 mini + HTS2: https://community.home-assistant.io/t/broadlink-rm4-mini-and-hts2-working/235051 · https://community.home-assistant.io/t/broadlink-rm-4mini-with-hts2-sensor-cable-supported/331556
- python-broadlink: https://github.com/mjg59/python-broadlink · firmware cloud check-in issue: https://github.com/mjg59/python-broadlink/issues/641
- BroadLink "Lock device" note: https://community.openhab.org/t/broadlink-binding-for-rmx-a1-spx-and-mp-any-interest/22768/1237
- Govee H617A reverse engineering: https://community.home-assistant.io/t/govee-h617a-ble-led-strip-lights-reverse-engineering/901353
- Govee integration notes: https://www.home-assistant.io/integrations/govee_light_local/ · https://www.home-assistant.io/integrations/govee_ble · https://community.home-assistant.io/t/govee-ble-lights-gone/980772
- 2.4 GHz ceiling-lamp remote decoded with ESP32 + nRF24L01+: https://circuitdigest.com/news/ceiling-lamp-with-no-app-joins-home-assistant-after-an-esp32-clones-its-2-4-ghz-remote
- Pi 5 power consumption: https://raspberry.tips/en/faq/raspberry-pi-power-consumption-update-2026-all-models-compared · https://www.jeffgeerling.com/blog/2023/answering-some-questions-about-raspberry-pi-5/
- Pi 5 UPS examples (not endorsements): https://docs.sunfounder.com/projects/pipower5/en/latest/pipower_hat.html · https://waveshare.com/wiki/UPS_HAT_(E) · https://www.cnx-software.com/2024/05/24/suptronics-x1202-raspberry-pi-5-ups-hat-four-18650-batteries-25w/
