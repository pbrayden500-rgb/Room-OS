/**
 * Scene editor (SC-02). Choose which lights a scene includes and what each one does,
 * using only the controls the light supports. The room image previews the scene
 * without sending anything; "Try on lights" sends it without saving, with Undo.
 */
import { ArrowLeft, Copy, Play, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useBlocker, useNavigate, useParams, useSearchParams } from 'react-router'
import { Screen } from '../app/Screen'
import type { Device, DeviceState, Scene, StatePatch } from '../contracts/schemas'
import { DeviceControls } from '../devices/DeviceSheet'
import { rgbCss } from '../lib/color'
import { newId } from '../lib/env'
import { DeviceIcon, NamedIcon, SCENE_ICON_NAMES } from '../lib/icons'
import { RoomView } from '../room/RoomView'
import {
  actionColor,
  actionText,
  captureActions,
  defaultPatch,
  mergePatch,
  stateForAction,
  validateScene,
} from '../scenes/sceneModel'
import { deleteScene, saveScene, tryActions, useCommandSource } from '../state/actions'
import { notify } from '../state/notices'
import { useRoom } from '../state/room'
import { confirmAction } from '../state/ui'

const EPOCH = new Date(0).toISOString()

const ICON_LABELS: Record<string, string> = {
  'gamepad-2': 'gamepad',
  'book-open': 'book',
}

function initialDraft(
  id: string | undefined,
  params: URLSearchParams,
  scenes: Scene[],
  devices: Device[],
  states: Record<string, DeviceState>,
): { draft: Scene | null; note: string | null } {
  const blank: Scene = {
    id: newId('scene'),
    name: '',
    icon: 'sparkles',
    builtIn: false,
    favorite: false,
    actions: [],
    updatedAt: EPOCH,
    lastUsedAt: null,
  }
  if (id && id !== 'new') {
    const s = scenes.find((x) => x.id === id)
    return { draft: s ? structuredClone(s) : null, note: null }
  }
  const from = params.get('from')
  if (from) {
    const s = scenes.find((x) => x.id === from)
    if (s)
      return {
        draft: {
          ...blank,
          name: `${s.name} copy`.slice(0, 40),
          icon: s.icon,
          actions: structuredClone(s.actions),
        },
        note: null,
      }
  }
  if (params.get('capture')) {
    const { actions, skipped } = captureActions(devices, states)
    return {
      draft: { ...blank, actions },
      note: skipped.length
        ? `Not captured (state unknown or offline): ${skipped.map((d) => d.name).join(', ')}. Add them below if you want them in the scene.`
        : null,
    }
  }
  return { draft: blank, note: null }
}

