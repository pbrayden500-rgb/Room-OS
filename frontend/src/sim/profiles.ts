/**
 * Provisional logical device profiles: one simulated light per B13 lighting zone (L01–L09).
 * Mirrors config/inventory/simulated-bedroom.json (checked by inventoryParity.test.ts).
 *
 * EVERYTHING HERE IS SIMULATED AND PROVISIONAL. Capabilities follow the B13 zone list
 * (L01–L04 power and brightness; L05–L09 power, brightness and RGB) and are placeholders
 * until each controller is tested on real hardware. In particular:
 *  - RF ceiling lights: protocol unknown; brightness steps are guesses.
 *  - IR devices: models unknown; whether the remotes have separate on/off buttons is
 *    unknown (U-02). The poster lights are modelled with a power *toggle*.
 *  - Govee H617A: state read-back over Bluetooth is [UNVERIFIED]; effect names are
 *    generic stand-ins, not Govee's own.
 * Which physical controller drives which zone is configurable in the room manifest (one
 * device may drive several zones). L10 and L11 are retired and never appear here.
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
}

const IR_EFFECTS = {
  list: [
    { id: 'flash', name: 'Flash', animated: true },
    { id: 'strobe', name: 'Strobe', animated: true },
    { id: 'fade', name: 'Fade', animated: true },
    { id: 'smooth', name: 'Smooth', animated: true },
  ],
}

/** Monitor LED bars (L05): RGB per B13; remote buttons unknown. */
const IR_LED_RGB: Capabilities = {
  power: { mode: 'discrete' },
  brightness: { mode: 'stepped', min: 20, max: 100, steps: 5 },
  color: { mode: 'rgb' },
  effects: IR_EFFECTS,
}

/** Poster picture lights (L07–L09): RGB per B13; power toggle button (unconfirmed). */
const IR_POSTER_RGB: Capabilities = {
  power: { mode: 'toggle' },
  brightness: { mode: 'stepped', min: 20, max: 100, steps: 5 },
  color: { mode: 'rgb' },
}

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
}

