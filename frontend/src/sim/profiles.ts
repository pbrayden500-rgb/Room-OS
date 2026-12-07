/**
 * Provisional logical device profiles (Phase 4 directive §6).
 *
 * EVERYTHING HERE IS SIMULATED AND PROVISIONAL. Capabilities are placeholders until
 * each controller is tested on real hardware (Phase 7). In particular:
 *  - RF ceiling lights: protocol unknown; brightness steps and white presets are guesses.
 *  - IR devices: models unknown; whether the remotes have separate on/off buttons is
 *    unknown (U-02). Accent B is modelled with a power *toggle* to exercise that case.
 *  - Govee H617A: state read-back over Bluetooth is [UNVERIFIED]; effect names are
 *    generic stand-ins, not Govee's own.
 * The physical mapping of controllers to decorative lighting zones is decided later;
 * names are editable and location-based.
 */
import type { Capabilities, Device, Group, Hub, NamedColor, Sensor } from '../contracts/schemas'

export const HUBS: Hub[] = [
  {
    id: 'broadlink-rm4',
    name: 'BroadLink RM4 Mini (IR + HTS2)',
    transport: 'ir',
    online: true,
    simulated: true,
    note: 'Simulated IR blaster and sensor hub.',
  },
  {
    id: 'rf-bridge',
    name: 'RF bridge (provisional)',
    transport: 'rf',
    online: true,
    simulated: true,
    note: 'Hardware not chosen and protocol unknown. Purely simulated.',
  },
  {
    id: 'ble',
    name: 'Bluetooth (Raspberry Pi 5)',
    transport: 'ble',
    online: true,
    simulated: true,
    note: 'Simulated Bluetooth Low Energy link.',
  },
]

/** Typical colour buttons of IR LED remotes `[ASSUMPTION]`; the real remotes may differ. */
export const IR_PRESETS: NamedColor[] = [
  { name: 'Red', rgb: { r: 255, g: 0, b: 0 } },
  { name: 'Orange', rgb: { r: 255, g: 96, b: 0 } },
  { name: 'Amber', rgb: { r: 255, g: 150, b: 20 } },
  { name: 'Yellow', rgb: { r: 255, g: 220, b: 0 } },
  { name: 'Green', rgb: { r: 0, g: 255, b: 0 } },
  { name: 'Mint', rgb: { r: 0, g: 255, b: 140 } },
  { name: 'Cyan', rgb: { r: 0, g: 255, b: 255 } },
  { name: 'Sky', rgb: { r: 0, g: 140, b: 255 } },
  { name: 'Blue', rgb: { r: 0, g: 0, b: 255 } },
  { name: 'Violet', rgb: { r: 130, g: 0, b: 255 } },
  { name: 'Purple', rgb: { r: 200, g: 0, b: 255 } },
  { name: 'Pink', rgb: { r: 255, g: 0, b: 140 } },
  { name: 'Warm white', rgb: { r: 255, g: 180, b: 110 } },
  { name: 'White', rgb: { r: 255, g: 255, b: 255 } },
]

const RF_CEILING: Capabilities = {
  power: { mode: 'discrete' },
  brightness: { mode: 'stepped', min: 10, max: 100, steps: 10 },
  colorTemp: { mode: 'presets', minK: 3000, maxK: 6000, presets: [3000, 4000, 6000] },
  music: 'none',
}

const IR_ACCENT = (power: 'discrete' | 'toggle'): Capabilities => ({
  power: { mode: power },
  brightness: { mode: 'stepped', min: 20, max: 100, steps: 5 },
  color: { mode: 'presets', presets: IR_PRESETS },
  effects: {
    list: [
      { id: 'flash', name: 'Flash', animated: true },
      { id: 'strobe', name: 'Strobe', animated: true },
      { id: 'fade', name: 'Fade', animated: true },
      { id: 'smooth', name: 'Smooth', animated: true },
    ],
  },
  music: 'effects',
})

const GOVEE: Capabilities = {
  power: { mode: 'discrete' },
  brightness: { mode: 'continuous', min: 1, max: 100 },
  color: { mode: 'rgb' },
  colorTemp: { mode: 'continuous', minK: 2700, maxK: 6500 },
  effects: {
    list: [
      { id: 'rainbow', name: 'Rainbow', animated: true },
      { id: 'breathe', name: 'Breathe', animated: true },
      { id: 'gradient', name: 'Gradient', animated: false },
      { id: 'candle', name: 'Candlelight', animated: true },
      { id: 'aurora', name: 'Aurora', animated: true },
    ],
  },
  music: 'stream',
}

