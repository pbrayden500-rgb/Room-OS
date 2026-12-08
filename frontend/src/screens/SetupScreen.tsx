/**
 * First-run setup (SU-01, SU-02, SU-04, SU-05, SU-06) for the kiosk and phones. Runs once,
 * before anything else. Network guidance (SU-03) and real device discovery arrive with the
 * hardware (Phases 6 and 7) and are named, not offered.
 */
import { Check } from 'lucide-react'
import { useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { SimBadge, Tag } from '../components/Badges'
import { TransportBadge } from '../components/controls/ConfidenceChip'
import { Toaster } from '../components/Toaster'
import { Choice, Row, Toggle } from '../components/Form'
import { getApi } from '../state/api'
import { notify } from '../state/notices'
import { requestPin, useOwner } from '../state/owner'
import { useRoom } from '../state/room'
import { isSimApi } from '../sim/SimApi'

const STEPS = ['Welcome', 'Room and PIN', 'Preferences', 'Lights', 'Room view', 'Done'] as const

const SLEEP = [
  { value: '60', label: '1 min' },
  { value: '120', label: '2 min' },
  { value: '300', label: '5 min' },
  { value: '0', label: 'Never' },
]

interface Draft {
  homeName: string
  pin: string | null
  temperatureUnit: 'C' | 'F'
  clock: '12h' | '24h'
  sleepAfterWallSec: number
  ambientClock: boolean
}

function Step({
  title,
  children,
  actions,
}: {
  title: string
  children: ReactNode
  actions: ReactNode
}) {
  return (
    <section className="setup__step" aria-labelledby="setup-title">
      <h1 className="setup__title" id="setup-title" tabIndex={-1}>
        {title}
      </h1>
      <div className="setup__body">{children}</div>
      <div className="setup__actions">{actions}</div>
    </section>
  )
}

export function SetupScreen() {
  const settings = useRoom((s) => s.settings)
  const done = useRoom((s) => s.system?.setupComplete ?? false)
  const devices = useRoom((s) => s.devices)
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<Draft>(() => ({
    homeName: settings?.homeName ?? 'Bedroom',
    pin: null,
    temperatureUnit: settings?.units.temperature ?? 'F',
    clock: settings?.units.clock ?? '12h',
    sleepAfterWallSec: settings?.display.sleepAfterWallSec ?? 120,
    ambientClock: settings?.display.ambientClock ?? true,
  }))
  if (done && !busy) return <Navigate to="/" replace />

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  const go = (n: number) => {
    setStep(n)
    requestAnimationFrame(() => document.getElementById('setup-title')?.focus())
  }
  const back = (
    <button type="button" className="btn btn--ghost" onClick={() => go(step - 1)}>
      Back
    </button>
  )
  const next = (enabled = true, label = 'Next') => (
    <button
      type="button"
      className="btn btn--primary"
      disabled={!enabled}
      onClick={() => go(step + 1)}
    >
      {label}
    </button>
  )

  const choosePin = async () => {
    const pin = await requestPin({
      title: 'Choose an owner PIN',
      body: 'It protects settings and system actions.',
      mode: 'new',
      confirmLabel: 'Use this PIN',
    })
    if (pin) set({ pin })
  }

  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      // No PIN exists before setup, so the restore needs none.
      await getApi().importConfig(await file.text(), '')
      notify('ok', 'Configuration restored. Choose a PIN to finish setup.')
      go(1)
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not restore that file.')
    }
  }

  const finish = async () => {
    if (!draft.pin) return
    setBusy(true)
    try {
      await getApi().completeSetup({
        homeName: draft.homeName.trim(),
        ownerName: '',
        pin: draft.pin,
        temperatureUnit: draft.temperatureUnit,
        clock: draft.clock,
        sleepAfterWallSec: draft.sleepAfterWallSec,
        ambientClock: draft.ambientClock,
      })
      useOwner.getState().lock()
      navigate('/', { replace: true })
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Setup could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  let content: ReactNode
  switch (STEPS[step]) {
    case 'Welcome':
      content = (
        <Step
          title="Welcome to ROOM OS"
          actions={
            <>
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => fileRef.current?.click()}
              >
                Restore from a file
              </button>
              <button type="button" className="btn btn--primary" onClick={() => go(1)}>
                Start in simulation
              </button>
            </>
          }
        >
          <p>
            This prototype runs a simulated room: seven lights that behave like the real ones
            (including the ones that cannot report their state), with no hardware connected.
          </p>
          <p className="t-sm t-muted">
            Connecting real lights, Wi-Fi guidance and remote access arrive with the hardware in
            later phases. Setup takes about a minute.
          </p>
          {isSimApi(getApi()) ? (
            <button
              type="button"
              className="btn btn--ghost setup__demo"
              onClick={() => {
                const api = getApi()
                if (isSimApi(api)) api.sim.completeDemoSetup()
              }}
            >
              Skip with the demo setup (PIN 1234)
            </button>
          ) : null}
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="Configuration file to restore"
            onChange={(e) => void restore(e)}
          />
        </Step>
      )
      break
    case 'Room and PIN':
      content = (
        <Step
          title="Name the room and choose a PIN"
          actions={
            <>
              {back}
              {next(draft.homeName.trim().length > 0 && draft.pin !== null)}
            </>
          }
        >
          <label className="field">
            <span className="field__label">Room name</span>
            <input
              className="input"
              value={draft.homeName}
              maxLength={40}
              enterKeyHint="done"
              onChange={(e) => set({ homeName: e.target.value })}
            />
          </label>
          <Row
            label="Owner PIN"
            hint={draft.pin ? 'Chosen. It is never shown again.' : '4 to 8 digits'}
          >
            <button type="button" className="btn btn--outline" onClick={() => void choosePin()}>
              {draft.pin ? (
                <>
                  <Check aria-hidden="true" />
                  Change PIN
                </>
              ) : (
                'Choose PIN'
              )}
            </button>
          </Row>
        </Step>
      )
      break
    case 'Preferences':
      content = (
        <Step
          title="Units and sleep"
          actions={
            <>
              {back}
              {next()}
            </>
          }
        >
          <Row label="Temperature">
            <Choice
              label="Temperature unit"
              value={draft.temperatureUnit}
              options={[
                { value: 'C', label: '°C' },
                { value: 'F', label: '°F' },
              ]}
              onChange={(temperatureUnit) => set({ temperatureUnit })}
            />
          </Row>
          <Row label="Clock">
            <Choice
              label="Clock format"
              value={draft.clock}
              options={[
                { value: '24h', label: '24-hour' },
                { value: '12h', label: '12-hour' },
              ]}
              onChange={(clock) => set({ clock })}
            />
          </Row>
          <Row label="Screen sleeps after" hint="On wall power; the first touch only wakes it">
            <Choice
              label="Screen sleeps after"
              value={String(draft.sleepAfterWallSec)}
              options={SLEEP}
              onChange={(v) => set({ sleepAfterWallSec: Number(v) })}
            />
          </Row>
          <Row label="Ambient clock" hint="A dim clock before the screen goes dark">
            <Toggle
              label="Ambient clock"
              on={draft.ambientClock}
              onChange={(ambientClock) => set({ ambientClock })}
            />
          </Row>
        </Step>
      )
      break
    case 'Lights':
      content = (
        <Step
          title="Your lights"
          actions={
            <>
              {back}
              {next()}
            </>
          }
        >
          <p className="t-sm t-muted">
            Seven simulated lights were created to match the room. Real lights are added once the
            hardware is tested (Phase 7).
          </p>
          <ul className="setup__lights">
            {devices.map((d) => (
              <li key={d.id}>
                <span className="setup__light-name">{d.name}</span>
                <TransportBadge transport={d.transport} />
                <Tag tone="sim">Simulated</Tag>
              </li>
            ))}
          </ul>
        </Step>
      )
      break
    case 'Room view':
      content = (
        <Step
          title="The room view"
          actions={
            <>
              {back}
              {next()}
            </>
          }
        >
          <p>
            Home shows a picture of the room with a touch point on each light. Until your own room
            model is ready it uses placeholder art, and the list view always works.
          </p>
          <p className="t-sm t-muted">
            Light positions are adjusted in the room editor once the room model is ready.{' '}
            <Tag tone="warn">Placeholder art</Tag>
          </p>
        </Step>
      )
      break
    case 'Done':
      content = (
        <Step
          title="Ready"
          actions={
            <>
              {back}
              <button
                type="button"
                className="btn btn--primary"
                disabled={busy || !draft.pin}
                onClick={() => void finish()}
              >
                {busy ? 'Saving…' : 'Finish setup'}
              </button>
            </>
          }
        >
          <dl className="settings__about">
            <dt>Room</dt>
            <dd>{draft.homeName.trim()}</dd>
            <dt>Lights</dt>
            <dd>{devices.length} simulated · 0 real</dd>
            <dt>Units</dt>
            <dd>
              {draft.temperatureUnit === 'C' ? '°C' : '°F'} ·{' '}
              {draft.clock === '24h' ? '24-hour' : '12-hour'} clock
            </dd>
            <dt>Screen</dt>
            <dd>
              {draft.sleepAfterWallSec === 0
                ? 'Never sleeps'
                : `Sleeps after ${SLEEP.find((s) => s.value === String(draft.sleepAfterWallSec))?.label}`}
              {draft.ambientClock ? ', ambient clock first' : ''}
            </dd>
          </dl>
          <p className="t-sm t-muted">Everything here can be changed later in Settings.</p>
        </Step>
      )
      break
  }

  return (
    <div className="setup">
      <header className="setup__head">
        <span className="setup__brand">ROOM OS</span>
        <span
          className="setup__progress"
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
          aria-valuetext={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}
        >
          {STEPS.map((s, i) => (
            <span key={s} className={`setup__pip${i <= step ? ' is-done' : ''}`} />
          ))}
        </span>
        <SimBadge />
      </header>
      <main className="setup__main">{content}</main>
      <Toaster />
    </div>
  )
}
