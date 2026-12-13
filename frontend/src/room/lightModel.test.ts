import { describe, expect, it } from 'vitest'
import type { DeviceState } from '../contracts/schemas'
import { DEVICES } from '../sim/profiles'
import { ASSUMED_FACTOR, DAYLIGHT_FACTOR, describeLook, deviceLook, isDaytime } from './lightModel'

const dev = (id: string) => DEVICES.find((d) => d.id === id)!
const st = (over: Partial<DeviceState>): DeviceState => ({
  deviceId: 'L06',
  online: true,
  power: true,
  brightness: 100,
  mode: 'color',
  color: { r: 0, g: 0, b: 255 },
  colorTemp: null,
  effect: null,
  confidence: 'confirmed',
  source: 'panel',
  updatedAt: '2026-12-07T00:00:00.000Z',
  pending: null,
  lastError: null,
  ...over,
})

describe('device look', () => {
  it('shows confirmed lights at full intensity and assumed ones dimmer', () => {
    expect(deviceLook(dev('L06'), st({})).intensity).toBeCloseTo(1)
    expect(deviceLook(dev('L06'), st({ confidence: 'assumed' })).intensity).toBeCloseTo(
      ASSUMED_FACTOR,
    )
    expect(deviceLook(dev('L06'), st({}), { daylight: true }).intensity).toBeCloseTo(
      DAYLIGHT_FACTOR,
    )
  })

  it('never lights the image for off, unknown or offline lights', () => {
    expect(deviceLook(dev('L06'), st({ power: false }))).toMatchObject({
      status: 'off',
      intensity: 0,
    })
    expect(deviceLook(dev('L07'), st({ power: null, confidence: 'unknown' }))).toMatchObject({
      status: 'unknown',
      intensity: 0,
    })
    expect(deviceLook(dev('L06'), st({ online: false }))).toMatchObject({
      status: 'offline',
      intensity: 0,
    })
    expect(deviceLook(dev('L06'), undefined).status).toBe('unknown')
  })

  it('moves towards the requested state while a command is pending', () => {
    const look = deviceLook(
      dev('L04'),
      st({
        deviceId: 'L04',
        power: false,
        confidence: 'assumed',
        pending: {
          commandId: 'c1',
          requested: { power: true, brightness: 40 },
          stage: 'sending',
          since: '2026-12-07T00:00:00.000Z',
        },
      }),
    )
    expect(look).toMatchObject({ status: 'on', pending: true, brightness: 40, text: 'On · 40%' })
  })

  it('names effects and gives them a static colour (no flashing)', () => {
    const look = deviceLook(dev('L06'), st({ mode: 'effect', effect: 'rainbow' }))
    expect(look.text).toBe('On · Rainbow')
    expect(look.color).toEqual({ r: 200, g: 90, b: 255 })
  })

  it('describes state for screen readers without relying on colour', () => {
    expect(
      describeLook(
        'Under-bed LED strip',
        deviceLook(dev('L06'), st({ brightness: 60, confidence: 'assumed' })),
      ),
    ).toBe('Under-bed LED strip, on, 60%, assumed')
    expect(
      describeLook(
        'Right poster light',
        deviceLook(dev('L07'), st({ power: null, confidence: 'unknown' })),
      ),
    ).toBe('Right poster light, unknown')
  })

  it('decides day or night from sunrise and sunset', () => {
    const sun = { sunrise: '07:15', sunset: '17:20' }
    expect(isDaytime(new Date(2026, 11, 7, 12).getTime(), sun)).toBe(true)
    expect(isDaytime(new Date(2026, 11, 7, 17, 30).getTime(), sun)).toBe(false)
    expect(isDaytime(new Date(2026, 11, 7, 6).getTime(), sun)).toBe(false)
  })
})