export const DEVICES: Device[] = [
  {
    id: 'L01',
    name: 'Entrance ceiling light',
    location: 'Ceiling, by the entrance',
    kind: 'light',
    controller: 'RF ceiling light (L01)',
    model: 'Proprietary 2.4 GHz RF ceiling light — protocol unknown',
    transport: 'rf',
    hubId: 'rf-bridge',
    feedback: 'none',
    capabilities: RF_CEILING,
    profileStatus: 'provisional',
    aliases: ['entrance light', 'entrance ceiling', 'ceiling one'],
    groupIds: ['ceiling'],
    simulated: true,
    notes:
      'Provisional profile. One-way: state is assumed at best. Colour is fixed (warm white); brightness only.',
  },
  {
    id: 'L02',
    name: 'Suspended desk light',
    location: 'Above the desk',
    kind: 'light',
    controller: 'RF ceiling light (L02)',
    model: 'Proprietary 2.4 GHz RF ceiling light — protocol unknown',
    transport: 'rf',
    hubId: 'rf-bridge',
    feedback: 'none',
    capabilities: RF_CEILING,
    profileStatus: 'provisional',
    aliases: ['desk light', 'desk'],
    groupIds: ['ceiling'],
    simulated: true,
    notes:
      'Provisional profile. One-way: state is assumed at best. Colour is fixed; brightness only.',
  },
  {
    id: 'L03',
    name: 'Suspended aquarium light',
    location: 'Above the aquarium',
    kind: 'light',
    controller: 'RF ceiling light (L03)',
    model: 'Proprietary 2.4 GHz RF ceiling light — protocol unknown',
    transport: 'rf',
    hubId: 'rf-bridge',
    feedback: 'none',
    capabilities: RF_CEILING,
    profileStatus: 'provisional',
    aliases: ['aquarium light', 'tank light', 'fish tank'],
    groupIds: ['ceiling'],
    simulated: true,
    notes:
      'The suspended ceiling light above the tank, not a light of the aquarium itself (L11 is retired). Provisional; one-way.',
  },
  {
    id: 'L04',
    name: 'Middle ceiling light',
    location: 'Ceiling, centre',
    kind: 'light',
    controller: 'RF ceiling light (L04)',
    model: 'Proprietary 2.4 GHz RF ceiling light — protocol unknown',
    transport: 'rf',
    hubId: 'rf-bridge',
    feedback: 'none',
    capabilities: RF_CEILING,
    profileStatus: 'provisional',
    aliases: ['middle light', 'main light', 'ceiling two'],
    groupIds: ['ceiling'],
    simulated: true,
    notes:
      'Provisional profile. One-way: state is assumed at best. Colour is fixed; brightness only.',
  },
  {
    id: 'L05',
    name: 'Monitor LED bars',
    location: 'Behind the monitor',
    kind: 'light',
    controller: 'IR LED controller (L05)',
    model: 'IR LED controller — model unknown',
    transport: 'ir',
    hubId: 'broadlink-rm4',
    feedback: 'none',
    capabilities: IR_LED_RGB,
    profileStatus: 'provisional',
    aliases: ['monitor lights', 'monitor bars', 'bias light'],
    groupIds: ['accents'],
    simulated: true,
    notes: 'Light bars behind the monitor. One-way infrared; remote buttons unknown.',
  },
  {
    id: 'L06',
    name: 'Under-bed LED strip',
    location: 'Under the bed',
    kind: 'light',
    controller: 'Govee H617A',
    model: 'Govee H617A RGBIC LED strip',
    transport: 'ble',
    hubId: 'ble',
    feedback: 'readback',
    capabilities: GOVEE,
    profileStatus: 'provisional',
    aliases: ['bed lights', 'under-bed strip', 'bed strip', 'led strip', 'govee'],
    groupIds: ['accents'],
    simulated: true,
    notes:
      'Read-back over Bluetooth is unverified. A successful Bluetooth write alone is not treated as confirmation.',
  },
  {
    id: 'L07',
    name: 'Right poster light',
    location: 'Poster wall, right',
    kind: 'light',
    controller: 'IR picture light (L07)',
    model: 'IR LED picture light — model unknown',
    transport: 'ir',
    hubId: 'broadlink-rm4',
    feedback: 'none',
    capabilities: IR_POSTER_RGB,
    profileStatus: 'provisional',
    aliases: ['right poster', 'poster right'],
    groupIds: ['posters'],
    simulated: true,
    notes:
      'Picture light over the right poster (facing the posters). Controller unknown: the three poster lights may share one remote; map them to one device if so. Modelled with a power toggle (unconfirmed).',
  },
  {
    id: 'L08',
    name: 'Middle poster light',
    location: 'Poster wall, middle',
    kind: 'light',
    controller: 'IR picture light (L08)',
    model: 'IR LED picture light — model unknown',
    transport: 'ir',
    hubId: 'broadlink-rm4',
    feedback: 'none',
    capabilities: IR_POSTER_RGB,
    profileStatus: 'provisional',
    aliases: ['middle poster', 'poster middle'],
    groupIds: ['posters'],
    simulated: true,
    notes:
      'Picture light over the middle poster (facing the posters). Controller unknown: the three poster lights may share one remote; map them to one device if so. Modelled with a power toggle (unconfirmed).',
  },
  {
    id: 'L09',
    name: 'Left poster light',
    location: 'Poster wall, left',
    kind: 'light',
    controller: 'IR picture light (L09)',
    model: 'IR LED picture light — model unknown',
    transport: 'ir',
    hubId: 'broadlink-rm4',
    feedback: 'none',
    capabilities: IR_POSTER_RGB,
    profileStatus: 'provisional',
    aliases: ['left poster', 'poster left'],
    groupIds: ['posters'],
    simulated: true,
    notes:
      'Picture light over the left poster (facing the posters). Controller unknown: the three poster lights may share one remote; map them to one device if so. Modelled with a power toggle (unconfirmed).',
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
    deviceIds: ['L01', 'L02', 'L03', 'L04'],
  },
  {
    id: 'accents',
    name: 'Accents',
    icon: 'sparkles',
    deviceIds: ['L05', 'L06'],
  },
  {
    id: 'posters',
    name: 'Poster wall',
    icon: 'frame',
    deviceIds: ['L09', 'L08', 'L07'],
  },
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
