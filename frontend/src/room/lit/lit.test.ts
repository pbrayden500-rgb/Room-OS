import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { placeTargets } from './LitRoom'
import { describe, expect, it } from 'vitest'
import { HitMask, pickSize } from './AtlasRenderer'
import {
  gainsFor,
  linearToRgb,
  rgbToLinearNormalized,
  srgbToLinear,
  stepGains,
  zoneLightFromLook,
  zoneLightFromPreset,
} from './gains'
import { LightingPackage, loadLightingPackage, ZONE_IDS } from './package'
import type { DeviceLook } from '../lightModel'

const synthetic = JSON.parse(
  // Vitest runs from the frontend folder.
  readFileSync(resolve(process.cwd(), 'public/room/synthetic/dashboard.json'), 'utf8'),
) as Record<string, unknown>

const look = (over: Partial<DeviceLook>): DeviceLook => ({
  deviceId: 'L05',
  status: 'on',
  confidence: 'assumed',
  pending: false,
  color: { r: 255, g: 255, b: 255 },
  intensity: 1,
  brightness: 100,
  effect: null,
  text: 'On',
  ...over,
})

describe('colour conversion', () => {
  it('uses the sRGB transfer function', () => {
    expect(srgbToLinear(0)).toBe(0)
    expect(srgbToLinear(255)).toBeCloseTo(1, 6)
    expect(srgbToLinear(128)).toBeCloseTo(0.2158605, 6)
  })
  it('normalizes so the largest channel is 1', () => {
    const [r, g, b] = rgbToLinearNormalized({ r: 255, g: 128, b: 0 })
    expect(r).toBe(1)
    expect(g).toBeCloseTo(0.2158605, 6)
    expect(b).toBe(0)
    expect(rgbToLinearNormalized({ r: 0, g: 0, b: 0 })).toEqual([0, 0, 0])
    // a dim colour is the same hue as the bright one: brightness lives in the slider
    expect(rgbToLinearNormalized({ r: 64, g: 0, b: 0 })).toEqual([1, 0, 0])
  })
  it('round-trips B13 preset colours through 8-bit sRGB within 1 %', () => {
    for (const c of [
      [1, 0.75, 0.5],
      [0.1, 0.3, 1],
      [1, 0.05, 0.02],
    ] as const) {
      const back = rgbToLinearNormalized(linearToRgb([...c]))
      back.forEach((v, i) => expect(Math.abs(v - c[i]!)).toBeLessThan(0.01))
    }
  })
})

describe('gains', () => {
  it('adds Ambient once and nothing for lights that are off', () => {
    const g = gainsFor({})
    expect(Array.from(g.slice(0, 3))).toEqual([1, 1, 1])
    expect(g.slice(3).every((v) => v === 0)).toBe(true)
    expect(g.length).toBe(33)
  })
  it('multiplies RGB zones by brightness × linear colour', () => {
    const g = gainsFor({ L05: { on: true, brightness: 0.5, color: [1, 0.5, 0] } })
    const i = 3 * (ZONE_IDS.indexOf('L05') + 1)
    expect(Array.from(g.slice(i, i + 3))).toEqual([0.5, 0.25, 0])
  })
  it('never tints fixed-colour zones (L01–L04)', () => {
    const g = gainsFor({ L02: { on: true, brightness: 0.6, color: [1, 0, 0] } })
    const i = 3 * (ZONE_IDS.indexOf('L02') + 1)
    expect(Array.from(g.slice(i, i + 3)).map((v) => +v.toFixed(5))).toEqual([0.6, 0.6, 0.6])
  })
  it('leaves the unused slot at zero (retired zones)', () => {
    const all = Object.fromEntries(
      ZONE_IDS.map((z) => [z, { on: true, brightness: 1, color: [1, 1, 1] }]),
    )
    expect(Array.from(gainsFor(all).slice(30))).toEqual([0, 0, 0])
  })
  it('follows device looks: only lights believed on contribute', () => {
    expect(zoneLightFromLook(look({ brightness: 40 }))).toMatchObject({ on: true, brightness: 0.4 })
    for (const status of ['off', 'unknown', 'offline'] as const)
      expect(zoneLightFromLook(look({ status })).on).toBe(false)
    expect(zoneLightFromLook(undefined).on).toBe(false)
  })
  it('reads presets as published', () => {
    expect(zoneLightFromPreset({ on: true, brightness: 0.3, color_linear: null })).toEqual({
      on: true,
      brightness: 0.3,
      color: [1, 1, 1],
    })
  })
  it('steps towards the target and reports when it arrives', () => {
    const from = new Float32Array(33)
    const to = gainsFor({ L01: { on: true, brightness: 1, color: [1, 1, 1] } })
    let n = 0
    while (!stepGains(from, to, 0.35)) n++
    expect(n).toBeGreaterThan(3)
    expect(n).toBeLessThan(40)
    expect(Array.from(from)).toEqual(Array.from(to))
  })
})

