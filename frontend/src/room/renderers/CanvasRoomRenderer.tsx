/**
 * Static renderer: draws one flattened image on a 2D canvas whenever the state changes
 * (ROOM_VISUALIZATION_PLAN.md §4.2). For weak GPUs or "static" room quality: one layer
 * for the compositor, no transitions, nothing runs between changes. No WebGL.
 */
import { useEffect, useRef } from 'react'
import { useAssetResolver } from '../assets'
import { elementPaints, type RoomRenderProps } from './types'

const cache = new Map<string, Promise<HTMLImageElement>>()

function load(src: string): Promise<HTMLImageElement> {
  let p = cache.get(src)
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => resolve(img)
      img.onerror = () => {
        cache.delete(src)
        reject(new Error(src))
      }
      img.src = src
    })
    cache.set(src, p)
  }
  return p
}

export function CanvasRoomRenderer({
  viewpoint,
  elements,
  variant,
  looks,
  fit,
  onError,
}: RoomRenderProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const resolve = useAssetResolver()
  const art = viewpoint.artwork
  const ref0 = variant === 'day' && art.variants.day ? art.variants.day : art.variants.night
  // Never draw more pixels than the artwork has (or than the screen shows).
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const W = Math.max(1, Math.round(Math.min(fit.stageW * dpr, ref0.width)))
  const H = Math.max(1, Math.round(Math.min(fit.stageH * dpr, ref0.height)))
  const paints = elementPaints({ viewpoint, elements, looks })
  const key = JSON.stringify([
    ref0.src,
    W,
    H,
    paints.map((p) => [p.elementId, p.color, p.intensity.toFixed(3)]),
  ])

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let cancelled = false
    const bgUrl = resolve(ref0.src)
    if (!bgUrl) {
      onError(ref0.src)
      return
    }
    const masks = paints.flatMap((p) =>
      p.intensity > 0
        ? p.overlays.flatMap((o) => (o.type === 'mask' ? [{ p, o, url: resolve(o.src) }] : []))
        : [],
    )
    Promise.all([
      load(bgUrl),
      ...masks.map((m) => (m.url ? load(m.url) : Promise.reject(new Error(m.o.src)))),
    ])
      .then(([bg, ...maskImgs]) => {
        if (cancelled || !bg) return
        canvas.width = W
        canvas.height = H
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.globalCompositeOperation = 'source-over'
        ctx.drawImage(bg, 0, 0, W, H)
        const layer = document.createElement('canvas')
        layer.width = W
        layer.height = H
        const lctx = layer.getContext('2d')!
        const tint = document.createElement('canvas')
        const tctx = tint.getContext('2d')!
        masks.forEach((m, i) => {
          const img = maskImgs[i]!
          const bx = Math.round(m.o.box.x * W)
          const by = Math.round(m.o.box.y * H)
          const bw = Math.max(1, Math.round(m.o.box.w * W))
          const bh = Math.max(1, Math.round(m.o.box.h * H))
          tint.width = bw
          tint.height = bh
          tctx.globalCompositeOperation = 'source-over'
          tctx.fillStyle = m.p.color
          tctx.fillRect(0, 0, bw, bh)
          tctx.globalCompositeOperation = 'destination-in'
          tctx.drawImage(img, 0, 0, bw, bh)
          lctx.globalCompositeOperation = 'lighter'
          lctx.globalAlpha = Math.min(1, m.p.intensity * m.o.weight)
          lctx.drawImage(tint, bx, by)
        })
        for (const p of paints)
          for (const o of p.overlays)
            if (o.type === 'radial' && p.intensity > 0) {
              lctx.save()
              lctx.globalCompositeOperation = 'lighter'
              lctx.globalAlpha = Math.min(1, p.intensity * o.weight)
              lctx.translate(o.cx * W, o.cy * H)
              lctx.rotate((o.rotDeg * Math.PI) / 180)
              lctx.scale(o.rx * W, o.ry * H)
              const g = lctx.createRadialGradient(0, 0, 0, 0, 0, 1)
              g.addColorStop(
                o.falloff === 'hard' ? 0.55 : o.falloff === 'medium' ? 0.3 : 0,
                p.color,
              )
              g.addColorStop(1, 'rgba(0,0,0,0)')
              lctx.fillStyle = g
              lctx.fillRect(-1, -1, 2, 2)
              lctx.restore()
            }
        if (art.background === 'transparent') {
          lctx.globalAlpha = 1
          lctx.globalCompositeOperation = 'destination-in'
          lctx.drawImage(bg, 0, 0, W, H)
        }
        ctx.globalCompositeOperation = 'lighter'
        ctx.drawImage(layer, 0, 0)
        canvas.dataset.drawn = 'true'
      })
      .catch((e: unknown) => {
        if (!cancelled) onError(e instanceof Error ? e.message : 'room image')
      })
    return () => {
      cancelled = true
    }
    // `key` captures every input that changes the picture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return <canvas ref={ref} className="room-canvas" aria-hidden="true" />
}
