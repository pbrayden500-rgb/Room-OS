/** Default content for a fresh simulated installation. All values are prototype defaults. */
import type { Routine, Scene, Settings } from '../contracts/schemas'
import { DEVICES, IR_PRESETS } from './profiles'
import type { LightValues } from './lightLogic'

const T0 = '2026-12-07T00:00:00.000Z'
const preset = (name: string) => ({ ...IR_PRESETS.find((p) => p.name === name)!.rgb })

export const DEFAULT_SCENES: Scene[] = [
  {
    id: 'scene-gaming',
    name: 'Gaming',
    icon: 'gamepad-2',
    builtIn: true,
    favorite: true,
    actions: [
      { deviceId: 'L-03', patch: { power: true, brightness: 70, color: { r: 0, g: 200, b: 180 } } },
      { deviceId: 'L-01', patch: { power: true, brightness: 80, color: preset('Red') } },
      { deviceId: 'L-02', patch: { power: true, brightness: 40, color: preset('Violet') } },
      { deviceId: 'L-06', patch: { power: true, brightness: 20, colorTemp: 3000 } },
      { deviceId: 'L-04', patch: { power: false } },
      { deviceId: 'L-05', patch: { power: false } },
      { deviceId: 'L-07', patch: { power: false } },
    ],
    updatedAt: T0,
    lastUsedAt: null,
  },
  {
    id: 'scene-movie',
    name: 'Movie',
    icon: 'film',
    builtIn: true,
    favorite: true,
    actions: [
      { deviceId: 'L-03', patch: { power: true, brightness: 25, color: { r: 30, g: 50, b: 200 } } },
      { deviceId: 'L-02', patch: { power: true, brightness: 20, color: preset('Warm white') } },
      { deviceId: 'L-01', patch: { power: false } },
      { deviceId: 'L-04', patch: { power: false } },
      { deviceId: 'L-05', patch: { power: false } },
      { deviceId: 'L-06', patch: { power: false } },
      { deviceId: 'L-07', patch: { power: false } },
    ],
    updatedAt: T0,
    lastUsedAt: null,
  },
  {
    id: 'scene-study',
    name: 'Study',
    icon: 'book-open',
    builtIn: true,
    favorite: true,
    actions: [
      { deviceId: 'L-04', patch: { power: true, brightness: 80, colorTemp: 4000 } },
      { deviceId: 'L-05', patch: { power: true, brightness: 80, colorTemp: 4000 } },
      { deviceId: 'L-06', patch: { power: true, brightness: 100, colorTemp: 4000 } },
      { deviceId: 'L-03', patch: { power: false } },
      { deviceId: 'L-01', patch: { power: false } },
      { deviceId: 'L-02', patch: { power: false } },
    ],
    updatedAt: T0,
    lastUsedAt: null,
  },
  {
    id: 'scene-relax',
    name: 'Relax',
    icon: 'coffee',
    builtIn: true,
    favorite: true,
    actions: [
      {
        deviceId: 'L-03',
        patch: { power: true, brightness: 40, color: { r: 255, g: 140, b: 40 } },
      },
      { deviceId: 'L-02', patch: { power: true, brightness: 40, color: preset('Warm white') } },
      { deviceId: 'L-06', patch: { power: true, brightness: 30, colorTemp: 3000 } },
      { deviceId: 'L-04', patch: { power: false } },
      { deviceId: 'L-05', patch: { power: false } },
      { deviceId: 'L-01', patch: { power: false } },
    ],
    updatedAt: T0,
    lastUsedAt: null,
  },
  {
    id: 'scene-sleep',
    name: 'Sleep',
    icon: 'moon',
    builtIn: true,
    favorite: true,
    actions: [
      { deviceId: 'L-03', patch: { power: true, brightness: 8, color: { r: 255, g: 80, b: 20 } } },
      { deviceId: 'L-01', patch: { power: false } },
      { deviceId: 'L-02', patch: { power: false } },
      { deviceId: 'L-04', patch: { power: false } },
      { deviceId: 'L-05', patch: { power: false } },
      { deviceId: 'L-06', patch: { power: false } },
      { deviceId: 'L-07', patch: { power: false } },
    ],
    updatedAt: T0,
    lastUsedAt: null,
  },
  {
    id: 'scene-morning',
    name: 'Morning',
    icon: 'sunrise',
    builtIn: true,
    favorite: true,
    actions: [
      { deviceId: 'L-04', patch: { power: true, brightness: 100, colorTemp: 6000 } },
      { deviceId: 'L-05', patch: { power: true, brightness: 100, colorTemp: 6000 } },
      { deviceId: 'L-07', patch: { power: true, brightness: 60, colorTemp: 4000 } },
      { deviceId: 'L-03', patch: { power: true, brightness: 60, colorTemp: 5000 } },
    ],
    updatedAt: T0,
    lastUsedAt: null,
  },
]

