import { describe, expect, it } from 'vitest'
import { chooseFitMode, computeFit, toArtwork, toScreen, visibleArtwork } from './fit'

const art = { artW: 1536, artH: 1024, focal: { x: 0.5, y: 0.5 } }

describe('room fit', () => {
  it('covers a wide container and crops top and bottom around the focal point', () => {
    const fit = computeFit({ ...art, containerW: 1200, containerH: 600, mode: 'cover' })
    expect(fit.scale).toBeCloseTo(1200 / 1536)
    expect(fit.offX).toBe(0)
    expect(fit.offY).toBeCloseTo((600 - 800) / 2)
    const v = visibleArtwork(fit)
    expect(v.x0).toBe(0)
    expect(v.y0).toBeCloseTo(0.125)
  })

  it('keeps the focal point in view but never shows past the artwork edge', () => {
    const fit = computeFit({
      ...art,
      focal: { x: 0.95, y: 0.5 },
      containerW: 600,
      containerH: 600,
      mode: 'cover',
    })
    expect(fit.offX).toBeCloseTo(600 - fit.stageW)
    const right = toScreen(fit, 1, 0.5)
    expect(right.x).toBeCloseTo(600)
  })

  it('contains with letterboxing', () => {
    const fit = computeFit({ ...art, containerW: 400, containerH: 800, mode: 'contain' })
    expect(fit.stageW).toBeCloseTo(400)
    expect(fit.offY).toBeCloseTo((800 - 400 * (1024 / 1536)) / 2)
  })

  it('round-trips screen and artwork coordinates', () => {
    const fit = computeFit({ ...art, containerW: 1024, containerH: 520, mode: 'cover' })
    const s = toScreen(fit, 0.3, 0.7)
    const a = toArtwork(fit, s.x, s.y)
    expect(a.x).toBeCloseTo(0.3)
    expect(a.y).toBeCloseTo(0.7)
  })

  it('switches to contain outside the safe aspect range', () => {
    expect(chooseFitMode(1000, 600)).toBe('cover')
    expect(chooseFitMode(390, 600)).toBe('contain')
    expect(chooseFitMode(1400, 500)).toBe('contain')
    expect(chooseFitMode(1900, 1000)).toBe('contain')
    expect(chooseFitMode(1000, 600, 'contain')).toBe('contain')
  })

  it('keeps the safe area visible for every cover-fit aspect in range', () => {
    for (const aspect of [1.05, 1.3, 1.6, 1.78, 1.875]) {
      const fit = computeFit({ ...art, containerW: 1000, containerH: 1000 / aspect, mode: 'cover' })
      const v = visibleArtwork(fit)
      expect(v.x0).toBeLessThanOrEqual(0.15 + 1e-9)
      expect(v.x1).toBeGreaterThanOrEqual(0.85 - 1e-9)
      expect(v.y0).toBeLessThanOrEqual(0.1 + 1e-9)
      expect(v.y1).toBeGreaterThanOrEqual(0.9 - 1e-9)
    }
  })
})
