import { Link } from 'react-router'
import { Screen } from './Screen'

/** Shown for an unknown address, e.g. an old bookmark. */
export function NotFound() {
  return (
    <Screen title="Page not found">
      <div className="empty">
        <p className="empty__title">This page does not exist</p>
        <p className="t-muted">The address may be from an older version of ROOM OS.</p>
        <Link className="btn btn--primary" to="/">
          Go to Home
        </Link>
      </div>
    </Screen>
  )
}
