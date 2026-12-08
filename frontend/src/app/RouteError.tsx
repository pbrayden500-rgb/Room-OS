import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { Screen } from './Screen'

/** A screen failed to load or crashed. Navigation stays usable, so the room can still be controlled. */
export function RouteError() {
  const error = useRouteError()
  const chunk =
    error instanceof Error &&
    /dynamically imported module|Importing a module script/i.test(error.message)
  const detail = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Unknown error'
  return (
    <Screen title="Something went wrong">
      <div className="empty" role="alert">
        <p className="empty__title">This screen could not be opened</p>
        <p className="t-muted">
          {chunk
            ? 'Part of ROOM OS could not be downloaded. Check that this device can reach ROOM OS.'
            : 'The rest of ROOM OS still works. Reloading usually fixes this.'}
        </p>
        <p className="t-xs t-muted">{detail}</p>
        <div className="settings__actions">
          <button
            className="btn btn--primary"
            type="button"
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
          <Link className="btn btn--outline" to="/">
            Go to Home
          </Link>
        </div>
      </div>
    </Screen>
  )
}
