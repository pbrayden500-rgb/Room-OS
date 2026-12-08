import { create } from 'zustand'
import type { DisplayPhase } from './displayModel'

/**
 * Display state for this screen (POWER_MANAGEMENT_UI.md §2). `phase` follows the idle
 * timers; `waking` is the short period after the waking touch while the wake-shield
 * still swallows input. The shield is up whenever `phase !== 'active' || waking`.
 */
interface DisplayStore {
  phase: DisplayPhase
  waking: boolean
  /** Last touch, click or key press on this screen (ms since epoch). */
  lastActivity: number
  /** "Sleep now": stay asleep until touched, whatever the timers say. */
  forcedSleep: boolean
  /** Where the waking touch landed (for the confirming ring), if it was a pointer. */
  wakePoint: { x: number; y: number } | null
  activity: () => void
  setPhase: (phase: DisplayPhase) => void
  sleepNow: () => void
  wake: (point: { x: number; y: number } | null) => void
  finishWake: () => void
}

export const useDisplay = create<DisplayStore>((set, get) => ({
  phase: 'active',
  waking: false,
  lastActivity: Date.now(),
  forcedSleep: false,
  wakePoint: null,
  activity: () => set({ lastActivity: Date.now() }),
  setPhase: (phase) => {
    if (get().phase !== phase) set({ phase })
  },
  sleepNow: () => set({ phase: 'asleep', forcedSleep: true, waking: false }),
  wake: (point) =>
    set({
      phase: 'active',
      waking: true,
      forcedSleep: false,
      lastActivity: Date.now(),
      wakePoint: point,
    }),
  finishWake: () => set({ waking: false, wakePoint: null }),
}))

export const isShielded = (s: { phase: DisplayPhase; waking: boolean }) =>
  s.phase !== 'active' || s.waking
