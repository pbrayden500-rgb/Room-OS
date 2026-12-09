import { useEffect, type ReactNode } from 'react'
import { getApi } from '../state/api'
import { useRoom } from '../state/room'

/** While the service cannot be reached at start, try again this often by itself. */
const START_RETRY_MS = 5000

/**
 * Connects the room store to the RoomApi once, and shows loading and error states.
 * The API lives for the whole app session (StrictMode remounts only resubscribe).
 */
export function Boot({ children }: { children: ReactNode }) {
  const status = useRoom((s) => s.status)
  const error = useRoom((s) => s.error)
  const errorCode = useRoom((s) => s.errorCode)

  // The kiosk browser may start before the service: keep trying instead of waiting for a tap.
  useEffect(() => {
    if (status !== 'error' || errorCode !== 'offline') return
    const t = setInterval(() => void useRoom.getState().resync(getApi()), START_RETRY_MS)
    return () => clearInterval(t)
  }, [status, errorCode])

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

  // ROOM OS has no sign-in. The service refuses screens that are not on the home network,
  // that use an unknown address for it, or that come through another web site.
  if (status === 'error' && errorCode === 'forbidden')
    return (
      <div className="boot" role="alert">
        <p className="boot__title">ROOM OS did not accept this screen</p>
        <p className="t-muted">
          {error} ROOM OS works only on the room&apos;s home Wi-Fi network. Connect to it and open
          ROOM OS by the Pi&apos;s address or name.
        </p>
        <button className="btn btn--primary" type="button" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    )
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
