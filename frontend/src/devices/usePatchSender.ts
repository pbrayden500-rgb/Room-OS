import { useCallback, useEffect, useRef } from 'react'
import type { StatePatch } from '../contracts/schemas'
import { sendPatch, useCommandSource } from '../state/actions'

/** Bluetooth commands while dragging: at most one per 150 ms (INTERACTION_SPECIFICATION §4). */
export const THROTTLE_MS = 150

/**
 * Sends patches for one light. Intermediate values while dragging are throttled; the
 * final value is always sent. Remembers the last patch so a failure can be retried.
 */
export function usePatchSender(deviceId: string) {
  const source = useCommandSource()
  const last = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const queued = useRef<StatePatch | null>(null)
  const lastPatch = useRef<StatePatch | null>(null)

  const flush = useCallback(() => {
    const p = queued.current
    queued.current = null
    if (!p) return
    last.current = Date.now()
    lastPatch.current = p
    void sendPatch(deviceId, p, source)
  }, [deviceId, source])

  const send = useCallback(
    (patch: StatePatch, final = true) => {
      queued.current = patch
      const wait = THROTTLE_MS - (Date.now() - last.current)
      if (final || wait <= 0) {
        if (timer.current) clearTimeout(timer.current)
        timer.current = null
        flush()
      } else if (!timer.current) {
        timer.current = setTimeout(() => {
          timer.current = null
          flush()
        }, wait)
      }
    },
    [flush],
  )

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const retry = useCallback(() => {
    if (lastPatch.current) send(lastPatch.current)
  }, [send])

  return { send, retry, canRetry: () => lastPatch.current !== null }
}
