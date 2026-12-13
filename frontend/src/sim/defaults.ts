/** Default content for a fresh simulated installation. All values are prototype defaults. */
import type { Routine, Scene, Settings } from '../contracts/schemas'
import { DEVICES } from './profiles'
import type { LightValues } from './lightLogic'

const T0 = '2026-12-07T00:00:00.000Z'

export const DEFAULT_SCENES: Scene[] = [
  {
    id: 'scene-gaming',
    name: 'Gaming',
    icon: 'gamepad-2',
    builtIn: true,
    favorite: true,
    actions: [
      {
        deviceId: 'L06',
        patch: {
          power: true,
          brightness: 70,
          color: {
            r: 0,
            g: 200,
            b: 180,
          },
        },
      },
      {
        deviceId: 'L05',
        patch: {
          power: true,
          brightness: 80,
          color: {
            r: 255,
            g: 0,
            b: 0,
          },
        },
      },
      {
        deviceId: 'L07',
        patch: {
          power: true,
          brightness: 40,
          color: {
            r: 130,
            g: 0,
            b: 255,
          },
        },
      },
      {
        deviceId: 'L02',
        patch: {
          power: true,
          brightness: 20,
        },
      },
      {
        deviceId: 'L04',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L01',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L03',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L08',
        patch: {
          power: true,
          brightness: 40,
          color: {
            r: 130,
            g: 0,
            b: 255,
          },
        },
      },
      {
        deviceId: 'L09',
        patch: {
          power: true,
          brightness: 40,
          color: {
            r: 130,
            g: 0,
            b: 255,
          },
        },
      },
    ],
    updatedAt: '2026-12-07T00:00:00.000Z',
    lastUsedAt: null,
  },
  {
    id: 'scene-movie',
    name: 'Movie night',
    icon: 'film',
    builtIn: true,
    favorite: true,
    actions: [
      {
        deviceId: 'L01',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L02',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L03',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L04',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L05',
        patch: {
          power: true,
          brightness: 80,
          color: {
            r: 89,
            g: 149,
            b: 255,
          },
        },
      },
      {
        deviceId: 'L06',
        patch: {
          power: true,
          brightness: 50,
          color: {
            r: 63,
            g: 137,
            b: 255,
          },
        },
      },
      {
        deviceId: 'L07',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L08',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L09',
        patch: {
          power: false,
        },
      },
    ],
    updatedAt: '2026-12-13T00:00:00.000Z',
    lastUsedAt: null,
  },
  {
    id: 'scene-study',
    name: 'Study',
    icon: 'book-open',
    builtIn: true,
    favorite: true,
    actions: [
      {
        deviceId: 'L04',
        patch: {
          power: true,
          brightness: 80,
        },
      },
      {
        deviceId: 'L01',
        patch: {
          power: true,
          brightness: 80,
        },
      },
      {
        deviceId: 'L02',
        patch: {
          power: true,
          brightness: 100,
        },
      },
      {
        deviceId: 'L06',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L05',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L07',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L08',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L09',
        patch: {
          power: false,
        },
      },
    ],
    updatedAt: '2026-12-07T00:00:00.000Z',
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
        deviceId: 'L06',
        patch: {
          power: true,
          brightness: 40,
          color: {
            r: 255,
            g: 140,
            b: 40,
          },
        },
      },
      {
        deviceId: 'L07',
        patch: {
          power: true,
          brightness: 40,
          color: {
            r: 255,
            g: 180,
            b: 110,
          },
        },
      },
      {
        deviceId: 'L02',
        patch: {
          power: true,
          brightness: 30,
        },
      },
      {
        deviceId: 'L04',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L01',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L05',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L08',
        patch: {
          power: true,
          brightness: 40,
          color: {
            r: 255,
            g: 180,
            b: 110,
          },
        },
      },
      {
        deviceId: 'L09',
        patch: {
          power: true,
          brightness: 40,
          color: {
            r: 255,
            g: 180,
            b: 110,
          },
        },
      },
    ],
    updatedAt: '2026-12-07T00:00:00.000Z',
    lastUsedAt: null,
  },
  {
    id: 'scene-sleep',
    name: 'Sleep',
    icon: 'moon',
    builtIn: true,
    favorite: true,
    actions: [
      {
        deviceId: 'L06',
        patch: {
          power: true,
          brightness: 8,
          color: {
            r: 255,
            g: 80,
            b: 20,
          },
        },
      },
      {
        deviceId: 'L05',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L07',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L04',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L01',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L02',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L03',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L08',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L09',
        patch: {
          power: false,
        },
      },
    ],
    updatedAt: '2026-12-07T00:00:00.000Z',
    lastUsedAt: null,
  },
  {
    id: 'scene-morning',
    name: 'Morning',
    icon: 'sunrise',
    builtIn: true,
    favorite: true,
    actions: [
      {
        deviceId: 'L04',
        patch: {
          power: true,
          brightness: 100,
        },
      },
      {
        deviceId: 'L01',
        patch: {
          power: true,
          brightness: 100,
        },
      },
      {
        deviceId: 'L03',
        patch: {
          power: true,
          brightness: 60,
        },
      },
      {
        deviceId: 'L06',
        patch: {
          power: true,
          brightness: 60,
          colorTemp: 5000,
        },
      },
    ],
    updatedAt: '2026-12-07T00:00:00.000Z',
    lastUsedAt: null,
  },
  {
    id: 'scene-evening',
    name: 'Evening',
    icon: 'sunset',
    builtIn: true,
    favorite: true,
    actions: [
      {
        deviceId: 'L01',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L02',
        patch: {
          power: true,
          brightness: 60,
        },
      },
      {
        deviceId: 'L03',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L04',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L05',
        patch: {
          power: true,
          brightness: 60,
          color: {
            r: 252,
            g: 253,
            b: 255,
          },
        },
      },
      {
        deviceId: 'L06',
        patch: {
          power: true,
          brightness: 40,
          color: {
            r: 255,
            g: 173,
            b: 80,
          },
        },
      },
      {
        deviceId: 'L07',
        patch: {
          power: true,
          brightness: 80,
          color: {
            r: 255,
            g: 218,
            b: 173,
          },
        },
      },
      {
        deviceId: 'L08',
        patch: {
          power: true,
          brightness: 80,
          color: {
            r: 255,
            g: 218,
            b: 173,
          },
        },
      },
      {
        deviceId: 'L09',
        patch: {
          power: true,
          brightness: 80,
          color: {
            r: 255,
            g: 218,
            b: 173,
          },
        },
      },
    ],
    updatedAt: '2026-12-13T00:00:00.000Z',
    lastUsedAt: null,
  },
  {
    id: 'scene-poster-showcase',
    name: 'Poster showcase',
    icon: 'frame',
    builtIn: true,
    favorite: true,
    actions: [
      {
        deviceId: 'L01',
        patch: {
          power: true,
          brightness: 30,
        },
      },
      {
        deviceId: 'L02',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L03',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L04',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L05',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L06',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L07',
        patch: {
          power: true,
          brightness: 100,
          color: {
            r: 255,
            g: 63,
            b: 39,
          },
        },
      },
      {
        deviceId: 'L08',
        patch: {
          power: true,
          brightness: 100,
          color: {
            r: 255,
            g: 255,
            b: 255,
          },
        },
      },
      {
        deviceId: 'L09',
        patch: {
          power: true,
          brightness: 100,
          color: {
            r: 48,
            g: 108,
            b: 255,
          },
        },
      },
    ],
    updatedAt: '2026-12-13T00:00:00.000Z',
    lastUsedAt: null,
  },
  {
    id: 'scene-mixed-colours',
    name: 'Mixed colours',
    icon: 'palette',
    builtIn: true,
    favorite: true,
    actions: [
      {
        deviceId: 'L01',
        patch: {
          power: true,
          brightness: 50,
        },
      },
      {
        deviceId: 'L02',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L03',
        patch: {
          power: false,
        },
      },
      {
        deviceId: 'L04',
        patch: {
          power: true,
          brightness: 50,
        },
      },
      {
        deviceId: 'L05',
        patch: {
          power: true,
          brightness: 100,
          color: {
            r: 89,
            g: 255,
            b: 108,
          },
        },
      },
      {
        deviceId: 'L06',
        patch: {
          power: true,
          brightness: 100,
          color: {
            r: 255,
            g: 63,
            b: 218,
          },
        },
      },
      {
        deviceId: 'L07',
        patch: {
          power: true,
          brightness: 100,
          color: {
            r: 255,
            g: 56,
            b: 39,
          },
        },
      },
      {
        deviceId: 'L08',
        patch: {
          power: true,
          brightness: 100,
          color: {
            r: 63,
            g: 255,
            b: 89,
          },
        },
      },
      {
        deviceId: 'L09',
        patch: {
          power: true,
          brightness: 100,
          color: {
            r: 56,
            g: 97,
            b: 255,
          },
        },
      },
    ],
    updatedAt: '2026-12-13T00:00:00.000Z',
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
  units: { temperature: 'F', clock: '12h' },
  sun: { sunrise: '07:15', sunset: '17:20', source: 'simulated' },
}

