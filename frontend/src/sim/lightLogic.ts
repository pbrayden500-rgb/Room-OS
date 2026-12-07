/**
 * Pure light-state logic used by the simulator: capability checks, snapping values to
 * what a device can actually do, and applying patches. The future backend adapters
 * need the same rules, so they are kept free of timers and storage.
 */
import { colorDistance, kelvinToRgb } from '../lib/color'
import type {
  ApiErrorBody,
  Device,
  DeviceState,
  LightMode,
  Rgb,
  StatePatch,
} from '../contracts/schemas'

/** Physical values of a light (the simulator's "truth"; never shown as confirmed state). */
export interface LightValues {
  power: boolean
  brightness: number
  mode: LightMode
  color: Rgb
  colorTemp: number
  effect: string | null
}

export type NormalizeResult =
  { ok: true; patch: StatePatch; notes: string[] } | { ok: false; error: ApiErrorBody }

function unsupported(message: string): NormalizeResult {
  return { ok: false, error: { code: 'unsupported', message } }
}

export function steppedValues(min: number, max: number, steps: number): number[] {
  if (steps <= 1 || max <= min) return [max]
  return Array.from({ length: steps }, (_, i) => Math.round(min + ((max - min) * i) / (steps - 1)))
}

function nearest(values: number[], v: number): number {
  return values.reduce((best, x) => (Math.abs(x - v) < Math.abs(best - v) ? x : best), values[0]!)
}

/**
 * Validates a patch against the device's capabilities and snaps values to what the
 * device supports. Setting brightness, colour, white or an effect implies power on.
 */
export function normalizePatch(device: Device, patch: StatePatch): NormalizeResult {
  const caps = device.capabilities
  const out: StatePatch = {}
  const notes: string[] = []

  if (patch.color && patch.colorTemp !== undefined)
    return {
      ok: false,
      error: { code: 'invalid', message: 'Choose a colour or a white, not both.' },
    }

  if (patch.brightness !== undefined) {
    const b = caps.brightness
    if (!b) return unsupported(`${device.name} has no brightness control.`)
    let v = Math.min(b.max, Math.max(b.min, patch.brightness))
    if (b.mode === 'stepped') {
      const snapped = nearest(steppedValues(b.min, b.max, b.steps ?? 5), v)
      if (snapped !== v)
        notes.push(`Brightness rounded to ${snapped}% (remote has ${b.steps ?? 5} steps).`)
      v = snapped
    }
    out.brightness = v
  }

  if (patch.color) {
    const c = caps.color
    if (!c) return unsupported(`${device.name} cannot show colours.`)
    if (c.mode === 'presets') {
      const presets = c.presets ?? []
      if (presets.length === 0) return unsupported(`${device.name} has no colour presets.`)
      const target = patch.color
      const best = presets.reduce((a, p) =>
        colorDistance(p.rgb, target) < colorDistance(a.rgb, target) ? p : a,
      )
      if (colorDistance(best.rgb, target) > 1)
        notes.push(`Colour set to the nearest remote colour: ${best.name}.`)
      out.color = { ...best.rgb }
    } else {
      out.color = { ...patch.color }
    }
  }

  if (patch.colorTemp !== undefined) {
    const t = caps.colorTemp
    if (!t) return unsupported(`${device.name} has no white-temperature control.`)
    let k = Math.min(t.maxK, Math.max(t.minK, patch.colorTemp))
    if (t.mode === 'presets') {
      const presets = t.presets ?? [t.minK, t.maxK]
      const snapped = nearest(presets, k)
      if (snapped !== k) notes.push(`White set to the nearest preset: ${snapped} K.`)
      k = snapped
    }
    out.colorTemp = k
  }

  if (patch.effect !== undefined) {
    if (patch.effect === null) out.effect = null
    else {
      const e = caps.effects?.list.find((x) => x.id === patch.effect)
      if (!e) return unsupported(`${device.name} does not support that effect.`)
      out.effect = e.id
    }
  }

  const implied =
    out.brightness !== undefined ||
    out.color !== undefined ||
    out.colorTemp !== undefined ||
    (out.effect !== undefined && out.effect !== null)
  if (patch.power !== undefined) out.power = patch.power
  else if (implied) out.power = true

  if (Object.keys(out).length === 0)
    return { ok: false, error: { code: 'invalid', message: 'Nothing to change.' } }
  return { ok: true, patch: out, notes }
}

export function applyToValues(v: LightValues, patch: StatePatch): LightValues {
  const next: LightValues = { ...v, color: { ...v.color } }
  if (patch.power !== undefined) next.power = patch.power
  if (patch.brightness !== undefined) next.brightness = patch.brightness
  if (patch.color) {
    next.color = { ...patch.color }
    next.mode = 'color'
    next.effect = null
  }
  if (patch.colorTemp !== undefined) {
    next.colorTemp = patch.colorTemp
    next.mode = 'white'
    next.effect = null
  }
  if (patch.effect !== undefined) {
    if (patch.effect === null) {
      next.effect = null
      if (next.mode === 'effect') next.mode = 'color'
    } else {
      next.effect = patch.effect
      next.mode = 'effect'
    }
  }
  return next
}

/** Applies a patch to believed state, keeping unknown fields unknown. */
export function applyToState(s: DeviceState, patch: StatePatch): DeviceState {
  const next: DeviceState = { ...s }
  if (patch.power !== undefined) next.power = patch.power
  if (patch.brightness !== undefined) next.brightness = patch.brightness
  if (patch.color) {
    next.color = { ...patch.color }
    next.mode = 'color'
    next.effect = null
  }
  if (patch.colorTemp !== undefined) {
    next.colorTemp = patch.colorTemp
    next.mode = 'white'
    next.effect = null
  }
  if (patch.effect !== undefined) {
    if (patch.effect === null) {
      next.effect = null
      if (next.mode === 'effect') next.mode = next.color ? 'color' : 'white'
    } else {
      next.effect = patch.effect
      next.mode = 'effect'
    }
  }
  return next
}

export function valuesToStateFields(v: LightValues) {
  return {
    power: v.power,
    brightness: v.brightness,
    mode: v.mode,
    color: { ...v.color },
    colorTemp: v.colorTemp,
    effect: v.effect,
  }
}

/** The colour a light is showing (for overlays and swatches). */
export function displayColor(s: Pick<DeviceState, 'mode' | 'color' | 'colorTemp'>): Rgb {
  if (s.mode === 'white' && s.colorTemp) return kelvinToRgb(s.colorTemp)
  if (s.color) return s.color
  if (s.colorTemp) return kelvinToRgb(s.colorTemp)
  return kelvinToRgb(2700)
}

/** True when believed state and physical truth disagree (simulator diagnostics only). */
export function differs(s: DeviceState, v: LightValues): boolean {
  if (s.power === null) return true
  if (s.power !== v.power) return true
  if (!v.power) return false
  if (s.brightness !== null && Math.abs(s.brightness - v.brightness) > 2) return true
  if (s.mode !== null && s.mode !== v.mode) return true
  if (v.mode === 'color' && s.color && colorDistance(s.color, v.color) > 12) return true
  if (v.mode === 'white' && s.colorTemp !== null && Math.abs(s.colorTemp - v.colorTemp) > 100)
    return true
  if (v.mode === 'effect' && s.effect !== v.effect) return true
  return false
}