export const DEFAULT_ROUTINES: Routine[] = [
  {
    id: 'routine-wake',
    name: 'Weekday wake-up',
    enabled: true,
    trigger: { type: 'time', time: '07:00', days: [1, 2, 3, 4, 5] },
    conditions: [],
    actions: [{ type: 'scene', sceneId: 'scene-morning' }],
    options: { catchUpMin: 10, skipNext: false, pausedUntil: null },
    createdAt: T0,
    updatedAt: T0,
  },
  {
    id: 'routine-lights-out',
    name: 'Lights out',
    enabled: true,
    trigger: { type: 'time', time: '23:30', days: [0, 1, 2, 3, 4, 5, 6] },
    conditions: [],
    actions: [{ type: 'allOff' }],
    options: { catchUpMin: 10, skipNext: false, pausedUntil: null },
    createdAt: T0,
    updatedAt: T0,
  },
  {
    id: 'routine-sunset',
    name: 'Sunset glow',
    enabled: false,
    trigger: { type: 'sun', event: 'sunset', offsetMin: -15, days: [0, 1, 2, 3, 4, 5, 6] },
    conditions: [{ type: 'anyLightOn', value: false }],
    actions: [{ type: 'scene', sceneId: 'scene-relax' }],
    options: { catchUpMin: 10, skipNext: false, pausedUntil: null },
    createdAt: T0,
    updatedAt: T0,
  },
]

export const DEFAULT_SETTINGS: Settings = {
  homeName: 'Bedroom',
  display: {
    brightness: 70,
    sleepAfterWallSec: 120,
    sleepAfterBatterySec: 30,
    dimBeforeSleep: true,
    dimLevel: 20,
    ambientClock: true,
    ambientMinutes: 1,
    nightDim: { enabled: true, from: '22:00', to: '07:00', level: 30 },
  },
  units: { temperature: 'C', clock: '24h' },
  assistant: { enabled: true },
  pinOnPanel: true,
  sun: { sunrise: '07:15', sunset: '17:20', source: 'simulated' },
}

const off = (over: Partial<LightValues> = {}): LightValues => ({
  power: false,
  brightness: 60,
  mode: 'white',
  color: { r: 255, g: 180, b: 110 },
  colorTemp: 3000,
  effect: null,
  ...over,
})

/** Physical starting values. L-02's believed state starts unknown to show that state. */
export const INITIAL_TRUTH: Record<string, LightValues> = {
  'L-04': off({ colorTemp: 4000, brightness: 80 }),
  'L-05': off({ colorTemp: 4000, brightness: 80 }),
  'L-06': off({ power: true, brightness: 40, colorTemp: 3000 }),
  'L-07': off({ colorTemp: 4000 }),
  'L-03': off({ power: true, brightness: 55, mode: 'color', color: { r: 255, g: 140, b: 40 } }),
  'L-01': off({ power: true, brightness: 60, mode: 'color', color: { r: 255, g: 150, b: 20 } }),
  'L-02': off({ power: true, brightness: 40, mode: 'color', color: { r: 255, g: 180, b: 110 } }),
}

export const UNKNOWN_AT_START = new Set(['L-02'])

export function defaultDeviceIds(): string[] {
  return DEVICES.map((d) => d.id)
}
