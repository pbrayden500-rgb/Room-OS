import { describe, expect, it } from 'vitest'
import { detectLayout } from './layout'

const v = (width: number, height: number, coarse = false, kiosk = false) => ({
  width,
  height,
  coarsePointer: coarse,
  kiosk,
})

describe('detectLayout', () => {
  it('treats the kiosk viewport (1024 × 576 at scale 1.25) as panel', () => {
    expect(detectLayout(v(1024, 576, true))).toEqual({
      mode: 'panel',
      orientation: 'landscape',
      compact: false,
    })
  })

  it('treats the fallback kiosk viewport (853 × 480 at scale 1.5) as compact panel', () => {
    expect(detectLayout(v(853, 480, true))).toMatchObject({ mode: 'panel', compact: true })
  })

  it('forces panel mode with the kiosk flag even on large screens', () => {
    expect(detectLayout(v(1440, 900, false, true)).mode).toBe('panel')
  })

  it('does not force the landscape panel layout onto a portrait kiosk window', () => {
    expect(detectLayout(v(390, 844, true, true)).mode).toBe('phone')
  })

  it('detects iPhone portrait and landscape', () => {
    expect(detectLayout(v(390, 844, true))).toMatchObject({
      mode: 'phone',
      orientation: 'portrait',
    })
    expect(detectLayout(v(844, 390, true))).toMatchObject({
      mode: 'phone',
      orientation: 'landscape',
    })
    expect(detectLayout(v(932, 430, true))).toMatchObject({
      mode: 'phone',
      orientation: 'landscape',
    })
  })

  it('detects tablets in both orientations', () => {
    expect(detectLayout(v(820, 1180, true)).mode).toBe('tablet')
    expect(detectLayout(v(1180, 820, true)).mode).toBe('tablet')
  })

  it('detects desktop browsers with a fine pointer', () => {
    expect(detectLayout(v(1440, 900)).mode).toBe('desktop')
  })

  it('honours a forced mode', () => {
    expect(detectLayout({ ...v(1440, 900), forced: 'phone' }).mode).toBe('phone')
    expect(detectLayout({ ...v(1440, 900), forced: 'auto' }).mode).toBe('desktop')
  })
})
