/**
 * Display manager for this screen (POWER_MANAGEMENT_UI.md): idle timers, the simulated
 * backlight, the ambient clock and the wake-shield. The first touch, click or key press
 * while the screen is dimmed, showing the clock or asleep only wakes it; it never
 * reaches a control (DSP-04).
 *
 * Idle sleep runs on the kiosk (`?kiosk=1`) and, for review, wherever "Simulate panel
 * sleep" is on. "Sleep now" works everywhere.
 */
import { useEffect, useLayoutEffect, useRef } from 'react'
import { formatClock, formatTemp } from '../lib/format'
import { kioskFlag } from '../lib/env'
import { useNow } from '../lib/useNow'
import { useReducedMotion } from '../lib/useReducedMotion'
import { usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import {
  backlightFor,
  inWindow,
  phaseAfter,
  simulatedShade,
  timersFor,
  WAKE_FADE_MS,
  WAKE_LIFT_GRACE_MS,
} from './displayModel'
import { isShielded, useDisplay } from './useDisplay'

const DOWN = ['pointerdown', 'mousedown', 'touchstart', 'keydown'] as const
const UP = ['pointerup', 'pointercancel', 'mouseup', 'touchend', 'touchcancel', 'keyup'] as const
const SWALLOW = ['click', 'dblclick', 'auxclick', 'contextmenu', 'wheel'] as const
const ACTIVITY = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const

/** True when idle sleep applies on this screen. */
export function useIdleSleepEnabled(): boolean {
  const everywhere = usePrefs((s) => s.sleepEverywhere)
  return everywhere || kioskFlag()
}

/** The room's clock (simulated offset applied) for display purposes. */
function useRoomNow(step: number): Date {
  const now = useNow(step)
  const offset = useRoom((s) => s.system?.clock.offsetMs ?? 0)
  return new Date(now.getTime() + offset)
}

function useIdleTimers(enabled: boolean) {
  const display = useRoom((s) => s.settings?.display)
  const onBattery = useRoom((s) => s.system?.power.source === 'battery')
  useEffect(() => {
    if (!enabled || !display) return
    const timers = timersFor(display, onBattery)
    const onActivity = () => {
      const s = useDisplay.getState()
      if (!isShielded(s)) s.activity()
    }
    for (const t of ACTIVITY)
      window.addEventListener(t, onActivity, { capture: true, passive: true })
    const check = () => {
      const s = useDisplay.getState()
      if (s.forcedSleep || s.waking) return
      s.setPhase(phaseAfter(Date.now() - s.lastActivity, timers))
    }
    // Restart the idle period when the timers change (e.g. wall power returns).
    useDisplay.getState().activity()
    const id = window.setInterval(check, 1000)
    return () => {
      for (const t of ACTIVITY) window.removeEventListener(t, onActivity, { capture: true })
      window.clearInterval(id)
    }
  }, [enabled, display, onBattery])

  // Idle sleep turned off while dimmed: back to normal.
  useEffect(() => {
    if (enabled) return
    const s = useDisplay.getState()
    if (!s.forcedSleep && s.phase !== 'active') s.setPhase('active')
  }, [enabled])
}

/** Captures every input on the capture phase while shielded (§4). */
function WakeShield() {
  const downRef = useRef({ pointers: new Set<number>(), mouse: false, key: false, touch: 0 })
  const timesRef = useRef({ wakeAt: 0, liftedAt: 0 })
  const timerRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    const down = downRef.current
    const times = timesRef.current
    const anyDown = () => down.pointers.size > 0 || down.mouse || down.key || down.touch > 0
    const tryLift = () => {
      window.clearTimeout(timerRef.current)
      const s = useDisplay.getState()
      if (!s.waking || anyDown()) return
      const now = Date.now()
      const wait = Math.max(
        times.wakeAt + WAKE_FADE_MS - now,
        times.liftedAt + WAKE_LIFT_GRACE_MS - now,
      )
      if (wait <= 0) s.finishWake()
      else timerRef.current = window.setTimeout(tryLift, wait)
    }
    const swallow = (e: Event) => {
      if (e.cancelable) e.preventDefault()
      e.stopImmediatePropagation()
    }
    const onDown = (e: Event) => {
      swallow(e)
      if (e.type === 'pointerdown') down.pointers.add((e as PointerEvent).pointerId ?? 1)
      else if (e.type === 'mousedown') down.mouse = true
      else if (e.type === 'keydown') down.key = true
      else if (e.type === 'touchstart') down.touch = (e as TouchEvent).touches?.length ?? 1
      const s = useDisplay.getState()
      if (s.phase !== 'active') {
        const p = e as Partial<PointerEvent>
        const point =
          typeof p.clientX === 'number' && typeof p.clientY === 'number'
            ? { x: p.clientX, y: p.clientY }
            : null
        times.wakeAt = Date.now()
        s.wake(point)
      }
    }
    const onUp = (e: Event) => {
      swallow(e)
      if (e.type === 'pointerup' || e.type === 'pointercancel')
        down.pointers.delete((e as PointerEvent).pointerId ?? 1)
      else if (e.type === 'mouseup') down.mouse = false
      else if (e.type === 'keyup') down.key = false
      else down.touch = (e as TouchEvent).touches?.length ?? 0
      times.liftedAt = Date.now()
      tryLift()
    }
    const opts = { capture: true, passive: false } as const
    for (const t of DOWN) window.addEventListener(t, onDown, opts)
    for (const t of UP) window.addEventListener(t, onUp, opts)
    for (const t of SWALLOW) window.addEventListener(t, swallow, opts)
    // Move focus off any control so a key press cannot act on it after waking.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    const unsub = useDisplay.subscribe((s, prev) => {
      if (s.waking && !prev.waking) tryLift()
    })
    return () => {
      for (const t of DOWN) window.removeEventListener(t, onDown, opts)
      for (const t of UP) window.removeEventListener(t, onUp, opts)
      for (const t of SWALLOW) window.removeEventListener(t, swallow, opts)
      window.clearTimeout(timerRef.current)
      unsub()
    }
  }, [])

  return <div className="wake-shield" data-testid="wake-shield" aria-hidden="true" />
}

