import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'

export const LONG_PRESS_MS = 550
const MOVE_TOLERANCE = 10

/**
 * Tap and long-press on one element (INTERACTION_SPECIFICATION: hotspot long-press
 * toggles power). Protection against accidental activation: the press must be held for
 * 550 ms without moving more than 10 px; a long-press never also counts as a tap.
 * Keyboard activation is always a tap.
 */
export function useLongPress(opts: {
  onTap: () => void
  onLongPress?: () => void
  enabled?: boolean
}) {
  const { onTap, onLongPress, enabled = true } = opts
  const [pressing, setPressing] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)
  const active = enabled && Boolean(onLongPress)

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    start.current = null
    setPressing(false)
  }

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  return {
    pressing,
    handlers: {
      onPointerDown: (e: PointerEvent) => {
        fired.current = false
        if (!active || (e.pointerType === 'mouse' && e.button !== 0)) return
        start.current = { x: e.clientX, y: e.clientY }
        setPressing(true)
        timer.current = setTimeout(() => {
          timer.current = null
          fired.current = true
          setPressing(false)
          if (typeof navigator.vibrate === 'function') navigator.vibrate(12)
          onLongPress?.()
        }, LONG_PRESS_MS)
      },
      onPointerMove: (e: PointerEvent) => {
        if (
          start.current &&
          Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > MOVE_TOLERANCE
        )
          cancel()
      },
      onPointerUp: () => {
        if (timer.current) cancel()
      },
      onPointerLeave: () => {
        if (timer.current) cancel()
      },
      onPointerCancel: cancel,
      onContextMenu: (e: MouseEvent) => {
        if (active) e.preventDefault()
      },
      onClick: (e: MouseEvent) => {
        if (fired.current) {
          fired.current = false
          e.preventDefault()
          return
        }
        onTap()
      },
    },
  }
}
