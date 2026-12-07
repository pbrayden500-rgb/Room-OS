import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import { useNotices, type NoticeTone } from '../state/notices'

const ICONS: Record<NoticeTone, typeof Info> = {
  info: Info,
  ok: CircleCheck,
  warn: TriangleAlert,
  error: CircleAlert,
}

/** Toast region. Polite announcements; errors use role="alert". */
export function Toaster() {
  const items = useNotices((s) => s.items)
  const dismiss = useNotices((s) => s.dismiss)
  return (
    <div className="toaster" aria-live="polite">
      {items.map((n) => {
        const Icon = ICONS[n.tone]
        return (
          <div
            key={n.id}
            className={`toast toast--${n.tone}`}
            role={n.tone === 'error' ? 'alert' : 'status'}
          >
            <Icon aria-hidden="true" />
            <span className="toast__text">{n.text}</span>
            {n.action ? (
              <button
                type="button"
                className="toast__action"
                onClick={() => {
                  n.action?.run()
                  dismiss(n.id)
                }}
              >
                {n.action.label}
              </button>
            ) : null}
            <button
              className="toast__close"
              type="button"
              aria-label="Dismiss"
              onClick={() => dismiss(n.id)}
            >
              <X aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
