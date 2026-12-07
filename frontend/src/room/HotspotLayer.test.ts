import { describe, expect, it } from 'vitest'
import { computeFit } from './fit'
import { placeHotspots } from './HotspotLayer'
import { placeholderManifest } from './placeholderManifest'

const room = placeholderManifest()
const front = room.viewpoints.find((v) => v.id === 'front')!
const all = () => true

function fitFor(w: number, h: number, mode: 'cover' | 'contain' = 'cover') {
  return computeFit({
    containerW: w,
    containerH: h,
    artW: 3,
    artH: 2,
    focal: front.artwork.focal,
    mode,
  })
}

describe('placeHotspots', () => {
  it('places every device of the placeholder room on the large 3:2 desktop view', () => {
    const placed = placeHotspots(front, fitFor(1000, 667), all, 40)
    const ids = placed.flatMap((p) => p.members.map((m) => m.deviceId)).sort()
    expect(ids).toEqual(['L-01', 'L-02', 'L-03', 'L-04', 'L-05', 'L-06', 'L-07'])
    expect(placed.every((p) => !p.pinned)).toBe(true)
  })

  it('never lets two touch targets overlap', () => {
    for (const [w, h, t] of [
      [590, 500, 60],
      [470, 420, 60],
      [358, 236, 44],
      [1000, 667, 40],
    ] as const) {
      const placed = placeHotspots(front, fitFor(w, h), all, t)
      for (let i = 0; i < placed.length; i++)
        for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i]!
          const b = placed[j]!
          expect(
            Math.hypot(a.x - b.x, a.y - b.y),
            `${w}×${h} ${a.key} vs ${b.key}`,
          ).toBeGreaterThanOrEqual(t)
        }
    }
  })

  it('keeps every hotspot inside the container', () => {
    const placed = placeHotspots(front, fitFor(300, 300), all, 44)
    for (const p of placed) {
      expect(p.x).toBeGreaterThanOrEqual(22)
      expect(p.x).toBeLessThanOrEqual(278)
      expect(p.y).toBeGreaterThanOrEqual(22)
      expect(p.y).toBeLessThanOrEqual(278)
    }
  })

  it('skips hotspots of devices that do not exist', () => {
    const placed = placeHotspots(front, fitFor(1000, 667), (id) => id !== 'L-03', 40)
    expect(placed.flatMap((p) => p.members.map((m) => m.deviceId))).not.toContain('L-03')
  })
})
