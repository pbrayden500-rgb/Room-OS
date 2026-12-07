/**
 * Maps normalized artwork coordinates to the screen (ROOM_VISUALIZATION_PLAN.md §3, §7).
 * One utility shared by the renderers, hotspots and the room editor, so everything stays
 * aligned at any container size.
 */
export type FitMode = 'cover' | 'contain'

export interface Fit {
  mode: FitMode
  scale: number
  stageW: number
  stageH: number
  offX: number
  offY: number
  containerW: number
  containerH: number
}

export interface FitInput {
  containerW: number
  containerH: number
  artW: number
  artH: number
  focal: { x: number; y: number }
  mode: FitMode
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * Container aspect ratios inside this range keep the safe area (x 15–85 %, y 10–90 %) of
 * 3:2 artwork visible with cover fit: 1.5 × 0.7 = 1.05 and 1.5 / 0.8 = 1.875.
 * (The Phase 3B plan said 2.0; that would crop the vertical safe area.)
 */
export const COVER_ASPECT = { min: 1.05, max: 1.875 } as const

export function chooseFitMode(
  containerW: number,
  containerH: number,
  preferred: FitMode = 'cover',
): FitMode {
  if (preferred === 'contain' || containerH <= 0) return 'contain'
  const aspect = containerW / containerH
  return aspect >= COVER_ASPECT.min && aspect <= COVER_ASPECT.max ? 'cover' : 'contain'
}

export function computeFit(i: FitInput): Fit {
  const cw = Math.max(0, i.containerW)
  const ch = Math.max(0, i.containerH)
  const sx = cw / i.artW
  const sy = ch / i.artH
  const scale = i.mode === 'cover' ? Math.max(sx, sy) : Math.min(sx, sy)
  const stageW = i.artW * scale
  const stageH = i.artH * scale
  let offX: number
  let offY: number
  if (i.mode === 'cover') {
    offX = clamp(cw / 2 - i.focal.x * stageW, cw - stageW, 0)
    offY = clamp(ch / 2 - i.focal.y * stageH, ch - stageH, 0)
  } else {
    offX = (cw - stageW) / 2
    offY = (ch - stageH) / 2
  }
  return { mode: i.mode, scale, stageW, stageH, offX, offY, containerW: cw, containerH: ch }
}

export function toScreen(fit: Fit, x: number, y: number): { x: number; y: number } {
  return { x: fit.offX + x * fit.stageW, y: fit.offY + y * fit.stageH }
}

export function toArtwork(fit: Fit, sx: number, sy: number): { x: number; y: number } {
  return { x: (sx - fit.offX) / fit.stageW, y: (sy - fit.offY) / fit.stageH }
}

/** The part of the artwork that is visible, in normalized coordinates. */
export function visibleArtwork(fit: Fit): { x0: number; y0: number; x1: number; y1: number } {
  const a = toArtwork(fit, 0, 0)
  const b = toArtwork(fit, fit.containerW, fit.containerH)
  return { x0: clamp(a.x, 0, 1), y0: clamp(a.y, 0, 1), x1: clamp(b.x, 0, 1), y1: clamp(b.y, 0, 1) }
}
