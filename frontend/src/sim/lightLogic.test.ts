import { describe, expect, it } from 'vitest'
import type { Device, DeviceState } from '../contracts/schemas'
import {
  applyToState,
  applyToValues,
  differs,
  normalizePatch,
  steppedValues,
  type LightValues,
} from './lightLogic'
import { DEVICES, IR_PRESETS } from './profiles'

const dev = (id: string): Device => DEVICES.find((d) => d.id === id)!
const RF = dev('L04')
const GOVEE = dev('L06')
const IR_A = dev('L05')
// Capability modes the B13 profiles no longer use but the model still supports (a real IR
// remote may offer only preset colours; an RF light may turn out to have white presets).
const IR_PRESET_COLOURS: Device = {
  ...IR_A,
  capabilities: { ...IR_A.capabilities, color: { mode: 'presets', presets: IR_PRESETS } },
}
const RF_WHITE: Device = {
  ...RF,
  capabilities: {
    ...RF.capabilities,
    colorTemp: { mode: 'presets', minK: 3000, maxK: 6000, presets: [3000, 4000, 6000] },
  },
}

const values: LightValues = {
  power: true,
  brightness: 50,
  mode: 'color',
  color: { r: 255, g: 0, b: 0 },
  colorTemp: 3000,
  effect: null,
}

const unknownState: DeviceState = {
  deviceId: 'L07',
  online: true,
  power: null,
  brightness: null,
  mode: null,
  color: null,
  colorTemp: null,
  effect: null,
  confidence: 'unknown',
  source: 'restart',
  updatedAt: '2026-12-07T00:00:00.000Z',
  pending: null,
  lastError: null,
}

describe('normalizePatch (capability checks)', () => {
  it('snaps stepped brightness and explains the change', () => {
    expect(steppedValues(10, 100, 10)).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
    const r = normalizePatch(RF, { brightness: 47 })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.patch).toEqual({ brightness: 50, power: true })
    expect(r.notes[0]).toMatch(/rounded to 50%/)
  })

  it('clamps continuous brightness without notes', () => {
    const r = normalizePatch(GOVEE, { brightness: 0 })
    expect(r.ok && r.patch.brightness).toBe(1)
    expect(r.ok && r.notes).toEqual([])
  })

  it('rejects features a device does not have', () => {
    const r = normalizePatch(RF, { color: { r: 0, g: 0, b: 255 } })
    expect(r).toEqual({
      ok: false,
      error: { code: 'unsupported', message: expect.stringMatching(/cannot show colours/) },
    })
    expect(normalizePatch(RF, { effect: 'rainbow' }).ok).toBe(false)
    expect(normalizePatch(IR_A, { colorTemp: 3000 }).ok).toBe(false)
  })

  it('snaps colours to the nearest IR remote preset', () => {
    const r = normalizePatch(IR_PRESET_COLOURS, { color: { r: 20, g: 40, b: 250 } })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.patch.color).toEqual({ r: 0, g: 0, b: 255 })
    expect(r.notes[0]).toMatch(/nearest remote colour: Blue/)
  })

  it('snaps white temperature to presets', () => {
    const r = normalizePatch(RF_WHITE, { colorTemp: 3400 })
    expect(r.ok && r.patch.colorTemp).toBe(3000)
    const g = normalizePatch(GOVEE, { colorTemp: 3400 })
    expect(g.ok && g.patch.colorTemp).toBe(3400)
  })

  it('implies power on for light settings but keeps explicit power', () => {
    expect(normalizePatch(GOVEE, { color: { r: 1, g: 2, b: 3 } })).toMatchObject({
      ok: true,
      patch: { power: true },
    })
    expect(normalizePatch(GOVEE, { brightness: 30, power: false })).toMatchObject({
      ok: true,
      patch: { power: false, brightness: 30 },
    })
    expect(normalizePatch(GOVEE, { effect: null })).toMatchObject({
      ok: true,
      patch: { effect: null },
    })
  })

  it('rejects colour and white together, and unknown effects', () => {
    expect(normalizePatch(GOVEE, { color: { r: 1, g: 2, b: 3 }, colorTemp: 3000 })).toMatchObject({
      ok: false,
      error: { code: 'invalid' },
    })
    expect(normalizePatch(GOVEE, { effect: 'disco' })).toMatchObject({
      ok: false,
      error: { code: 'unsupported' },
    })
  })
})

describe('applying patches', () => {
  it('switches modes on the physical values', () => {
    const white = applyToValues(values, { colorTemp: 4000 })
    expect(white).toMatchObject({ mode: 'white', colorTemp: 4000, effect: null })
    const fx = applyToValues(white, { effect: 'rainbow' })
    expect(fx).toMatchObject({ mode: 'effect', effect: 'rainbow' })
    expect(applyToValues(fx, { effect: null }).mode).toBe('color')
    expect(values.mode).toBe('color')
  })

  it('keeps unknown fields unknown in believed state', () => {
    const s = applyToState(unknownState, { power: true })
    expect(s.power).toBe(true)
    expect(s.brightness).toBeNull()
    expect(s.color).toBeNull()
    expect(unknownState.power).toBeNull()
  })

  it('detects drift between belief and truth', () => {
    const believed = {
      ...unknownState,
      power: true,
      brightness: 50,
      mode: 'color' as const,
      color: { r: 255, g: 0, b: 0 },
    }
    expect(differs(believed, values)).toBe(false)
    expect(differs({ ...believed, brightness: 51 }, values)).toBe(false)
    expect(differs({ ...believed, brightness: 70 }, values)).toBe(true)
    expect(differs({ ...believed, power: false }, values)).toBe(true)
    expect(differs(unknownState, values)).toBe(true)
    expect(
      differs({ ...believed, power: false }, { ...values, power: false, brightness: 10 }),
    ).toBe(false)
  })
})
