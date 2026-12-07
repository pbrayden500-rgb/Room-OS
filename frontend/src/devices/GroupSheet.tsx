/** Group editor (SCREEN_INVENTORY D-06): name, icon and members. */
import { Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { Sheet } from '../components/Sheet'
import { newId } from '../lib/env'
import { GROUP_ICON_NAMES, NamedIcon } from '../lib/icons'
import { deleteGroup, saveGroup } from '../state/actions'
import { notify } from '../state/notices'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'

export function GroupSheet({ groupId }: { groupId: string | null }) {
  const existing = useRoom((s) => (groupId ? s.groups.find((g) => g.id === groupId) : undefined))
  const devices = useRoom((s) => s.devices)
  const close = useUi((s) => s.closeSheet)
  const [name, setName] = useState(existing?.name ?? '')
  const [icon, setIcon] = useState(existing?.icon ?? 'layers')
  const [members, setMembers] = useState<string[]>(existing?.deviceIds ?? [])
  const [error, setError] = useState<string | null>(null)
  const nameId = useId()
  const errId = useId()
  const valid = name.trim().length > 0 && members.length > 0
  const submit = async () => {
    if (!valid) {
      setError(name.trim() ? 'Choose at least one light.' : 'Give the group a name.')
      return
    }
    const err = await saveGroup({
      id: existing?.id ?? newId('group'),
      name: name.trim(),
      icon,
      deviceIds: devices.filter((d) => members.includes(d.id)).map((d) => d.id),
    })
    if (err) setError(err)
    else {
      notify('ok', `Group “${name.trim()}” saved.`)
      close()
    }
  }
  return (
    <Sheet
      title={existing ? `Edit ${existing.name}` : 'New group'}
      subtitle="Groups switch several lights together."
      onClose={close}
      footer={
        <>
          {existing ? (
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => void deleteGroup(existing).then((ok) => ok && close())}
            >
              <Trash2 aria-hidden="true" />
              Delete
            </button>
          ) : null}
          <span className="sheet__footer-spacer" />
          <button type="button" className="btn btn--ghost" onClick={close}>
            Cancel
          </button>
          <button type="button" className="btn btn--primary" onClick={() => void submit()}>
            Save group
          </button>
        </>
      }
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <label className="field" htmlFor={nameId}>
          <span className="field__label">Name</span>
          <input
            id={nameId}
            className="input"
            value={name}
            maxLength={40}
            autoComplete="off"
            data-autofocus
            aria-describedby={error ? errId : undefined}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <fieldset className="field">
          <legend className="field__label">Icon</legend>
          <div className="chips">
            {GROUP_ICON_NAMES.map((n) => {
              return (
                <button
                  key={n}
                  type="button"
                  className="chip chip--icon"
                  aria-label={n.replace('-', ' ')}
                  aria-pressed={icon === n}
                  onClick={() => setIcon(n)}
                >
                  <NamedIcon name={n} aria-hidden="true" />
                </button>
              )
            })}
          </div>
        </fieldset>
        <fieldset className="field">
          <legend className="field__label">Lights ({members.length})</legend>
          <div className="checklist">
            {devices.map((d) => (
              <label key={d.id} className="check">
                <input
                  type="checkbox"
                  checked={members.includes(d.id)}
                  onChange={(e) =>
                    setMembers((m) =>
                      e.target.checked ? [...m, d.id] : m.filter((x) => x !== d.id),
                    )
                  }
                />
                <span className="check__box" aria-hidden="true" />
                <span className="check__label">
                  {d.name}
                  <span className="t-sm t-muted"> · {d.location}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {error ? (
          <p className="field__error" id={errId} role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Sheet>
  )
}
