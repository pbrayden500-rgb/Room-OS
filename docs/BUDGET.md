# ROOM OS — Hardware Budget

| | |
|---|---|
| Document version | 1.0 (initialization) |
| Budget cap | **$300 USD additional hardware**, excluding the Raspberry Pi 5 (already ordered) |
| Status | Estimates only. **Prices were not verified against live retailers** during initialization |
| Last updated | 2026-12-07 |

Prices are approximate typical US retail ranges or launch list prices. They exclude tax and shipping and may be wrong. Replace them with actual paid prices as items are bought.

---

## 1. Open question: what counts against the $300?

The core accessories were **requested as Christmas gifts**. It's unclear whether they count against the $300 cap (Q-01 in `OPEN_QUESTIONS.md`). Both scenarios are shown below.

## 2. Selected core hardware (requested)

| Item | Estimate (USD) | Basis | Status |
|---|---|---|---|
| Raspberry Pi Touch Display 2 (7-inch) | ~60 | Launch list price `[REPORTED]` | Requested |
| SmartiPi Touch Pro 3 — Large | ~40–55 | Typical retail `[ASSUMPTION]` | Requested |
| Raspberry Pi 5 Active Cooler | ~5 | List price `[REPORTED]` | Requested |
| Official 27 W USB-C PSU | ~12 | List price `[REPORTED]` | Requested |
| 64 GB microSD (A2) | ~10–16 | Typical retail `[ASSUMPTION]` | Requested |
| BroadLink RM4 Mini | ~25–35 | Typical retail `[ASSUMPTION]` | Requested |
| BroadLink HTS2 sensor cable | ~10–20 | Typical retail `[ASSUMPTION]` | Requested |
| **Subtotal** | **~162–203** | | |

## 3. Recommended low-cost additions (not yet approved)

| Item | Estimate | Why | Priority |
|---|---|---|---|
| Pi 5 RTC backup battery | ~5 | Keeps correct time through power cuts without internet. **Routines depend on it** | **High** |
| USB-C inline power meter | ~15–25 | Measure real power draw before any battery decision; diagnose under-voltage | Medium (before battery) |
| Spare microSD card | ~10 | Backup and recovery card; safe OS-upgrade testing | Low–Medium |

## 4. Provisional RF investigation kit (approval required, and only after the free steps)

Free steps first: FCC ID lookup, a BLE scan with iPhone nRF Connect, candidate app trials and Pi `btmon` capture. See `DEVICE_PROTOCOLS.md` §4.3.

| Item | Estimate | What it tests | When |
|---|---|---|---|
| ESP32 development board | ~6–15 | BLE-advertisement TX/RX (RF-H1); host for radio modules; eventual RF bridge; possible IR satellite | If free steps don't resolve L-04 to L-07, or once the BLE-adv path is confirmed (needed as a bridge either way) |
| nRF24L01+ modules (multi-pack) | ~5–12 | GFSK/ESB/XN297-style sniffing and replay (RF-H2) | Same |
| CC2500 module | ~5–12 | Other 2.4 GHz FSK/GFSK schemes (RF-H3) | Only if nRF24 is inconclusive |
| 8-channel logic analyser (+ free PulseView) | ~10–20 | SPI sniffing inside a battery-powered remote, if it has a separate radio chip | Only if the remote's PCB shows two ICs |
| Spare remotes for actuation fallback | ~5–15 each | Fallback if decoding fails (`DEVICE_PROTOCOLS.md` §4.6) | Only if decoding fails |
| HackRF-class SDR | ~200–400 | Full-spectrum capture | **Last resort; probably exceeds a sensible share of the budget** |

## 5. Future, provisional

| Item | Estimate | Notes |
|---|---|---|
| Certified Pi-5-capable UPS/battery board with about 18 Wh of cells | ~40–90 | Must deliver 5 V/5 A-class output for the Pi 5, fit the SmartiPi Large, and not block cooling. **Not approved; compatibility unverified** |
| Motion/presence sensor | ~5–30 | Depends on technology (PIR versus mmWave) |
| Second IR blaster or IR satellite parts | ~5–35 | Only if L-01/L-02 IR codes overlap |
| Optional enclosure fan | ~5–10 | Only if thermal tests require it |

## 6. Scenarios

| Scenario | Core counted? | Remaining for additions |
|---|---|---|
| **A** — Christmas items count against $300 | Yes (~$162–203) | **~$97–138** |
| **B** — Christmas items are gifts (excluded) | No | **~$300** |

### Suggested allocation (Scenario A, worst case ~$97 remaining)

| Bucket | Amount |
|---|---|
| RTC battery | ~$5 |
| USB-C power meter | ~$20 |
| RF Tier 1 kit (ESP32 + nRF24L01+) | ~$20–25 |
| Reserve for an RF fallback or IR satellite | ~$20–30 |
| Remaining towards battery/UPS (likely insufficient alone; may need Scenario B or a later budget decision) | ~$15–30 |

**Observation:** under Scenario A, a battery/UPS board and an extended RF investigation probably can't both fit. The RF lights affect four of seven devices and should take priority over portability. **That is the owner's decision.**

## 7. Purchase log

| Date | Item | Price paid | Vendor | Approved in |
|---|---|---|---|---|
| — | Raspberry Pi 5, 4 GB | (excluded from cap) | — | Phase 2 |
| | | | | |

## 8. Budget rules

1. No purchase without explicit owner approval.
2. Every RF or experimental purchase states **what it tests and why** (`CLAUDE.md` §4).
3. Prefer items useful under several outcomes (e.g. an ESP32).
4. Record actual prices in §7 and keep the remaining budget current in `PROJECT_STATUS.md`.
