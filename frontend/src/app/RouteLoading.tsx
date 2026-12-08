/** Shown only while the first screen of a cold start downloads (usually a few ms). */
export function RouteLoading() {
  return (
    <div className="boot" aria-busy="true">
      <p className="boot__title">ROOM OS</p>
      <p className="t-muted">Loading…</p>
    </div>
  )
}
