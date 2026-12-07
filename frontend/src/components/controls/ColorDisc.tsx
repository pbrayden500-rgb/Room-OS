/**
 * Hue and saturation disc for full-colour lights (COMPONENT_SPECIFICATION §3 ColorWheel).
 * Angle = hue, distance from the centre = saturation; brightness is a separate slider.
 * Keyboard: left/right change hue, up/down change saturation. Named swatches next to it
 * offer the same colours without dragging.
 */
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import type { Rgb } from '../../contracts/schemas'
import { hsvToRgb, nearestColorName, rgbCss, rgbToHsv } from '../../lib/color'

export function ColorDisc({
  value,
  disabled,
  onInput,
  onCommit,
}: {
  value: Rgb | null
  disabled?: boolean
  onInput?: (c: Rgb) => void
  onCommit: (c: Rgb) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Rgb | null>(null)
  const shown = drag ?? value ?? { r: 255, g: 255, b: 255 }
  const { h, s } = rgbToHsv(shown)

  const fromPoint = (x: number, y: number): Rgb => {
    const r = ref.current!.getBoundingClientRect()
    const dx = x - (r.left + r.width / 2)
    const dy = y - (r.top + r.height / 2)
    const hue = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360
    const sat = Math.min(1, Math.hypot(dx, dy) / (r.width / 2))
    return hsvToRgb(hue, sat, 1)
  }
  const down = (e: PointerEvent) => {
    if (disabled) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const c = fromPoint(e.clientX, e.clientY)
    setDrag(c)
    onInput?.(c)
  }
  const move = (e: PointerEvent) => {
    if (!drag) return
    const c = fromPoint(e.clientX, e.clientY)
    setDrag(c)
    onInput?.(c)
  }
  const up = () => {
    if (!drag) return
    onCommit(drag)
    setDrag(null)
  }
  const key = (e: KeyboardEvent) => {
    if (disabled) return
    let nh = h
    let ns = s
    if (e.key === 'ArrowRight') nh = (h + 10) % 360
    else if (e.key === 'ArrowLeft') nh = (h + 350) % 360
    else if (e.key === 'ArrowUp') ns = Math.min(1, s + 0.1)
    else if (e.key === 'ArrowDown') ns = Math.max(0, s - 0.1)
    else return
    e.preventDefault()
    onCommit(hsvToRgb(nh, ns, 1))
  }
  const angle = (h * Math.PI) / 180
  const thumb = {
    left: `${50 + Math.sin(angle) * s * 50}%`,
    top: `${50 - Math.cos(angle) * s * 50}%`,
    background: rgbCss(shown),
  } as CSSProperties
  return (
    <div
      ref={ref}
      className={`color-disc${disabled ? ' is-disabled' : ''}`}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Colour"
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={Math.round(h)}
      aria-valuetext={`${nearestColorName(shown)}, hue ${Math.round(h)} degrees, saturation ${Math.round(s * 100)}%`}
      aria-disabled={disabled || undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={key}
    >
      <span className="color-disc__thumb" style={thumb} aria-hidden="true" />
    </div>
  )
}
