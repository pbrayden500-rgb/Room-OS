/**
 * Device state → compositor gains (docs/ROOM_ARTWORK_INTEGRATION.md §4).
 *
 * image = Ambient + Σ over zones that are on of brightness × colour × pass, in linear Rec.709.
 * Brightness is a direct linear multiplier (percent / 100). Fixed-colour zones (L01–L04) carry
 * their colour in the pass, so they get (1, 1, 1). RGB zones (L05–L09) multiply by the light's
 * colour converted from sRGB to linear and normalized so the largest channel is 1.
 */
import type { Rgb } from '../../contracts/schemas'
import type { DeviceLook } from '../lightModel'
import { MULTICOLOR_ZONES, ZONE_IDS, type PresetZone, type ZoneId } from './package'

export type Vec3 = [number, number, number]

/** What the compositor needs per zone. */
export interface ZoneLight {
  on: boolean
  /** 0…1 */
  brightness: number
  /** Linear, max channel 1. Ignored for fixed-colour zones. */
  color: Vec3
}

export function srgbToLinear(c8: number): number {
  const c = Math.min(255, Math.max(0, c8)) / 255
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

export function linearToSrgb8(v: number): number {
  const c = Math.min(1, Math.max(0, v))
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
  return Math.round(s * 255)
}

/** sRGB 8-bit colour → linear, normalized so the largest channel is 1 (black stays black). */
export function rgbToLinearNormalized({ r, g, b }: Rgb): Vec3 {
  const v: Vec3 = [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)]
  const m = Math.max(...v)
  return m > 0 ? [v[0] / m, v[1] / m, v[2] / m] : [0, 0, 0]
}

/** Linear colour (as in B13 presets) → the sRGB colour a device is asked for. */
export function linearToRgb([r, g, b]: Vec3): Rgb {
  return { r: linearToSrgb8(r), g: linearToSrgb8(g), b: linearToSrgb8(b) }
}

export const isMulticolor = (z: ZoneId) => MULTICOLOR_ZONES.includes(z)

/**
 * One zone's light from its device's look. Only a light believed to be on contributes; unknown
 * and offline lights add nothing (their markers say why). While a command is in flight the look
 * already shows the requested state, and it falls back when the command fails.
 */
export function zoneLightFromLook(look: DeviceLook | undefined): ZoneLight {
  if (!look || look.status !== 'on') return { on: false, brightness: 0, color: [1, 1, 1] }
  const b = look.brightness === null ? 1 : Math.min(100, Math.max(0, look.brightness)) / 100
  return { on: true, brightness: b, color: rgbToLinearNormalized(look.color) }
}

export function zoneLightFromPreset(p: PresetZone): ZoneLight {
  return { on: p.on, brightness: p.brightness, color: (p.color_linear ?? [1, 1, 1]) as Vec3 }
}

/** The 11 vec3 gains in atlas order: Ambient (1,1,1), L01…L09, then the unused slot (0). */
export function gainsFor(zones: Partial<Record<ZoneId, ZoneLight>>): Float32Array {
  const g = new Float32Array(33)
  g.set([1, 1, 1], 0)
  ZONE_IDS.forEach((z, i) => {
    const s = zones[z]
    if (!s?.on) return
    const c: Vec3 = isMulticolor(z) ? s.color : [1, 1, 1]
    g.set([s.brightness * c[0], s.brightness * c[1], s.brightness * c[2]], 3 * (i + 1))
  })
  return g
}

/** Moves `from` towards `to` (for smooth transitions); returns true when they meet. */
export function stepGains(from: Float32Array, to: Float32Array, t: number): boolean {
  let done = true
  for (let i = 0; i < from.length; i++) {
    const d = to[i]! - from[i]!
    if (Math.abs(d) < 1e-4) from[i] = to[i]!
    else {
      from[i] = from[i]! + d * t
      done = false
    }
  }
  return done
}
