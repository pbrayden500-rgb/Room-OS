import { useMemo } from 'react'
import type { Scene } from '../contracts/schemas'
import { usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { sceneIsActive } from './sceneModel'

/** Ids of the scenes the room currently shows (usually none or one). */
export function useActiveSceneIds(): Set<string> {
  const scenes = useRoom((s) => s.scenes)
  const devices = useRoom((s) => s.devices)
  const states = useRoom((s) => s.states)
  return useMemo(
    () => new Set(scenes.filter((sc) => sceneIsActive(sc, devices, states)).map((sc) => sc.id)),
    [scenes, devices, states],
  )
}

/**
 * The scenes on Home: the ones chosen in customization, otherwise favourites, then the
 * most recently used, up to `max`.
 */
export function pickHomeScenes(scenes: Scene[], chosen: string[], max: number): Scene[] {
  const byId = new Map(scenes.map((s) => [s.id, s]))
  const picked = chosen.map((id) => byId.get(id)).filter((s): s is Scene => Boolean(s))
  if (picked.length) return picked.slice(0, max)
  const favs = scenes.filter((s) => s.favorite)
  const rest = scenes
    .filter((s) => !s.favorite)
    .sort((a, b) => (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? ''))
  return [...favs, ...rest].slice(0, max)
}

export function useHomeScenes(max = 4): Scene[] {
  const scenes = useRoom((s) => s.scenes)
  const chosen = usePrefs((s) => s.homeSceneIds)
  return useMemo(() => pickHomeScenes(scenes, chosen, max), [scenes, chosen, max])
}