function AmbientClock() {
  const now = useRoomNow(60_000)
  const clock = useRoom((s) => s.settings?.units.clock ?? '24h')
  const unit = useRoom((s) => s.settings?.units.temperature ?? 'C')
  const climate = useRoom((s) => s.climate)
  const lightsOn = useRoom((s) => Object.values(s.states).filter((x) => x.power === true).length)
  const trusted = useRoom((s) => s.system?.clock.trusted ?? true)
  // Shift a few pixels each minute so nothing stays on the same pixels all night (§2).
  const m = now.getMinutes()
  const shift = { x: ((m * 7) % 13) - 6, y: ((m * 5) % 11) - 5 }
  return (
    <div className="ambient" aria-hidden="true">
      <div className="ambient__body" style={{ transform: `translate(${shift.x}px, ${shift.y}px)` }}>
        <p className="ambient__time">{trusted ? formatClock(now, clock) : '--:--'}</p>
        <p className="ambient__date">
          {now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
        <p className="ambient__meta">
          {climate ? `${formatTemp(climate.temperatureC, unit)} · ` : ''}
          {lightsOn === 0
            ? 'All lights off'
            : `${lightsOn} ${lightsOn === 1 ? 'light' : 'lights'} on`}
        </p>
      </div>
    </div>
  )
}

export function DisplayManager() {
  const enabled = useIdleSleepEnabled()
  useIdleTimers(enabled)
  const phase = useDisplay((s) => s.phase)
  const waking = useDisplay((s) => s.waking)
  const wakePoint = useDisplay((s) => s.wakePoint)
  const display = useRoom((s) => s.settings?.display)
  const now = useRoomNow(60_000)
  const reduced = useReducedMotion()
  const shielded = phase !== 'active' || waking

  useLayoutEffect(() => {
    document.documentElement.dataset.display = phase
  }, [phase])

  if (!display) return null
  const night = inWindow(now, display.nightDim.from, display.nightDim.to)
  // The active-level shade (night dimming) only applies where idle sleep is simulated.
  const level = backlightFor(phase, display, night)
  const shade = phase === 'active' && !enabled ? 0 : simulatedShade(level, display)
  const label =
    phase === 'asleep'
      ? 'Screen asleep. Touch to wake.'
      : phase === 'ambient'
        ? 'Clock shown. Touch to wake.'
        : phase === 'dimmed'
          ? 'Screen dimmed. Touch to wake.'
          : ''

  return (
    <>
      <div
        className={`display-shade${waking ? ' is-waking' : ''}`}
        style={{ opacity: shade }}
        aria-hidden="true"
      />
      {phase === 'ambient' ? <AmbientClock /> : null}
      {shielded ? <WakeShield /> : null}
      {waking && wakePoint && !reduced ? (
        <span
          className="wake-ring"
          style={{ left: wakePoint.x, top: wakePoint.y }}
          aria-hidden="true"
        />
      ) : null}
      <p className="sr-only" role="status">
        {label}
      </p>
    </>
  )
}
