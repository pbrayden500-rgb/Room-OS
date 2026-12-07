/**
 * Hotspot placement on screen: clustering of crowded hotspots and pinning of hotspots
 * that fall outside the visible part of the image (ROOM_VISUALIZATION_PLAN.md §6).
 */
export interface ScreenHotspot {
  id: string
  deviceId: string
  x: number
  y: number
}

export interface PlacedHotspot {
  /** Stable key: the hotspot id, or "cluster:" + member ids. */
  key: string
  x: number
  y: number
  members: ScreenHotspot[]
  /** True when moved inside the container because its real position is cropped away. */
  pinned: boolean
}

/**
 * Greedy single-link clustering: hotspots closer than `minDist` (the touch target size)
 * merge, so no two touch targets overlap.
 */
export function clusterHotspots(spots: ScreenHotspot[], minDist: number): PlacedHotspot[] {
  const groups: ScreenHotspot[][] = []
  for (const s of spots) {
    const near = groups.filter((g) => g.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < minDist))
    if (near.length === 0) groups.push([s])
    else {
      const merged = [...near.flat(), s]
      for (const g of near) groups.splice(groups.indexOf(g), 1)
      groups.push(merged)
    }
  }
  // Merging can bring cluster centres close to other groups; repeat until stable.
  let changed = true
  let placed = groups.map(toPlaced)
  while (changed) {
    changed = false
    outer: for (let i = 0; i < placed.length; i++)
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i]!
        const b = placed[j]!
        if (Math.hypot(a.x - b.x, a.y - b.y) < minDist) {
          placed.splice(j, 1)
          placed[i] = toPlaced([...a.members, ...b.members])
          changed = true
          break outer
        }
      }
  }
  placed = placed.map((p) => ({ ...p, members: [...p.members].sort((a, b) => a.x - b.x) }))
  return placed.sort((a, b) => a.y - b.y || a.x - b.x)
}

function toPlaced(members: ScreenHotspot[]): PlacedHotspot {
  const x = members.reduce((s, m) => s + m.x, 0) / members.length
  const y = members.reduce((s, m) => s + m.y, 0) / members.length
  const key =
    members.length === 1
      ? members[0]!.id
      : `cluster:${members
          .map((m) => m.id)
          .sort()
          .join('+')}`
  return { key, x, y, members, pinned: false }
}

/** Keeps hotspots reachable: anything outside the container is pinned to its edge. */
export function pinInside(p: PlacedHotspot, w: number, h: number, margin: number): PlacedHotspot {
  const x = Math.min(w - margin, Math.max(margin, p.x))
  const y = Math.min(h - margin, Math.max(margin, p.y))
  const pinned = Math.abs(x - p.x) > 0.5 || Math.abs(y - p.y) > 0.5
  return pinned ? { ...p, x, y, pinned } : p
}
