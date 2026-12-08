import { Lock } from 'lucide-react'
import { PinHost } from '../components/PinHost'
import { getApi } from '../state/api'
import { requestPin, useOwner } from '../state/owner'
import { useRoom } from '../state/room'

/**
 * Shown when this browser is not signed in to the ROOM OS service (a new phone, or after
 * “Sign out other screens”). The owner PIN is entered once; the service then remembers this
 * browser with a session cookie (30 days without use on a phone, a year on the wall panel).
 */
export function SignIn() {
  const message = useRoom((s) => s.error)
  const signIn = async () => {
    const pin = await requestPin({
      title: 'Sign in',
      body: 'Enter the owner PIN to use this screen with ROOM OS.',
      mode: 'signin',
      confirmLabel: 'Sign in',
    })
    if (!pin) return
    useOwner.getState().unlock(pin)
    await useRoom.getState().resync(getApi())
  }
  return (
    <div className="boot" role="main">
      <Lock aria-hidden="true" className="boot__icon" />
      <h1 className="boot__title">Sign in to ROOM OS</h1>
      <p className="t-muted">
        This screen is not signed in yet. You need the owner PIN once; ROOM OS then remembers this
        browser.
      </p>
      {message && message !== 'Sign in to ROOM OS with the owner PIN.' ? (
        <p className="t-sm t-muted">{message}</p>
      ) : null}
      <button className="btn btn--primary" type="button" onClick={() => void signIn()}>
        Enter owner PIN
      </button>
      <PinHost />
    </div>
  )
}