/** Physical starting values. L07's believed state starts unknown to show that state. */
export const INITIAL_TRUTH: Record<string, LightValues> = {
  L01: {
    power: false,
    brightness: 80,
    mode: 'white',
    color: {
      r: 255,
      g: 180,
      b: 110,
    },
    colorTemp: 4000,
    effect: null,
  },
  L02: {
    power: true,
    brightness: 40,
    mode: 'white',
    color: {
      r: 255,
      g: 180,
      b: 110,
    },
    colorTemp: 3000,
    effect: null,
  },
  L03: {
    power: false,
    brightness: 60,
    mode: 'white',
    color: {
      r: 255,
      g: 180,
      b: 110,
    },
    colorTemp: 4000,
    effect: null,
  },
  L04: {
    power: false,
    brightness: 80,
    mode: 'white',
    color: {
      r: 255,
      g: 180,
      b: 110,
    },
    colorTemp: 4000,
    effect: null,
  },
  L05: {
    power: true,
    brightness: 60,
    mode: 'color',
    color: {
      r: 255,
      g: 150,
      b: 20,
    },
    colorTemp: 3000,
    effect: null,
  },
  L06: {
    power: true,
    brightness: 55,
    mode: 'color',
    color: {
      r: 255,
      g: 140,
      b: 40,
    },
    colorTemp: 3000,
    effect: null,
  },
  L07: {
    power: true,
    brightness: 40,
    mode: 'color',
    color: {
      r: 255,
      g: 180,
      b: 110,
    },
    colorTemp: 3000,
    effect: null,
  },
  L08: {
    power: true,
    brightness: 40,
    mode: 'color',
    color: {
      r: 255,
      g: 180,
      b: 110,
    },
    colorTemp: 3000,
    effect: null,
  },
  L09: {
    power: true,
    brightness: 40,
    mode: 'color',
    color: {
      r: 255,
      g: 180,
      b: 110,
    },
    colorTemp: 3000,
    effect: null,
  },
}

export const UNKNOWN_AT_START = new Set(['L07'])

export function defaultDeviceIds(): string[] {
  return DEVICES.map((d) => d.id)
}
