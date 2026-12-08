/**
 * Confirmation dialog for destructive actions only (INTERACTION_SPECIFICATION §6).
 * The body says exactly what will happen; the confirming button names the action.
 */
import { useId, useRef } from 'react'
import { useUi } from '../state/ui'
import { useFocusTrap } from './Sheet'

function ConfirmDialog() {
  const req = useUi((s) => s.confirm)!
  const setConfirm = useUi((s) => s.setConfirm)
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const bodyId = useId()
  const finish = (ok: boolean) => {
    req.resolve(ok)
    setConfirm(null)
  }
  useFocusTrap(ref, () => finish(false))
  return (
    <div className="dialog-root">
      <div className="sheet-scrim" aria-hidden="true" onClick={() => finish(false)} />
      <div
        ref={ref}
        className="dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
      >
        <h2 className="dialog__title" id={titleId}>
          {req.title}
        </h2>
        <p className="dialog__body" id={bodyId}>
          {req.body}
        </p>
        <div className="dialog__actions">
          <button
            type="button"
            className="btn btn--outline"
            data-autofocus
            onClick={() => finish(false)}
          >
            {req.cancelLabel ?? 'Cancel'}
          </button>
          <button
            type="button"
            className={`btn ${req.danger ? 'btn--danger-fill' : 'btn--primary'}`}
            onClick={() => finish(true)}
          >
            {req.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export function ConfirmHost() {
  const open = useUi((s) => s.confirm !== null)
  return open ? <ConfirmDialog /> : null
}
