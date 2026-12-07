/**
 * Live renderer: CSS layers composited by the browser (ROOM_VISUALIZATION_PLAN.md §4.1).
 *
 *   artwork <img> (night, and day cross-faded on top)
 *   .room-css__lights            mix-blend-mode: plus-lighter (screen as fallback)
 *     one div per element        background-color = light colour,
 *                                mask-image = the element's surface masks,
 *                                opacity = intensity × weight
 *
 * Changes animate with CSS transitions (--dur-light), then nothing runs: no frame loop.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import type { MaskOverlay, NormRect, RadialOverlay } from '../../contracts/room'
import { useAssetResolver } from '../assets'
import { elementPaints, type ElementPaint, type RoomRenderProps } from './types'

const pct = (v: number) => `${+(v * 100).toFixed(4)}%`
const url = (u: string) => `url("${u}")`

function union(boxes: NormRect[]): NormRect {
  const x0 = Math.min(...boxes.map((b) => b.x))
  const y0 = Math.min(...boxes.map((b) => b.y))
  const x1 = Math.max(...boxes.map((b) => b.x + b.w))
  const y1 = Math.max(...boxes.map((b) => b.y + b.h))
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** mask-position percentage that places `b` inside `u` (p% aligns p% of both boxes). */
function maskPos(b: number, bs: number, u: number, us: number): string {
  return us - bs < 1e-6 ? '0%' : pct((b - u) / (us - bs))
}

/**
 * Masks of one element with the same weight share one layer (fewer blend layers for the
 * Pi GPU). Mask layers combine with `add` (source-over); surface masks barely overlap.
 */
export function maskLayerStyle(
  masks: MaskOverlay[],
  resolve: (src: string) => string | null,
): CSSProperties | null {
  const urls = masks.map((m) => resolve(m.src))
  if (masks.length === 0 || urls.some((u) => !u)) return null
  const u = union(masks.map((m) => m.box))
  const image = urls.map((s) => url(s!)).join(', ')
  const size = masks.map((m) => `${pct(m.box.w / u.w)} ${pct(m.box.h / u.h)}`).join(', ')
  const position = masks
    .map((m) => `${maskPos(m.box.x, m.box.w, u.x, u.w)} ${maskPos(m.box.y, m.box.h, u.y, u.h)}`)
    .join(', ')
  return {
    left: pct(u.x),
    top: pct(u.y),
    width: pct(u.w),
    height: pct(u.h),
    maskImage: image,
    WebkitMaskImage: image,
    maskSize: size,
    WebkitMaskSize: size,
    maskPosition: position,
    WebkitMaskPosition: position,
  }
}

function radialStyle(r: RadialOverlay, color: string): CSSProperties {
  const stop = r.falloff === 'hard' ? '55%' : r.falloff === 'medium' ? '30%' : '0%'
  return {
    left: pct(r.cx - r.rx),
    top: pct(r.cy - r.ry),
    width: pct(2 * r.rx),
    height: pct(2 * r.ry),
    transform: r.rotDeg ? `rotate(${r.rotDeg}deg)` : undefined,
    background: `radial-gradient(closest-side, ${color} ${stop}, transparent 100%)`,
  }
}

function ElementLayers({
  paint,
  resolve,
}: {
  paint: ElementPaint
  resolve: (s: string) => string | null
}) {
  const byWeight = new Map<number, MaskOverlay[]>()
  for (const o of paint.overlays)
    if (o.type === 'mask') byWeight.set(o.weight, [...(byWeight.get(o.weight) ?? []), o])
  const radials = paint.overlays.filter((o): o is RadialOverlay => o.type === 'radial')
  return (
    <>
      {[...byWeight].map(([weight, masks]) => {
        const style = maskLayerStyle(masks, resolve)
        if (!style) return null
        return (
          <div
            key={`m${weight}`}
            className="room-light"
            data-element={paint.elementId}
            style={{
              ...style,
              backgroundColor: paint.color,
              opacity: Math.min(1, paint.intensity * weight),
            }}
          />
        )
      })}
      {radials.map((r) => (
        <div
          key={r.id}
          className="room-light room-light--radial"
          data-element={paint.elementId}
          style={{
            ...radialStyle(r, paint.color),
            opacity: Math.min(1, paint.intensity * r.weight),
          }}
        />
      ))}
    </>
  )
}

export function CssRoomRenderer({ viewpoint, elements, variant, looks, onError }: RoomRenderProps) {
  const resolve = useAssetResolver()
  const art = viewpoint.artwork
  const night = resolve(art.variants.night.src)
  const day = art.variants.day ? resolve(art.variants.day.src) : null
  // The day image is fetched the first time it is needed, then kept for cross-fades.
  const [dayWanted, setDayWanted] = useState(false)
  const [dayReady, setDayReady] = useState(false)
  if (variant === 'day' && day && !dayWanted) setDayWanted(true)
  const showDay = variant === 'day' && dayReady
  const paints = elementPaints({ viewpoint, elements, looks })
  const bgMask =
    art.background === 'transparent' && night
      ? ({ maskImage: url(night), WebkitMaskImage: url(night) } as CSSProperties)
      : undefined

  const missing = night ? null : art.variants.night.src
  useEffect(() => {
    if (missing) onError(missing)
  }, [missing, onError])
  if (!night) return null
  return (
    <div className="room-css" data-variant={showDay ? 'day' : 'night'}>
      <img
        className="room-css__bg"
        src={night}
        alt=""
        draggable={false}
        decoding="async"
        onError={() => onError(art.variants.night.src)}
      />
      {dayWanted && day ? (
        <img
          className={`room-css__bg room-css__bg--day${showDay ? ' is-shown' : ''}`}
          src={day}
          alt=""
          draggable={false}
          decoding="async"
          onLoad={() => setDayReady(true)}
          onError={() => setDayWanted(false)}
        />
      ) : null}
      <div className="room-css__lights" style={bgMask}>
        {paints.map((p) => (
          <ElementLayers key={p.elementId} paint={p} resolve={resolve} />
        ))}
      </div>
    </div>
  )
}
