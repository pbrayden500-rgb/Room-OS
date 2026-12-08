import { useEffect, useRef } from 'react'
import { useBlocker } from 'react-router'
import { confirmAction } from '../state/ui'

/**
 * Asks before leaving a screen with unsaved changes (route changes only). Set
 * `done.current = true` after saving or deleting so the next navigation is not blocked.
 */
export function useUnsavedPrompt(dirty: boolean, what: string) {
  const done = useRef(false)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !done.current && currentLocation.pathname !== nextLocation.pathname,
  )
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void confirmAction({
      title: `Discard changes to this ${what}?`,
      body: 'Your changes have not been saved.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep editing',
      danger: true,
    }).then((ok) => (ok ? blocker.proceed() : blocker.reset()))
  }, [blocker, what])
  return done
}
