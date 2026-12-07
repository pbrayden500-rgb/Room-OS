import { describe, expect, it } from 'vitest'
import type { MaskOverlay } from '../../contracts/room'
import { maskLayerStyle } from './CssRoomRenderer'

const mask = (id: string, x: number, y: number, w: number, h: number): MaskOverlay => ({
  type: 'mask',
  id,
  src: `room/m/${id}.webp`,
  box: { x, y, w, h },
  weight: 1,
  surface: 'wall',
  placeholder: true,
})

const resolve = (s: string) => `/base/${s}`

describe('maskLayerStyle', () => {
  it('places one mask exactly on its box', () => {
    const st = maskLayerStyle([mask('a', 0.1, 0.2, 0.3, 0.4)], resolve)!
    expect(st).toMatchObject({ left: '10%', top: '20%', width: '30%', height: '40%' })
    expect(st.maskImage).toBe('url("/base/room/m/a.webp")')
    expect(st.maskSize).toBe('100% 100%')
    expect(st.maskPosition).toBe('0% 0%')
  })

  it('combines several masks in one layer over their union box', () => {
    const a = mask('a', 0.1, 0.1, 0.2, 0.2) // union: x 0.1–0.6, y 0.1–0.5
    const b = mask('b', 0.4, 0.3, 0.2, 0.2)
    const st = maskLayerStyle([a, b], resolve)!
    expect(st).toMatchObject({ left: '10%', top: '10%', width: '50%', height: '40%' })
    expect(st.maskImage).toBe('url("/base/room/m/a.webp"), url("/base/room/m/b.webp")')
    expect(st.maskSize).toBe('40% 50%, 40% 50%')
    // b: (0.4 − 0.1) / (0.5 − 0.2) = 100 %; (0.3 − 0.1) / (0.4 − 0.2) = 100 %
    expect(st.maskPosition).toBe('0% 0%, 100% 100%')
    expect(st.WebkitMaskImage).toBe(st.maskImage)
  })

  it('places a mask at the right offset inside the union (p% aligns p% of both boxes)', () => {
    const st = maskLayerStyle([mask('a', 0, 0, 1, 1), mask('b', 0.25, 0.5, 0.5, 0.25)], resolve)!
    // offset = p × (union − box): 0.25 = p × 0.5 → 50 %; 0.5 = p × 0.75 → 66.6667 %
    expect(st.maskPosition).toBe('0% 0%, 50% 66.6667%')
  })

  it('returns null when an asset cannot be resolved', () => {
    expect(maskLayerStyle([mask('a', 0, 0, 1, 1)], () => null)).toBeNull()
    expect(maskLayerStyle([], resolve)).toBeNull()
  })
})