function rf(id: string, name: string, location: string, aliases: string[]): Device {
  return {
    id,
    name,
    location,
    kind: 'light',
    controller: `RF ceiling light (${id})`,
    model: 'Proprietary 2.4 GHz RF ceiling light — protocol unknown',
    transport: 'rf',
    hubId: 'rf-bridge',
    feedback: 'none',
    capabilities: RF_CEILING,
    profileStatus: 'provisional',
    aliases,
    groupIds: ['ceiling'],
    simulated: true,
    notes: 'Provisional profile. One-way: state is assumed at best.',
  }
}

export const DEVICES: Device[] = [
  rf('L-04', 'Central ceiling 1', 'Ceiling, centre', [
    'centre ceiling',
    'ceiling one',
    'main light',
  ]),
  rf('L-05', 'Central ceiling 2', 'Ceiling, centre', ['ceiling two', 'main lights']),
  rf('L-06', 'Desk ceiling', 'Ceiling above the desk', ['desk light', 'desk']),
  rf('L-07', 'Fish tank ceiling', 'Ceiling above the fish tank', ['fish tank', 'tank light']),
  {
    id: 'L-03',
    name: 'Bed strip',
    location: 'Behind the bed (provisional)',
    kind: 'light',
    controller: 'Govee H617A',
    model: 'Govee H617A RGBIC LED strip',
    transport: 'ble',
    hubId: 'ble',
    feedback: 'readback',
    capabilities: GOVEE,
    profileStatus: 'provisional',
    aliases: ['bed lights', 'bed light', 'bed', 'strip', 'led strip', 'govee'],
    groupIds: ['accents'],
    simulated: true,
    notes:
      'Read-back over Bluetooth is unverified. A successful Bluetooth write alone is not treated as confirmation.',
  },
  {
    id: 'L-01',
    name: 'Accent A',
    location: 'Desk (provisional)',
    kind: 'light',
    controller: 'Infrared device A',
    model: 'IR LED controller — model unknown',
    transport: 'ir',
    hubId: 'broadlink-rm4',
    feedback: 'none',
    capabilities: IR_ACCENT('discrete'),
    profileStatus: 'provisional',
    aliases: ['monitor lights', 'monitor bars', 'accent a', 'ir a'],
    groupIds: ['accents'],
    simulated: true,
    notes: 'Example mapping: drives two monitor light bars (placeholder). One-way infrared.',
  },
  {
    id: 'L-02',
    name: 'Accent B',
    location: 'Wall art (provisional)',
    kind: 'light',
    controller: 'Infrared device B',
    model: 'IR LED controller — model unknown',
    transport: 'ir',
    hubId: 'broadlink-rm4',
    feedback: 'none',
    capabilities: IR_ACCENT('toggle'),
    profileStatus: 'provisional',
    aliases: ['picture lights', 'frames', 'accent b', 'ir b'],
    groupIds: ['accents'],
    simulated: true,
    notes:
      'Example mapping: drives three picture lights (placeholder). Modelled with a single power toggle button (unconfirmed).',
  },
]

export const SENSORS: Sensor[] = [
  {
    id: 'S-01',
    name: 'Room climate',
    model: 'BroadLink HTS2 (via RM4 Mini)',
    hubId: 'broadlink-rm4',
    metrics: ['temperature', 'humidity'],
    online: true,
    simulated: true,
  },
]

export const GROUPS: Group[] = [
  {
    id: 'ceiling',
    name: 'Ceiling',
    icon: 'lamp-ceiling',
    deviceIds: ['L-04', 'L-05', 'L-06', 'L-07'],
  },
  { id: 'accents', name: 'Accents', icon: 'sparkles', deviceIds: ['L-03', 'L-01', 'L-02'] },
]

/** Simulated latencies in milliseconds (labelled; not measurements). */
export const SIM_LATENCY = {
  ir: { base: 180, jitter: 60 },
  rf: { base: 140, jitter: 50 },
  ble: { base: 320, jitter: 160 },
  readback: { base: 260, jitter: 120 },
  timeout: 2500,
  offlineFailFast: 400,
  laneGap: 90,
} as const
