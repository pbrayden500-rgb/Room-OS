import { useMemo } from 'react'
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
