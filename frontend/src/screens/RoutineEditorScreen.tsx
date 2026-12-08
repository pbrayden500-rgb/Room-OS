/**
 * Routine editor (RT-02): When, Only if, Then and Options. Every value is chosen with
 * touch-sized controls. Routines with a time or sun trigger never run while the clock
 * is not set; that option is shown locked on.
 */
import { ArrowLeft, Lock, Play, Plus, Trash2, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { Screen } from '../app/Screen'
import { Tag } from '../components/Badges'
import { DayChips, TimeStepper, ValueStepper } from '../components/controls/ValueStepper'
import type { Condition, Device, Routine, RoutineAction, Trigger } from '../contracts/schemas'
import { DeviceControls } from '../devices/DeviceSheet'
import { newId } from '../lib/env'
import { formatTemp } from '../lib/format'
import { useUnsavedPrompt } from '../lib/useUnsavedPrompt'
import {
  blankRoutine,
  conditionText,
  isTimed,
  routineActionText,
  triggerOfType,
  validateRoutine,
} from '../routines/routineModel'
import { mergePatch, stateForAction } from '../scenes/sceneModel'
import { deleteRoutine, saveRoutine, testRunRoutine } from '../state/actions'
import { notify } from '../state/notices'
import { useRoom } from '../state/room'

const EPOCH = new Date(0).toISOString()

const TRIGGER_KINDS: Array<{ type: Trigger['type']; label: string }> = [
  { type: 'time', label: 'Time' },
  { type: 'sun', label: 'Sun' },
  { type: 'sensor', label: 'Climate' },
  { type: 'manual', label: 'By hand' },
]

function Block({
  title,
  children,
  aside,
}: {
  title: string
  children: ReactNode
  aside?: ReactNode
}) {
  const id = `re-${title.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <section className="re-block" aria-labelledby={id}>
      <div className="re-block__head">
        <h2 className="re-block__title" id={id}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: Array<{ value: T; label: string; disabled?: boolean }>
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="segmented__item"
          aria-pressed={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const offsetText = (m: number, ev: string) =>
  m === 0 ? `At ${ev}` : `${Math.abs(m)} min ${m < 0 ? 'before' : 'after'}`

export function RoutineEditorScreen() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const routines = useRoom((s) => s.routines)
  const scenes = useRoom((s) => s.scenes)
  const devices = useRoom((s) => s.devices)
  const sensors = useRoom((s) => s.sensors)
  const settings = useRoom((s) => s.settings)
  const system = useRoom((s) => s.system)
  const unit = settings?.units.temperature ?? 'C'
  const clock = settings?.units.clock ?? '24h'
  const [start] = useState<Routine | null>(() => {
    if (id && id !== 'new') {
      const r = routines.find((x) => x.id === id)
      return r ? structuredClone(r) : null
    }
    const offered = (location.state as { draft?: Routine } | null)?.draft
    return offered
      ? structuredClone(offered)
      : blankRoutine(newId('routine'), new Date().toISOString())
  })
  const [draft, setDraft] = useState<Routine | null>(start)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(start)
  const doneRef = useUnsavedPrompt(dirty, 'routine')
  const saved = routines.find((r) => r.id === draft?.id)

  if (!draft)
    return (
      <Screen title="Routine not found" className="routine-editor">
        <div className="empty">
          <p className="empty__title">This routine no longer exists</p>
          <button type="button" className="btn btn--outline" onClick={() => navigate('/routines')}>
            Back to routines
          </button>
        </div>
      </Screen>
    )

  const set = (change: Partial<Routine>) => {
    setError(null)
    setDraft({ ...draft, ...change })
  }
  const setTrigger = (t: Trigger) => set({ trigger: t })
  const t = draft.trigger
  const setCondition = (i: number, c: Condition | null) =>
    set({
      conditions: c
        ? draft.conditions.map((x, j) => (j === i ? c : x))
        : draft.conditions.filter((_, j) => j !== i),
    })
  const setAction = (i: number, a: RoutineAction | null) =>
    set({
      actions: a
        ? draft.actions.map((x, j) => (j === i ? a : x))
        : draft.actions.filter((_, j) => j !== i),
    })

  const save = async () => {
    const named = { ...draft, name: draft.name.trim() }
    const problem = validateRoutine(named, routines, scenes)
    if (problem) {
      setError(problem)
      return
    }
    setSaving(true)
    const err = await saveRoutine(named)
    setSaving(false)
    if (err) {
      setError(err)
      return
    }
    doneRef.current = true
    notify('ok', `Routine “${named.name}” saved.`)
    navigate('/routines')
  }

  return (
    <Screen
      title={saved ? 'Edit routine' : 'New routine'}
      className="routine-editor"
      headerExtra={
        <button
          type="button"
          className="btn btn--ghost btn--icon"
          aria-label="Back to routines"
          onClick={() => navigate('/routines')}
        >
          <ArrowLeft aria-hidden="true" />
        </button>
      }
    >
      <div className="re">
        <div className="re__col">
          <div className="field">
            <label className="field__label" htmlFor="routine-name">
              Name
            </label>
            <input
              id="routine-name"
              className="input"
              value={draft.name}
              maxLength={40}
              autoComplete="off"
              placeholder="e.g. Bedtime"
              onChange={(e) => set({ name: e.target.value })}
            />
          </div>

          <Block title="When">
            <Segmented
              label="Trigger"
              value={t.type}
              options={TRIGGER_KINDS.map((k) => ({
                value: k.type,
                label: k.label,
                disabled: k.type === 'sensor' && sensors.length === 0,
              }))}
              onChange={(type) => setTrigger(triggerOfType(type, t))}
            />
            {t.type === 'time' ? (
              <>
                <TimeStepper
                  label="Time"
                  value={t.time}
                  onChange={(time) => setTrigger({ ...t, time })}
                />
                <DayChips value={t.days} onChange={(days) => setTrigger({ ...t, days })} />
              </>
            ) : null}
            {t.type === 'sun' ? (
              <>
                <Segmented
                  label="Sun event"
                  value={t.event}
                  options={[
                    { value: 'sunrise', label: 'Sunrise' },
                    { value: 'sunset', label: 'Sunset' },
                  ]}
                  onChange={(event) => setTrigger({ ...t, event })}
                />
                <ValueStepper
                  label="Offset"
                  value={t.offsetMin}
                  min={-180}
                  max={180}
                  step={5}
                  format={(m) => offsetText(m, t.event)}
                  onChange={(offsetMin) => setTrigger({ ...t, offsetMin })}
                />
                <DayChips value={t.days} onChange={(days) => setTrigger({ ...t, days })} />
                <p className="t-xs t-muted">
                  Sunrise {settings?.sun.sunrise ?? '—'}, sunset {settings?.sun.sunset ?? '—'} (
                  {settings?.sun.source === 'simulated' ? 'simulated times' : 'from the location'};
                  change them in Settings).
                </p>
              </>
            ) : null}
            {t.type === 'sensor' ? (
              <>
                <Segmented
                  label="Measurement"
                  value={t.metric}
                  options={[
                    { value: 'temperature', label: 'Temperature' },
                    { value: 'humidity', label: 'Humidity' },
                  ]}
                  onChange={(metric) =>
                    setTrigger({ ...t, metric, value: metric === 'temperature' ? 26 : 60 })
                  }
                />
                <Segmented
                  label="Direction"
                  value={t.op}
                  options={[
                    { value: 'above', label: 'Rises above' },
                    { value: 'below', label: 'Falls below' },
                  ]}
                  onChange={(op) => setTrigger({ ...t, op })}
                />
                <ValueStepper
                  label="Threshold"
                  value={t.value}
                  min={t.metric === 'temperature' ? 10 : 20}
                  max={t.metric === 'temperature' ? 35 : 90}
                  step={t.metric === 'temperature' ? 0.5 : 5}
                  format={(v) => (t.metric === 'temperature' ? formatTemp(v, unit) : `${v} %`)}
                  onChange={(value) => setTrigger({ ...t, value })}
                />
                <p className="t-xs t-muted">
                  Uses the {sensors[0]?.simulated ? 'simulated ' : ''}room sensor. It runs once each
                  time the value crosses the threshold.
                </p>
              </>
            ) : null}
            {t.type === 'manual' ? (
              <p className="t-sm t-muted">Runs only when you start it (here, or from the list).</p>
            ) : null}
          </Block>

          <Block title="Only if" aside={<span className="t-xs t-muted">Optional</span>}>
            {draft.conditions.length === 0 ? (
              <p className="t-sm t-muted">No conditions: it runs every time it is triggered.</p>
            ) : null}
            {draft.conditions.map((c, i) => (
              <div key={i} className="re-item">
                <div className="re-item__head">
                  <span className="re-item__text">{conditionText(c, clock, unit)}</span>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    aria-label={`Remove condition: ${conditionText(c, clock, unit)}`}
                    onClick={() => setCondition(i, null)}
                  >
                    <X aria-hidden="true" />
                  </button>
                </div>
                {c.type === 'timeWindow' ? (
                  <div className="re-item__body">
                    <TimeStepper
                      label="From"
                      value={c.from}
                      onChange={(from) => setCondition(i, { ...c, from })}
                    />
                    <TimeStepper
                      label="To"
                      value={c.to}
                      onChange={(to) => setCondition(i, { ...c, to })}
                    />
                  </div>
                ) : null}
                {c.type === 'anyLightOn' ? (
                  <Segmented
                    label="Lights"
                    value={c.value ? 'on' : 'off'}
                    options={[
                      { value: 'on', label: 'Any light on' },
                      { value: 'off', label: 'All lights off' },
                    ]}
                    onChange={(v) => setCondition(i, { ...c, value: v === 'on' })}
                  />
                ) : null}
                {c.type === 'temperature' ? (
                  <div className="re-item__body">
                    <Segmented
                      label="Direction"
                      value={c.op}
                      options={[
                        { value: 'above', label: 'Above' },
                        { value: 'below', label: 'Below' },
                      ]}
                      onChange={(op) => setCondition(i, { ...c, op })}
                    />
                    <ValueStepper
                      label="Temperature"
                      value={c.value}
                      min={10}
                      max={35}
                      step={0.5}
                      format={(v) => formatTemp(v, unit)}
                      onChange={(value) => setCondition(i, { ...c, value })}
                    />
                  </div>
                ) : null}
              </div>
            ))}
            {draft.conditions.length < 8 ? (
              <div className="chips" role="group" aria-label="Add a condition">
                <AddChip
                  label="Between times"
                  onClick={() =>
                    set({
                      conditions: [
                        ...draft.conditions,
                        { type: 'timeWindow', from: '22:00', to: '06:00' },
                      ],
                    })
                  }
                />
                <AddChip
                  label="Lights on or off"
                  onClick={() =>
                    set({ conditions: [...draft.conditions, { type: 'anyLightOn', value: false }] })
                  }
                />
                <AddChip
                  label="Temperature"
                  disabled={sensors.length === 0}
                  onClick={() =>
                    set({
                      conditions: [
                        ...draft.conditions,
                        { type: 'temperature', op: 'above', value: 24 },
                      ],
                    })
                  }
                />
              </div>
            ) : null}
          </Block>
        </div>

        <div className="re__col">
          <Block title="Then">
            {draft.actions.map((a, i) => (
              <ActionEditor
                key={i}
                action={a}
                onChange={(x) => setAction(i, x)}
                onRemove={draft.actions.length > 1 ? () => setAction(i, null) : undefined}
                label={routineActionText(a, scenes, devices)}
              />
            ))}
            {draft.actions.length < 20 ? (
              <div className="chips" role="group" aria-label="Add an action">
                <AddChip
                  label="Run a scene"
                  disabled={scenes.length === 0}
                  onClick={() =>
                    set({ actions: [...draft.actions, { type: 'scene', sceneId: scenes[0]!.id }] })
                  }
                />
                <AddChip
                  label="All lights off"
                  onClick={() => set({ actions: [...draft.actions, { type: 'allOff' }] })}
                />
                <AddChip
                  label="All lights on"
                  onClick={() => set({ actions: [...draft.actions, { type: 'allOn' }] })}
                />
                <AddChip
                  label="Set one light"
                  onClick={() =>
                    set({
                      actions: [
                        ...draft.actions,
                        { type: 'device', deviceId: devices[0]!.id, patch: { power: false } },
                      ],
                    })
                  }
                />
              </div>
            ) : null}
          </Block>

          <Block title="Options">
            <ValueStepper
              label="Catch up if missed by up to"
              value={draft.options.catchUpMin}
              min={0}
              max={60}
              step={5}
              format={(m) => (m === 0 ? 'Never catch up' : `Catch up within ${m} min`)}
              onChange={(catchUpMin) => set({ options: { ...draft.options, catchUpMin } })}
            />
            <SwitchRow
              label="Skip the next run"
              on={draft.options.skipNext}
              onToggle={() =>
                set({ options: { ...draft.options, skipNext: !draft.options.skipNext } })
              }
            />
            <SwitchRow
              label="Enabled"
              on={draft.enabled}
              onToggle={() => set({ enabled: !draft.enabled })}
            />
            {isTimed(draft) ? (
              <p className="re-locked t-sm">
                <Lock aria-hidden="true" />
                Never runs while the clock is not set (always on).
                {system && !system.clock.trusted ? <Tag tone="warn">Clock not set now</Tag> : null}
              </p>
            ) : null}
          </Block>
        </div>
      </div>

      {error ? (
        <p className="field__error re__error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="re__bar">
        {saved ? (
          <button
            type="button"
            className="btn btn--danger"
            onClick={() =>
              void deleteRoutine(saved).then((ok) => {
                if (ok) {
                  doneRef.current = true
                  navigate('/routines')
                }
              })
            }
          >
            <Trash2 aria-hidden="true" />
            <span className="btn__label">Delete</span>
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn--outline"
          disabled={!saved || dirty}
          title={!saved || dirty ? 'Save the routine first' : undefined}
          onClick={() => saved && void testRunRoutine(saved)}
        >
          <Play aria-hidden="true" />
          <span className="btn__label">Test run</span>
        </button>
        <span className="screen__toolbar-spacer" />
        <button type="button" className="btn btn--ghost" onClick={() => navigate('/routines')}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn--primary"
          disabled={saving}
          onClick={() => void save()}
        >
          Save routine
        </button>
      </div>
    </Screen>
  )
}

function AddChip({
  label,
  onClick,
  disabled,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button type="button" className="chip chip--quiet" onClick={onClick} disabled={disabled}>
      <Plus aria-hidden="true" />
      {label}
    </button>
  )
}

function SwitchRow({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <div className="switch-row">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        className={`switch${on ? ' is-on' : ''}`}
        onClick={onToggle}
      >
        <span className="switch__knob" />
      </button>
    </div>
  )
}

function ActionEditor({
  action,
  label,
  onChange,
  onRemove,
}: {
  action: RoutineAction
  label: string
  onChange: (a: RoutineAction) => void
  onRemove?: () => void
}) {
  const scenes = useRoom((s) => s.scenes)
  const devices = useRoom((s) => s.devices)
  return (
    <div className="re-item">
      <div className="re-item__head">
        <span className="re-item__text">{label}</span>
        {onRemove ? (
          <button
            type="button"
            className="btn btn--ghost btn--icon"
            aria-label={`Remove action: ${label}`}
            onClick={onRemove}
          >
            <X aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {action.type === 'scene' ? (
        <div className="chips" role="group" aria-label="Scene">
          {scenes.map((s) => (
            <button
              key={s.id}
              type="button"
              className="chip"
              aria-pressed={action.sceneId === s.id}
              onClick={() => onChange({ ...action, sceneId: s.id })}
            >
              {s.name}
            </button>
          ))}
        </div>
      ) : null}
      {action.type === 'device' ? (
        <DeviceAction action={action} devices={devices} onChange={onChange} />
      ) : null}
    </div>
  )
}

function DeviceAction({
  action,
  devices,
  onChange,
}: {
  action: Extract<RoutineAction, { type: 'device' }>
  devices: Device[]
  onChange: (a: RoutineAction) => void
}) {
  const device = devices.find((d) => d.id === action.deviceId)
  const on = action.patch.power !== false
  return (
    <div className="re-item__body">
      <div className="chips" role="group" aria-label="Light">
        {devices.map((d) => (
          <button
            key={d.id}
            type="button"
            className="chip"
            aria-pressed={d.id === action.deviceId}
            onClick={() => onChange({ ...action, deviceId: d.id, patch: { power: on } })}
          >
            {d.name}
          </button>
        ))}
      </div>
      {device ? (
        <>
          <Segmented
            label={`${device.name} in this routine`}
            value={on ? 'on' : 'off'}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'on', label: 'On' },
            ]}
            onChange={(v) =>
              onChange({
                ...action,
                patch: v === 'on' ? mergePatch(device, {}, { power: true }) : { power: false },
              })
            }
          />
          {on ? (
            <DeviceControls
              device={device}
              state={stateForAction(device, action.patch, EPOCH)}
              send={(change) =>
                onChange({ ...action, patch: mergePatch(device, action.patch, change) })
              }
            />
          ) : null}
        </>
      ) : null}
    </div>
  )
}
