import { usePrefs } from '../state/prefs'
import { prefersReducedMotion } from './env'

/** True when motion is reduced or off, by the owner's choice or the system setting. */
export function useReducedMotion(): boolean {
  const motion = usePrefs((s) => s.motion)
  if (motion === 'system') return prefersReducedMotion()
  return motion === 'reduced' || motion === 'off'
}
