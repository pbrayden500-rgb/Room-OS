import { describe, expect, it } from 'vitest'
import { clusterHotspots, pinInside } from './hotspots'

const hs = (id: string, x: number, y: number) => ({ id, deviceId: id, x, y })

describe('hotspot clustering', () => {
  it('leaves well-separated hotspots alone', () => {
    const out = clusterHotspots([hs('a', 100, 100), hs('b', 300, 100)], 60)
    expect(out).toHaveLength(2)
    expect(out.every((p) => p.members.length === 1)).toBe(true)
  })

  it('merges hotspots closer than the touch target and centres the cluster', () => {
    const out = clusterHotspots([hs('a', 100, 100), hs('b', 140, 100), hs('c', 400, 300)], 60)
    expect(out).toHaveLength(2)
    const cluster = out.find((p) => p.members.length === 2)!
    expect(cluster.x).toBe(120)
    expect(cluster.key).toBe('cluster:a+b')
  })

  it('chains merges so no two targets overlap', () => {
    const out = clusterHotspots(
      [hs('a', 0, 0), hs('b', 50, 0), hs('c', 100, 0), hs('d', 150, 0)],
      60,
    )
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++)
        expect(Math.hypot(out[i]!.x - out[j]!.x, out[i]!.y - out[j]!.y)).toBeGreaterThanOrEqual(60)
  })

  it('pins hotspots outside the container to the nearest edge', () => {
    const [p] = clusterHotspots([hs('a', -40, 120)], 60)
    const pinned = pinInside(p!, 800, 400, 30)
    expect(pinned).toMatchObject({ x: 30, y: 120, pinned: true })
    expect(pinInside({ ...p!, x: 200 }, 800, 400, 30).pinned).toBe(false)
  })
})
