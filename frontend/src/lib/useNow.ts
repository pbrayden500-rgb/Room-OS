import { useCallback, useMemo, useSyncExternalStore } from 'react'

/**
 * Shared clock tickers. Each step size (e.g. one minute) has one timer for the whole
 * app, aligned to the step boundary. Nothing re-renders between ticks.
 */
interface Ticker {
  listeners: Set<() => void>
  timer: number | undefined
  time: number
}

const tickers = new Map<number, Ticker>()

function ticker(step: number): Ticker {
  let t = tickers.get(step)
  if (!t) {
    t = { listeners: new Set(), timer: undefined, time: Date.now() }
    tickers.set(step, t)
  }
  return t
}

function schedule(step: number, t: Ticker) {
  const wait = step - (Date.now() % step) + 20
  t.timer = window.setTimeout(() => {
    t.time = Date.now()
    t.listeners.forEach((l) => l())
    schedule(step, t)
  }, wait)
}

function subscribe(step: number, listener: () => void): () => void {
  const t = ticker(step)
  t.listeners.add(listener)
  if (t.timer === undefined) {
    t.time = Date.now()
    schedule(step, t)
  }
  return () => {
    t.listeners.delete(listener)
    if (t.listeners.size === 0 && t.timer !== undefined) {
      window.clearTimeout(t.timer)
      t.timer = undefined
    }
  }
}

/** Current time (plus an optional simulated offset), refreshed once per `stepMs`. */
export function useNow(stepMs = 60_000, offsetMs = 0): Date {
  // A stable subscription: re-subscribing on every render would restart a ticker whose only
  // listener is this component, change the time, render again and loop.
  const sub = useCallback((l: () => void) => subscribe(stepMs, l), [stepMs])
  const snap = useCallback(() => ticker(stepMs).time, [stepMs])
  const time = useSyncExternalStore(sub, snap)
  return useMemo(() => new Date(time + offsetMs), [time, offsetMs])
}
