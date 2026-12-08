/**
 * Music sync session (simulated). Start sends music mode to each participating light and
 * remembers its state; Stop restores it (INTERACTION_SPECIFICATION §14). While running,
 * `MusicEngine` (mounted in the app shell) sends beat-following lights a colour update
 * once a second, so the session keeps going on every screen.
 */
import { useEffect } from 'react'
import { create } from 'zustand'
import type { StatePatch } from '../contracts/schemas'
import { patchFromState } from '../scenes/sceneModel'
import { getApi } from '../state/api'
import { notify } from '../state/notices'
import { useRoom } from '../state/room'
import {
  canJoin,
  frameFor,
  STREAM_UPDATE_MS,
  startPatch,
  supportOf,
  type MusicEffect,
} from './musicModel'

interface MusicStore {
  running: boolean
  busy: boolean
  effect: MusicEffect
  sensitivity: number
  /** Owner's choices per light; lights not listed use their default (beat lights on). */
  include: Record<string, boolean>
  /** Lights in the running session and the state to restore on Stop. */
  session: Record<string, StatePatch | null>
  setEffect: (e: MusicEffect) => void
  setSensitivity: (v: number) => void
  setInclude: (id: string, on: boolean) => void
  start: () => Promise<void>
  stop: () => Promise<void>
  reset: () => void
}

export function isIncluded(include: Record<string, boolean>, id: string): boolean {
  const d = useRoom.getState().devices.find((x) => x.id === id)
  if (!d) return false
  return include[id] ?? supportOf(d).level === 'beat'
}

const send = (deviceId: string, patch: StatePatch) =>
  getApi().sendCommand({ deviceId, patch, source: 'music' })

export const useMusic = create<MusicStore>((set, get) => ({
  running: false,
  busy: false,
  effect: 'pulse',
  sensitivity: 60,
  include: {},
  session: {},

  setEffect: (effect) => {
    set({ effect })
    const { running, session, sensitivity } = get()
    if (!running) return
    // Slow (infrared) lights get their matching effect once; beat lights follow the engine.
    const { devices } = useRoom.getState()
    for (const id of Object.keys(session)) {
      const d = devices.find((x) => x.id === id)
      if (!d || supportOf(d).level !== 'slow') continue
      const p = startPatch(d, effect, Date.now(), sensitivity)
      if (p) void send(id, p).catch(() => undefined)
    }
  },

  setSensitivity: (sensitivity) => set({ sensitivity }),

  setInclude: (id, on) => set((s) => ({ include: { ...s.include, [id]: on } })),

  start: async () => {
    if (get().running || get().busy) return
    set({ busy: true })
    const { devices, states } = useRoom.getState()
    const { effect, sensitivity, include } = get()
    const session: Record<string, StatePatch | null> = {}
    let skipped = 0
    for (const d of devices) {
      if (!isIncluded(include, d.id)) continue
      const st = states[d.id]
      const patch = startPatch(d, effect, Date.now(), sensitivity)
      if (!st || !st.online || !patch || !canJoin(d, effect).ok) {
        skipped++
        continue
      }
      try {
        await send(d.id, patch)
        session[d.id] = patchFromState(d, st)
      } catch {
        skipped++
      }
    }
    const n = Object.keys(session).length
    set({ running: n > 0, busy: false, session })
    if (n === 0)
      notify('warn', 'Music sync did not start: no light that can take part is included.')
    else
      notify(
        'info',
        `Music sync started on ${n} ${n === 1 ? 'light' : 'lights'} (simulated signal)${skipped ? ` · ${skipped} not used` : ''}.`,
      )
  },

  stop: async () => {
    if (!get().running || get().busy) return
    set({ busy: true })
    const { session } = get()
    let restored = 0
    for (const [id, before] of Object.entries(session)) {
      if (!before) continue
      try {
        await send(id, before)
        restored++
      } catch {
        // Reported by the command result toast.
      }
    }
    set({ running: false, busy: false, session: {} })
    notify(
      'info',
      `Music sync stopped. Previous state sent to ${restored} ${restored === 1 ? 'light' : 'lights'}.`,
    )
  },

  reset: () =>
    set({
      running: false,
      busy: false,
      effect: 'pulse',
      sensitivity: 60,
      include: {},
      session: {},
    }),
}))

/** Keeps a running session going on every screen. Mounted once in the app shell. */
export function MusicEngine({ reducedMotion }: { reducedMotion: boolean }) {
  const running = useMusic((s) => s.running)
  const effect = useMusic((s) => s.effect)

  // Strobe is never used with reduced motion: switch a running strobe to Pulse.
  useEffect(() => {
    if (reducedMotion && effect === 'strobe') useMusic.getState().setEffect('pulse')
  }, [reducedMotion, effect])

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      const { session, effect: fx, sensitivity } = useMusic.getState()
      const { devices } = useRoom.getState()
      const f = frameFor(fx, Date.now(), sensitivity)
      for (const id of Object.keys(session)) {
        const d = devices.find((x) => x.id === id)
        if (!d || supportOf(d).level !== 'beat') continue
        void send(id, { color: f.color, brightness: f.brightness }).catch(() => undefined)
      }
    }, STREAM_UPDATE_MS)
    return () => window.clearInterval(timer)
  }, [running])

  return null
}
