import { WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatClock } from '../lib/format'
import { getApi } from '../state/api'
import { notify } from '../state/notices'
import { useRoom } from '../state/room'

/**
 * Shown while this screen cannot reach the ROOM OS service. Everything on screen is the
 * last known state; anything sent fails at once with a clear message rather than hanging.
 */
export function LinkBanner() {
  const link = useRoom((s) => s.link)
  const lostAt = useRoom((s) => s.linkLostAt)
  const clock = useRoom((s) => s.settings?.units.clock ?? '12h')
  const [retrying, setRetrying] = useState(false)
  const wasDownRef = useRef(false)

  useEffect(() => {
    if (link === 'online' && wasDownRef.current)
      notify('ok', 'Connected to ROOM OS again. Everything is up to date.')
    wasDownRef.current = link !== 'online'
  }, [link])

  if (link === 'online') return null
  const since = lostAt ? formatClock(new Date(lostAt), clock) : null
  const retry = async () => {
    setRetrying(true)
    const ok = await useRoom.getState().resync(getApi())
    setRetrying(false)
    if (!ok) notify('warn', 'Still not connected. ROOM OS keeps trying on its own.')
  }
  return (
    <div className="link-banner" role="alert">
      <WifiOff aria-hidden="true" className="link-banner__icon" />
      <div className="link-banner__text">
        <p className="link-banner__title">
          {link === 'reconnecting' ? 'Reconnecting to ROOM OS…' : 'Not connected to ROOM OS'}
        </p>
        <p className="link-banner__sub">
          Showing the last known state{since ? ` from ${since}` : ''}. Controls work again when it
          reconnects.
        </p>
      </div>
      <button
        type="button"
        className="btn btn--outline btn--sm"
        onClick={() => void retry()}
        disabled={retrying}
      >
        {retrying ? 'Trying…' : 'Try again'}
      </button>
    </div>
  )
}
