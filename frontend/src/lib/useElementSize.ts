import { useEffect, useState } from 'react'

/** Observes an element's content size. Returns a callback ref and the size. */
export function useElementSize<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    if (!el) return
    const update = (w: number, h: number) =>
      setSize((s) =>
        Math.abs(s.width - w) < 0.5 && Math.abs(s.height - h) < 0.5 ? s : { width: w, height: h },
      )
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect
      if (r) update(r.width, r.height)
    })
    ro.observe(el)
    const rect = el.getBoundingClientRect()
    if (rect.width || rect.height) queueMicrotask(() => update(rect.width, rect.height))
    return () => ro.disconnect()
  }, [el])
  return [setEl, size] as const
}