export function SceneEditorScreen() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const scenes = useRoom((s) => s.scenes)
  const devices = useRoom((s) => s.devices)
  const states = useRoom((s) => s.states)
  const source = useCommandSource()
  const [{ draft: start, note }] = useState(() => initialDraft(id, params, scenes, devices, states))
  const [draft, setDraft] = useState<Scene | null>(start)
  const [selected, setSelected] = useState<string | null>(
    () => start?.actions[0]?.deviceId ?? devices[0]?.id ?? null,
  )
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const done = useRef(false)
  const isNew = !id || id === 'new' || !scenes.some((s) => s.id === id)
  const dirty = JSON.stringify(draft) !== JSON.stringify(start)

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !done.current && currentLocation.pathname !== nextLocation.pathname,
  )
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void confirmAction({
      title: 'Discard changes to this scene?',
      body: 'Your changes have not been saved.',
      confirmLabel: 'Discard',
      danger: true,
    }).then((ok) => (ok ? blocker.proceed() : blocker.reset()))
  }, [blocker])

  // Lights in the scene show the scene; the others stay as they are.
  const previewStates = useMemo(() => {
    if (!draft) return states
    const out: Record<string, DeviceState> = { ...states }
    for (const a of draft.actions) {
      const d = devices.find((x) => x.id === a.deviceId)
      if (d) out[d.id] = { ...stateForAction(d, a.patch, EPOCH), confidence: 'confirmed' }
    }
    return out
  }, [draft, devices, states])

  if (!draft)
    return (
      <Screen title="Scene not found" className="scene-editor">
        <div className="empty">
          <p className="empty__title">This scene no longer exists</p>
          <button type="button" className="btn btn--outline" onClick={() => navigate('/scenes')}>
            Back to scenes
          </button>
        </div>
      </Screen>
    )

  const patchFor = (deviceId: string) =>
    draft.actions.find((a) => a.deviceId === deviceId)?.patch ?? null
  const setPatch = (deviceId: string, patch: StatePatch | null) => {
    setError(null)
    setDraft((d) => {
      if (!d) return d
      const others = d.actions.filter((a) => a.deviceId !== deviceId)
      if (!patch) return { ...d, actions: others }
      // Keep the room's device order.
      const actions = [...others, { deviceId, patch }].sort(
        (a, b) =>
          devices.findIndex((x) => x.id === a.deviceId) -
          devices.findIndex((x) => x.id === b.deviceId),
      )
      return { ...d, actions }
    })
  }
  const toggleInclude = (d: Device) => {
    if (patchFor(d.id)) setPatch(d.id, null)
    else {
      setPatch(d.id, defaultPatch(d, states[d.id]))
      setSelected(d.id)
    }
  }

  const save = async () => {
    const named = { ...draft, name: draft.name.trim() }
    const problem = validateScene(named, scenes)
    if (problem) {
      setError(problem)
      return
    }
    setSaving(true)
    const err = await saveScene(named)
    setSaving(false)
    if (err) {
      setError(err)
      return
    }
    done.current = true
    notify('ok', `Scene “${named.name}” saved.`)
    navigate('/scenes')
  }

  const remove = async () => {
    const existing = scenes.find((s) => s.id === draft.id)
    if (!existing) return
    if (await deleteScene(existing)) {
      done.current = true
      navigate('/scenes')
    }
  }

  return (
    <Screen
      title={isNew ? 'New scene' : 'Edit scene'}
      className="scene-editor"
      headerExtra={
        <button
          type="button"
          className="btn btn--ghost btn--icon"
          aria-label="Back to scenes"
          onClick={() => navigate('/scenes')}
        >
          <ArrowLeft aria-hidden="true" />
        </button>
      }
    >
      <div className="se">
        <div className="se__side scroll">
          <div className="field">
            <label className="field__label" htmlFor="scene-name">
              Name
            </label>
            <input
              id="scene-name"
              className="input"
              value={draft.name}
              maxLength={40}
              autoComplete="off"
              placeholder="e.g. Reading"
              onChange={(e) => {
                setError(null)
                setDraft({ ...draft, name: e.target.value })
              }}
            />
          </div>
          <div className="chips se__icons" role="group" aria-label="Icon">
            {SCENE_ICON_NAMES.map((n) => (
              <button
                key={n}
                type="button"
                className="chip chip--icon"
                aria-pressed={draft.icon === n}
                aria-label={ICON_LABELS[n] ?? n}
                onClick={() => setDraft({ ...draft, icon: n })}
              >
                <NamedIcon name={n} aria-hidden="true" />
              </button>
            ))}
          </div>
          {note ? <p className="se__note t-sm">{note}</p> : null}
          <ul className="se__list" aria-label="Lights">
            {devices.map((d) => {
              const patch = patchFor(d.id)
              const isSel = selected === d.id
              return (
                <li key={d.id} className={`se-row${isSel ? ' is-selected' : ''}`}>
                  <div className="se-row__head">
                    <button
                      type="button"
                      className="se-row__main"
                      aria-expanded={patch ? isSel : undefined}
                      disabled={!patch}
                      onClick={() => setSelected(isSel ? null : d.id)}
                    >
                      <span
                        className="se-row__swatch"
                        aria-hidden="true"
                        style={{
                          background:
                            patch?.power === true ? rgbCss(actionColor(d, patch)) : undefined,
                        }}
                      >
                        <DeviceIcon device={d} aria-hidden="true" />
                      </span>
                      <span className="se-row__text">
                        <span className="se-row__name">{d.name}</span>
                        <span className="se-row__sub">
                          {patch ? actionText(d, patch) : 'Not included'}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(patch)}
                      aria-label={`Include ${d.name}`}
                      className={`switch${patch ? ' is-on' : ''}`}
                      onClick={() => toggleInclude(d)}
                    >
                      <span className="switch__knob" />
                    </button>
                  </div>
                  {patch && isSel ? (
                    <SceneDeviceDetail
                      device={d}
                      patch={patch}
                      onChange={(p) => setPatch(d.id, p)}
                    />
                  ) : null}
                </li>
              )
            })}
          </ul>
          {!isNew ? (
            <div className="se__more">
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => navigate(`/scenes/new?from=${draft.id}`)}
              >
                <Copy aria-hidden="true" />
                Duplicate
              </button>
              <button type="button" className="btn btn--danger" onClick={() => void remove()}>
                <Trash2 aria-hidden="true" />
                Delete
              </button>
            </div>
          ) : null}
        </div>
        <div className="se__main">
          <RoomView
            className="se__preview"
            label="Scene preview"
            selectedId={selected}
            onOpen={(deviceId) => {
              setSelected(deviceId)
              document
                .querySelector(
                  `.se-row:nth-child(${devices.findIndex((x) => x.id === deviceId) + 1})`,
                )
                ?.scrollIntoView({ block: 'nearest' })
            }}
            previewStates={previewStates}
          />
          <p className="se__assumed t-xs t-muted">
            The image shows the scene; nothing is sent until you run it. IR and RF lights cannot
            report back, so after the scene their state shows as assumed.
          </p>
          {error ? (
            <p className="field__error se__error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="se__bar">
            <button
              type="button"
              className="btn btn--outline"
              disabled={draft.actions.length === 0}
              onClick={() => void tryActions(draft.name, draft.actions, source)}
            >
              <Play aria-hidden="true" />
              Try on lights
            </button>
            <span className="screen__toolbar-spacer" />
            <button type="button" className="btn btn--ghost" onClick={() => navigate('/scenes')}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={saving}
              onClick={() => void save()}
            >
              Save scene
            </button>
          </div>
        </div>
      </div>
    </Screen>
  )
}

function SceneDeviceDetail({
  device,
  patch,
  onChange,
}: {
  device: Device
  patch: StatePatch
  onChange: (patch: StatePatch) => void
}) {
  const on = patch.power !== false
  const toggle = device.capabilities.power.mode === 'toggle'
  return (
    <div className="se-detail">
      <div className="segmented" role="group" aria-label={`${device.name} in this scene`}>
        <button
          type="button"
          className="segmented__item"
          aria-pressed={!on}
          onClick={() => onChange({ power: false })}
        >
          Off
        </button>
        <button
          type="button"
          className="segmented__item"
          aria-pressed={on}
          onClick={() => onChange(on ? patch : mergePatch(device, {}, { power: true }))}
        >
          On
        </button>
      </div>
      {on ? (
        <DeviceControls
          device={device}
          state={stateForAction(device, patch, EPOCH)}
          send={(change) => onChange(mergePatch(device, patch, change))}
        />
      ) : null}
      {toggle ? (
        <p className="t-xs t-muted">
          This remote has one power button. If ROOM OS does not know whether the light is on, the
          scene skips it rather than risk switching it the wrong way.
        </p>
      ) : null}
    </div>
  )
}