describe('asset size', () => {
  it('matches the Dashboard rule: 960 above 600 device px when the GPU allows it', () => {
    expect(pickSize([480, 960], 480, 1, 16384)).toBe(480)
    expect(pickSize([480, 960], 600, 1, 16384)).toBe(480)
    expect(pickSize([480, 960], 520, 1.25, 16384)).toBe(960)
    expect(pickSize([480, 960], 520, 1.25, 2048)).toBe(480)
    expect(pickSize([480, 960], 520, 1.25, 3840)).toBe(960)
    expect(pickSize([960], 520, 1, 2048)).toBe(960) // nothing fits: smallest, let it fail loudly
  })
})

describe('hit mask', () => {
  it('maps red = 1 + zone index, 0 = nothing', () => {
    const red = new Uint8Array([0, 5, 0, 9])
    const m = new HitMask(red, 2, 2)
    expect(m.at(0.1, 0.1)).toBeNull()
    expect(m.at(0.9, 0.1)).toBe(4)
    expect(m.at(0.9, 0.9)).toBe(8)
    expect(m.at(1.2, 0.1)).toBeNull()
  })
})

describe('lighting package', () => {
  it('accepts the synthetic package', () => {
    expect(LightingPackage.safeParse(synthetic).success).toBe(true)
  })
  it('rejects a package with a retired zone back in or poster order changed', () => {
    const bad = structuredClone(synthetic) as {
      zone_order: string[]
      poster_group: { order_left_to_right: string[] }
      retired_ids: Record<string, string>
    }
    bad.zone_order = [...bad.zone_order.slice(0, 8), 'L11']
    expect(LightingPackage.safeParse(bad).success).toBe(false)
    const flipped = structuredClone(synthetic) as typeof bad
    flipped.poster_group.order_left_to_right = ['L07', 'L08', 'L09']
    expect(LightingPackage.safeParse(flipped).success).toBe(false)
    const unretired = structuredClone(synthetic) as typeof bad
    delete unretired.retired_ids.L11
    expect(LightingPackage.safeParse(unretired).success).toBe(false)
  })
  it('reports a missing package instead of throwing', async () => {
    const f = (async () => new Response('', { status: 404 })) as typeof fetch
    expect((await loadLightingPackage('room-private/b13', f)).status).toBe('missing')
    const broken = (async () => new Response('{}', { status: 200 })) as typeof fetch
    expect((await loadLightingPackage('x', broken)).status).toBe('invalid')
    const down = (async () => {
      throw new TypeError('offline')
    }) as typeof fetch
    expect((await loadLightingPackage('x', down)).status).toBe('unreachable')
  })
})

describe('placeTargets', () => {
  const defs = {
    L02: { policy: 'status_marker', hotspot_norm: [0.72, 0.4] },
    L05: { policy: 'light', hotspot_norm: [0.8, 0.44] },
    L01: { policy: 'status_marker', hotspot_norm: [0.3, 0.47] },
  }
  it('keeps the layout size when the room is large', () => {
    const out = placeTargets(['L01', 'L02', 'L05'], defs, 576, 60)
    expect(out.map((t) => t.z).sort()).toEqual(['L01', 'L02', 'L05'])
    expect(Math.min(...out.map((t) => t.size))).toBeGreaterThanOrEqual(24)
    for (const a of out)
      for (const b of out)
        if (a !== b) {
          const d = Math.max(Math.abs(a.h[0] - b.h[0]), Math.abs(a.h[1] - b.h[1])) * 576
          expect(d).toBeGreaterThanOrEqual(Math.min(a.size, b.size))
        }
  })
  it('leaves a crowded light to the hit mask in a small room, markers first', () => {
    const out = placeTargets(['L05', 'L02', 'L01'], defs, 200, 60)
    expect(out.map((t) => t.z)).toEqual(['L02', 'L01'])
    expect(out.every((t) => t.size >= 24)).toBe(true)
  })
})
