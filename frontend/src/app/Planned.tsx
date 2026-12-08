import type { ReactNode } from 'react'
import { Screen } from './Screen'

/** Development placeholder for screens of later milestones (removed by M9). */
export function Planned({
  title,
  milestone,
  children,
}: {
  title: string
  milestone: string
  children?: ReactNode
}) {
  return (
    <Screen title={title}>
      <div className="empty">
        <p className="empty__title">{title}</p>
        <p className="t-muted">Arrives in milestone {milestone} of Phase 4.</p>
        {children}
      </div>
    </Screen>
  )
}
