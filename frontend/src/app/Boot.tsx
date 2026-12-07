import { useEffect, type ReactNode } from 'react'
import { getApi } from '../state/api'
import { useRoom } from '../state/room'

/**
 * Connects the room store to the RoomApi once, and shows loading and error states.
 * The API lives for the whole app session (StrictMode remounts only resubscribe).
 */
export function Boot({ children }: { children: ReactNode }) {
  const status = useRoom((s) => s.status)
  const error = useRoom((s) => s.error)

  useEffect(() => {
    let unsubscribe: (() => void) | null = null
    let cancelled = false
    void useRoom
      .getState()
      .connect(getApi())
      .then((u) => {
        if (cancelled) u()
        else unsubscribe = u
      })
    const flush = () => {
      const api = getApi() as { flush?: () => void }
      api.flush?.()
    }
    window.addEventListener('pagehide', flush)
    return () => {
      cancelled = true
      unsubscribe?.()
      window.removeEventListener('pagehide', flush)
    }
  }, [])

  if (status === 'error')
    return (
      <div className="boot" role="alert">
        <p className="boot__title">ROOM OS could not start</p>
        <p className="t-muted">{error}</p>
        <button className="btn btn--primary" type="button" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    )
  if (status !== 'ready')
    return (
      <div className="boot" aria-busy="true">
        <p className="boot__title">ROOM OS</p>
        <p className="t-muted">Starting…</p>
      </div>
    )
  return <>{children}</>
}
