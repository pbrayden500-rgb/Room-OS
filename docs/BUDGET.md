# ROOM OS — Hardware Budget

| | |
|---|---|
| Document version | 1.1 (Phase 3B) |
| Budget cap | **$300 USD additional hardware**, excluding the Raspberry Pi 5 (already ordered) |
| Counting rule | **Conservative (owner decision, Phase 3B):** the requested Christmas hardware counts against the $300 until the owner confirms otherwise. Two records are kept: **total project hardware value** and **actual out-of-pocket spend** |
| Authorizations | **No RF purchases and no battery purchase are authorized.** The ~18 Wh battery is an approved *future feature* only. The RTC battery is under consideration |
| Status | Estimates only. **Prices were not verified against live retailers** |
| Last updated | 2026-12-07 |

Prices are approximate typical US retail ranges or launch list prices. They exclude tax and shipping and may be wrong. Replace them with actual paid prices as items are bought.

---

## 1. Counting rule (resolved in Phase 3B)

Q-01 is answered for planning purposes: **count the Christmas-requested items against the $300** (the former Scenario A) until the owner says otherwise. Because gifts cost the owner nothing, two ledgers are kept (§6):

- **Total project hardware value:** everything ROOM OS uses, at estimated or actual price, excluding the Pi itself. This is what the $300 cap is checked against.
- **Actual out-of-pocket spend:** what the owner actually paid.

Priorities (owner directive): integrate **all seven lights before the battery**; keep the cheap-first strategy; no RF or battery purchase without separate approval.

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

## 6. Ledgers

### 6.1 Total project hardware value (checked against the $300 cap)

| Item | Estimate | Status | Counted |
|---|---|---|---|
| Christmas-requested core (§2) | ~$162–203 | Requested | **Yes** |
| RTC battery | ~$5 | Under consideration, not approved | Not yet |
| Everything else in §3–§5 | — | Not approved | No |
| **Committed value** | **~$162–203** | | |
| **Remaining under the cap** | **~$97–138** | | |

### 6.2 Actual out-of-pocket spend

| Item | Paid | Date |
|---|---|---|
| (nothing purchased through ROOM OS planning yet) | $0 | — |
| **Total** | **$0** | |

If the owner later confirms that gifts do not count, §6.1 is recalculated with the core excluded (former Scenario B, ~$300 remaining). Until then, plans assume ~$97–138 remains.

### 6.3 Suggested allocation of the remaining ~$97–138 (not approved; for discussion)

| Priority | Bucket | Amount | Notes |
|---|---|---|---|
| 1 | Free RF steps first (FCC IDs, BLE scan, app trials) | $0 | `OPEN_QUESTIONS.md` §D |
| 2 | RTC battery | ~$5 | Protects routines after power cuts (clock rule in `POWER_MANAGEMENT_UI.md` §7) |
| 3 | RF Tier 1 kit (ESP32 + nRF24L01+) **only if free steps don't resolve L-04…L-07** | ~$20–25 | Needs separate approval with justification |
| 4 | Reserve for an RF fallback or IR satellite | ~$20–30 | Only if needed |
| 5 | USB-C power meter (before any battery decision) | ~$15–25 | Measurement, not a battery purchase |
| Later | Battery/UPS (~18 Wh, certified) | ~$40–90 | **Not authorized**; likely needs a later budget decision under the conservative rule |

**Observation:** under the conservative rule, a certified battery/UPS board and an extended RF investigation probably cannot both fit. All seven lights take priority (owner directive).

## 7. Purchase log

| Date | Item | Price paid | Vendor | Approved in |
|---|---|---|---|---|
| — | Raspberry Pi 5, 4 GB | (excluded from cap) | — | Phase 2 |
| | | | | |

## 8. Budget rules

1. No purchase without explicit owner approval.
2. Every RF or experimental purchase states **what it tests and why** (`CLAUDE.md` §4).
3. Prefer items useful under several outcomes (e.g. an ESP32).
4. Record actual prices in §7, update both ledgers in §6, and keep the remaining budget current in `PROJECT_STATUS.md`.
5. Phase 3B design work required no hardware and no spending.
