/**
 * Display power model (POWER_MANAGEMENT_UI.md §2–5). Pure functions: the timers for the
 * current power source, the display phase after a given idle time, and the backlight
 * level for each phase. All values are [PROPOSED] until tested on the Touch Display 2.
 */
import type { DisplaySettings } from '../contracts/schemas'

export type DisplayPhase = 'active' | 'dimmed' | 'ambient' | 'asleep'

export interface DisplayTimers {
  /** Idle time before dimming, or null when the panel never dims. */
  dimAfterMs: number | null
  /** Idle time before the ambient clock or sleep, or null for "never". */
  sleepAfterMs: number | null
  /** How long the ambient clock shows before full sleep (0 = straight to sleep). */
  ambientMs: number
}

/** Shield rules (§4): lifted once the finger is up for 300 ms and the 450 ms fade is done. */
export const WAKE_FADE_MS = 450
export const WAKE_LIFT_GRACE_MS = 300

/** The dim timer is derived: 75 % of the sleep timer (§2). */
export const DIM_FRACTION = 0.75

/** Ambient clock and battery saver brightness (§2, §6). */
export const AMBIENT_LEVEL = 8
export const LOW_BATTERY_PERCENT = 20
export const CRITICAL_BATTERY_PERCENT = 5
export const CRITICAL_COUNTDOWN_S = 60

export function timersFor(display: DisplaySettings, onBattery: boolean): DisplayTimers {
  const sleepSec = onBattery ? display.sleepAfterBatterySec : display.sleepAfterWallSec
  if (sleepSec <= 0) return { dimAfterMs: null, sleepAfterMs: null, ambientMs: 0 }
  const sleepAfterMs = sleepSec * 1000
  return {
    dimAfterMs: display.dimBeforeSleep ? Math.round(sleepAfterMs * DIM_FRACTION) : null,
    sleepAfterMs,
    // On battery the ambient clock is off (§2 table) to save power.
    ambientMs: display.ambientClock && !onBattery ? display.ambientMinutes * 60_000 : 0,
  }
}

export function phaseAfter(idleMs: number, t: DisplayTimers): DisplayPhase {
  if (t.sleepAfterMs === null) return 'active'
  if (idleMs < (t.dimAfterMs ?? t.sleepAfterMs)) return 'active'
  if (idleMs < t.sleepAfterMs) return 'dimmed'
  if (idleMs < t.sleepAfterMs + t.ambientMs) return 'ambient'
  return 'asleep'
}

/** Milliseconds until the phase can next change, for scheduling a single timer. */
export function nextChangeIn(idleMs: number, t: DisplayTimers): number | null {
  if (t.sleepAfterMs === null) return null
  const marks = [t.dimAfterMs ?? t.sleepAfterMs, t.sleepAfterMs, t.sleepAfterMs + t.ambientMs]
  const next = marks.find((m) => m > idleMs)
  return next === undefined ? null : next - idleMs
}

/** "HH:MM" window that may cross midnight (22:00–07:00). */
export function inWindow(now: Date, from: string, to: string): boolean {
  const mins = (s: string) => {
    const [h, m] = s.split(':').map(Number) as [number, number]
    return h * 60 + m
  }
  const t = now.getHours() * 60 + now.getMinutes()
  const a = mins(from)
  const b = mins(to)
  if (a === b) return false
  return a < b ? t >= a && t < b : t >= a || t < b
}

/** Backlight level in percent for a phase. Night dimming lowers Active and Dimmed (§5). */
export function backlightFor(
  phase: DisplayPhase,
  display: DisplaySettings,
  night: boolean,
): number {
  const nightOn = night && display.nightDim.enabled
  switch (phase) {
    case 'active':
      return nightOn ? Math.min(display.brightness, display.nightDim.level) : display.brightness
    case 'dimmed':
      return Math.min(nightOn ? 10 : display.dimLevel, display.brightness)
    case 'ambient':
      return AMBIENT_LEVEL
    case 'asleep':
      return 0
  }
}

/**
 * The browser cannot set the panel backlight, so the prototype shows levels by darkening
 * the page relative to the owner's normal brightness (100 % → no darkening at the chosen
 * brightness). On the Pi (Phase 6) the backend sets the real backlight instead.
 */
export function simulatedShade(level: number, display: DisplaySettings): number {
  if (level <= 0) return 1
  const ratio = Math.min(1, level / Math.max(1, display.brightness))
  return Math.round((1 - ratio) * 100) / 100
}
