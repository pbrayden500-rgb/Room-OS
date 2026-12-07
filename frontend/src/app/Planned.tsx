import { Screen } from './Screen'

/** Development placeholder for screens of later milestones (removed by M9). */
export function Planned({ title, milestone }: { title: string; milestone: string }) {
  return (
    <Screen title={title}>
      <div className="empty">
        <p className="empty__title">{title}</p>
        <p className="t-muted">Arrives in milestone {milestone} of Phase 4.</p>
      </div>
    </Screen>
  )
}
