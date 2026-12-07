/**
 * Large fill slider (COMPONENT_SPECIFICATION §3 FillSlider / KelvinSlider).
 * Tap anywhere on the track to jump, drag to adjust; arrow keys, Page Up/Down, Home and
 * End on keyboards. `onInput` fires while dragging (throttled by the caller), `onCommit`
 * once on release or per key press.
 */
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'

export interface FillSliderProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  format?: (v: number) => string
  onInput?: (v: number) => void
  onCommit: (v: number) => void
  disabled?: boolean
  /** Background of the track, e.g. a warm-to-cool gradient for white temperature. */
  trackBackground?: string
  /** Hide the fill (gradient tracks show a marker only). */
  marker?: boolean
  /** The value is remembered but not in use (e.g. white while the light shows a colour). */
  inactive?: boolean
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function FillSlider(p: FillSliderProps) {
  const { min, max, step = 1 } = p
  const [drag, setDrag] = useState<number | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const shown = drag ?? p.value
  const pct = max > min ? ((clamp(shown, min, max) - min) / (max - min)) * 100 : 100
  const fmt = p.format ?? ((v: number) => `${v}`)

  const fromX = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect()
    const t = r.width > 0 ? clamp((clientX - r.left) / r.width, 0, 1) : 0
    return clamp(Math.round((min + t * (max - min)) / step) * step, min, max)
  }
  const down = (e: PointerEvent) => {
    if (p.disabled || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const v = fromX(e.clientX)
    setDrag(v)
    p.onInput?.(v)
  }
  const move = (e: PointerEvent) => {
    if (drag === null) return
    const v = fromX(e.clientX)
    if (v !== drag) {
      setDrag(v)
      p.onInput?.(v)
    }
  }
  const up = () => {
    if (drag === null) return
    p.onCommit(drag)
    setDrag(null)
  }
  const key = (e: KeyboardEvent) => {
    if (p.disabled) return
    const big = Math.max(step, Math.round((max - min) / 10 / step) * step)
    const deltas: Record<string, number> = {
      ArrowRight: step,
      ArrowUp: step,
      ArrowLeft: -step,
      ArrowDown: -step,
      PageUp: big,
      PageDown: -big,
    }
    let v: number | null = null
    if (e.key in deltas) v = clamp(p.value + deltas[e.key]!, min, max)
    else if (e.key === 'Home') v = min
    else if (e.key === 'End') v = max
    if (v === null) return
    e.preventDefault()
    if (v !== p.value) p.onCommit(v)
  }

  const style = { '--pct': `${pct}%`, '--track': p.trackBackground } as CSSProperties
  return (
    <div
      ref={ref}
      className={`fill-slider${p.marker ? ' fill-slider--marker' : ''}${drag !== null ? ' is-dragging' : ''}${p.inactive && drag === null ? ' is-inactive' : ''}`}
      style={style}
      role="slider"
      tabIndex={p.disabled ? -1 : 0}
      aria-label={p.label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={shown}
      aria-valuetext={`${fmt(shown)}${p.inactive && drag === null ? ' (not in use)' : ''}`}
      aria-disabled={p.disabled || undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={key}
    >
      <span className="fill-slider__fill" aria-hidden="true" />
      <span className="fill-slider__thumb" aria-hidden="true" />
      <span className="fill-slider__value" aria-hidden="true">
        {fmt(shown)}
      </span>
    </div>
  )
}
