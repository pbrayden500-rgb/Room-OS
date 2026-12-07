import type { ReactNode } from 'react'

/** Global SIMULATION indicator (CLAUDE.md §4: every screen shows it while simulated). */
export function SimBadge({ compact = false, title }: { compact?: boolean; title?: string }) {
  return (
    <span
      className="sim-badge"
      role="status"
      title={title ?? 'All devices are simulated. No real lights are being controlled.'}
    >
      {compact ? 'SIM' : 'SIMULATION'}
    </span>
  )
}

export type TagTone = 'neutral' | 'info' | 'warn' | 'danger' | 'ok' | 'sim' | 'accent'

/** Small labelled tag. `dashed` marks provisional or future items (DESIGN_SYSTEM §9). */
export function Tag({
  children,
  tone = 'neutral',
  dashed = false,
  icon,
  title,
}: {
  children: ReactNode
  tone?: TagTone
  dashed?: boolean
  icon?: ReactNode
  title?: string
}) {
  return (
    <span className={`tag tag--${tone}${dashed ? ' tag--dashed' : ''}`} title={title}>
      {icon}
      {children}
    </span>
  )
}
