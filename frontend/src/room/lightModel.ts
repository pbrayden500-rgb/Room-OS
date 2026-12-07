/**
 * How a light looks on the room image and in lists, derived only from device state
 * (ROOM_VISUALIZATION_PLAN.md §5). Renderer-independent: the image renderer, a future
 * 3D renderer and the list view all use the same DeviceLook.
 */
import type { Confidence, Device, DeviceState, Rgb } from '../contracts/schemas'
import { intensityFor, kelvinToRgb } from '../lib/color'
import { applyToState, displayColor } from '../sim/lightLogic'

export type LightStatus = 'on' | 'off' | 'unknown' | 'offline'

export interface DeviceLook {
  deviceId: string
  status: LightStatus
  confidence: Confidence
  pending: boolean
  /** Colour shown on the image and in swatches (also when off, for reference). */
  color: Rgb
  /** Overlay strength 0…1; 0 unless the light is believed to be on. */
  intensity: number
  brightness: number | null
  effect: string | null
  /** Short state text, e.g. "On · 60%". */
  text: string
}

export const ASSUMED_FACTOR = 0.85
export const DAYLIGHT_FACTOR = 0.35

/** Static colours for effects. Animated effects are never animated on the image (no flashing). */
const EFFECT_COLORS: Record<string, Rgb> = {
  rainbow: { r: 200, g: 90, b: 255 },
  aurora: { r: 60, g: 220, b: 170 },
  candle: { r: 255, g: 140, b: 40 },
  breathe: { r: 255, g: 170, b: 90 },
  gradient: { r: 255, g: 110, b: 160 },
  flash: { r: 255, g: 255, b: 255 },
  strobe: { r: 255, g: 255, b: 255 },
  fade: { r: 170, g: 120, b: 255 },
  smooth: { r: 120, g: 160, b: 255 },
}

export function deviceLook(
  device: Device,
  state: DeviceState | undefined,
  opts: { daylight?: boolean } = {},
): DeviceLook {
  const base = {
    deviceId: device.id,
    confidence: state?.confidence ?? ('unknown' as Confidence),
    pending: Boolean(state?.pending),
  }
  if (!state)
    return {
      ...base,
      status: 'unknown',
      color: kelvinToRgb(2700),
      intensity: 0,
      brightness: null,
      effect: null,
      text: 'Unknown',
    }
  // While a command is in flight the image moves towards the requested state.
  const shown = state.pending ? applyToState(state, state.pending.requested) : state
  const color = shown.effect
    ? (EFFECT_COLORS[shown.effect] ?? displayColor(shown))
    : displayColor(shown)
  if (!state.online)
    return {
      ...base,
      status: 'offline',
      color,
      intensity: 0,
      brightness: shown.brightness,
      effect: shown.effect,
      text: 'Offline',
    }
  if (shown.power === null)
    return {
      ...base,
      status: 'unknown',
      color,
      intensity: 0,
      brightness: null,
      effect: null,
      text: 'Unknown',
    }
  if (!shown.power)
    return {
      ...base,
      status: 'off',
      color,
      intensity: 0,
      brightness: shown.brightness,
      effect: shown.effect,
      text: 'Off',
    }
  const b = shown.brightness ?? device.capabilities.brightness?.max ?? 100
  let intensity = intensityFor(b)
  if (state.confidence === 'assumed') intensity *= ASSUMED_FACTOR
  if (opts.daylight) intensity *= DAYLIGHT_FACTOR
  const effectName = shown.effect
    ? (device.capabilities.effects?.list.find((e) => e.id === shown.effect)?.name ?? shown.effect)
    : null
  const text = effectName
    ? `On · ${effectName}`
    : shown.brightness === null
      ? 'On'
      : `On · ${shown.brightness}%`
  return {
    ...base,
    status: 'on',
    color,
    intensity,
    brightness: shown.brightness,
    effect: shown.effect,
    text,
  }
}

const CONFIDENCE_TEXT: Record<Confidence, string> = {
  confirmed: 'confirmed',
  assumed: 'assumed',
  unknown: 'state unknown',
}

/** Spoken description for screen readers, e.g. "Desk ceiling, on, 60%, assumed". */
export function describeLook(name: string, look: DeviceLook): string {
  const parts = [name, look.text.replace(' · ', ', ').toLowerCase()]
  if (look.status === 'on' || look.status === 'off') parts.push(CONFIDENCE_TEXT[look.confidence])
  if (look.pending) parts.push('updating')
  return parts.join(', ')
}

/** True when the image's light overlays should use the day variant factor. */
export function isDaytime(nowMs: number, sun: { sunrise: string; sunset: string }): boolean {
  const d = new Date(nowMs)
  const m = d.getHours() * 60 + d.getMinutes()
  const [rh = 7, rm = 0] = sun.sunrise.split(':').map(Number)
  const [sh = 18, sm = 0] = sun.sunset.split(':').map(Number)
  return m >= rh * 60 + rm && m < sh * 60 + sm
}
