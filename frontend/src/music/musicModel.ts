/**
 * Music sync model (MU-01), simulated in Phase 4. No audio is captured: a steady test
 * signal stands in for the music. Support is honest per light: only lights that take
 * frequent colour updates can follow a beat, infrared lights can only run their own slow
 * effects, and the RF ceiling lights cannot take part. Strobe is capped at 3 flashes per
 * second and is never used on lights whose flash rate ROOM OS does not control.
 */
import type { Device, Rgb, StatePatch } from '../contracts/schemas'

export type MusicEffect = 'pulse' | 'cycle' | 'ambient' | 'strobe'

export const MUSIC_EFFECTS: Array<{ id: MusicEffect; name: string; text: string }> = [
  { id: 'pulse', name: 'Pulse', text: 'Brightness rises with each beat' },
  { id: 'cycle', name: 'Colour cycle', text: 'Colour moves on with the music' },
  { id: 'ambient', name: 'Ambient', text: 'Slow, soft colour changes' },
  { id: 'strobe', name: 'Strobe', text: 'Flashes on loud beats, at most 3 per second' },
]

/** WCAG 2.3.1: never more than three flashes in any one second. */
export const STROBE_MAX_HZ = 3

/** How often the simulator sends a colour update to a light that follows the beat. */
export const STREAM_UPDATE_MS = 1000

export type Support = 'beat' | 'slow' | 'none'

export function supportOf(device: Device): { level: Support; label: string; note: string } {
  switch (device.capabilities.music) {
    case 'stream':
      return {
        level: 'beat',
        label: 'Follows the beat',
        note: 'Frequent colour updates over Bluetooth. Real timing is not tested (NEEDS-TEST).',
      }
    case 'effects':
      return {
        level: 'slow',
        label: 'Slow changes only',
        note: 'Infrared: runs the remote’s own fade or smooth effect. It cannot follow a beat.',
      }
    default:
      return {
        level: 'none',
        label: 'Not supported',
        note: 'No colour and no fast control, so it keeps its current state.',
      }
  }
}

/** The light's own effect used for slow (infrared) lights, or null when none fits. */
export function slowEffectFor(device: Device, effect: MusicEffect): string | null {
  if (effect === 'strobe') return null
  const ids = device.capabilities.effects?.list.map((e) => e.id) ?? []
  const want = effect === 'cycle' ? ['smooth', 'fade'] : ['fade', 'smooth']
  return want.find((w) => ids.includes(w)) ?? null
}

/** Whether a light can take part with this effect (and why not). */
export function canJoin(device: Device, effect: MusicEffect): { ok: boolean; why: string | null } {
  const s = supportOf(device)
  if (s.level === 'none') return { ok: false, why: s.label }
  if (s.level === 'slow' && slowEffectFor(device, effect) === null)
    return {
      ok: false,
      why:
        effect === 'strobe'
          ? 'Not used with Strobe: its own flash speed is unknown'
          : 'No matching effect on its remote',
    }
  return { ok: true, why: null }
}

function hash(n: number): number {
  let x = Math.imul(n ^ 0x2545f491, 0x9e3779b1)
  x ^= x >>> 15
  x = Math.imul(x, 0x85ebca77)
  x ^= x >>> 13
  return (x >>> 0) / 4294967296
}

/**
 * The simulated signal level (0–1) at a time: a beat at 112 BPM with decaying
 * peaks and a little variation. Deterministic for a given time.
 */
export function simLevel(tMs: number, bpm = 112): number {
  const beatMs = 60_000 / bpm
  const beat = Math.floor(tMs / beatMs)
  const phase = (tMs % beatMs) / beatMs
  const accent = beat % 4 === 0 ? 1 : 0.75
  const peak = accent * (0.7 + 0.3 * hash(beat))
  return Math.min(1, peak * Math.exp(-phase * 4) + 0.08 * hash(Math.floor(tMs / 50)))
}

/** Sensitivity 0–100 scales the level before it drives the lights. */
export function drive(level: number, sensitivity: number): number {
  return Math.min(1, level * (0.4 + (sensitivity / 100) * 1.2))
}

function hsv(h: number, s: number, v: number): Rgb {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))))
  }
  return { r: f(5), g: f(3), b: f(1) }
}

/** What a beat-following light shows at a time (also drives the on-screen preview). */
export function frameFor(
  effect: MusicEffect,
  tMs: number,
  sensitivity: number,
): { color: Rgb; brightness: number } {
  const d = drive(simLevel(tMs), sensitivity)
  switch (effect) {
    case 'pulse':
      return { color: { r: 255, g: 120, b: 40 }, brightness: Math.round(20 + 80 * d) }
    case 'cycle':
      return { color: hsv((tMs / 40) % 360, 1, 1), brightness: Math.round(50 + 50 * d) }
    case 'ambient':
      return { color: hsv((tMs / 300) % 360, 0.6, 1), brightness: 45 }
    case 'strobe': {
      // On for the first half of each 1/3 s slot, only when the beat is loud.
      const on = d > 0.55 && tMs % (1000 / STROBE_MAX_HZ) < 500 / STROBE_MAX_HZ
      return { color: { r: 255, g: 255, b: 255 }, brightness: on ? 100 : 5 }
    }
  }
}

/** Counts flashes (off→on transitions) in a sampled window; used by tests. */
export function flashesPerSecond(samples: number[], windowMs: number): number {
  let n = 0
  for (let i = 1; i < samples.length; i++) if (samples[i]! > 50 && samples[i - 1]! <= 50) n++
  return (n * 1000) / windowMs
}

/** The command that starts music mode on one light, or null if it cannot join. */
export function startPatch(
  device: Device,
  effect: MusicEffect,
  tMs: number,
  sensitivity: number,
): StatePatch | null {
  if (!canJoin(device, effect).ok) return null
  if (supportOf(device).level === 'slow') return { effect: slowEffectFor(device, effect) }
  const f = frameFor(effect, tMs, sensitivity)
  return { color: f.color, brightness: f.brightness }
}
