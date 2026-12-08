/**
 * Settings (ST-01, ST-03, ST-05, ST-06, ST-08, ST-09 in their Phase 4 form). Protected by
 * the owner PIN except on the panel when "Ask for the PIN on the panel" is off. Every
 * system action here is simulated and says so; nothing reaches real hardware.
 */
import { Lock, Moon } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import { useLayout } from '../app/LayoutContext'
import { Screen } from '../app/Screen'
import { Tag } from '../components/Badges'
import { FillSlider, type FillSliderProps } from '../components/controls/FillSlider'
import { TimeStepper } from '../components/controls/ValueStepper'
import { Choice, Field, Row, Section, Toggle } from '../components/Form'
import { ApiError } from '../contracts/api'
import type { Settings, UpdateInfo } from '../contracts/schemas'
import { APP_VERSION, kioskFlag } from '../lib/env'
import { formatClock } from '../lib/format'
import { useNow } from '../lib/useNow'
import { useDisplay } from '../power/useDisplay'
import { saveSettings } from '../state/actions'
import { getApi } from '../state/api'
import { notify } from '../state/notices'
import { ownerPin, requestPin, useOwner } from '../state/owner'
import { usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { confirmAction } from '../state/ui'
import { BUILD_TARGET } from '../lib/env'

const WALL_SLEEP = [
  { value: '30', label: '30 s' },
  { value: '60', label: '1 min' },
  { value: '120', label: '2 min' },
  { value: '300', label: '5 min' },
  { value: '600', label: '10 min' },
  { value: '0', label: 'Never' },
]
const BATTERY_SLEEP = [
  { value: '15', label: '15 s' },
  { value: '30', label: '30 s' },
  { value: '60', label: '1 min' },
  { value: '120', label: '2 min' },
]
const AMBIENT_MIN = [
  { value: '1', label: '1 min' },
  { value: '5', label: '5 min' },
  { value: '10', label: '10 min' },
]

const pct = (v: number) => `${v} %`

function LabeledSlider(p: FillSliderProps & { hint?: string }) {
  return (
    <Field label={p.label} hint={p.hint}>
      <FillSlider {...p} />
    </Field>
  )
}

/** Runs a protected API call with the owner PIN; reports errors in plain words. */
async function withOwner(
  why: string,
  fn: (pin: string) => Promise<void>,
  done?: string,
): Promise<boolean> {
  const pin = await ownerPin(why)
  if (!pin) return false
  try {
    await fn(pin)
    if (done) notify('ok', done)
    return true
  } catch (e) {
    if (e instanceof ApiError && e.code === 'forbidden') useOwner.getState().lock()
    notify('error', e instanceof Error ? e.message : 'Something went wrong.')
    return false
  }
}

function useSave() {
  const settings = useRoom((s) => s.settings)
  return (change: (s: Settings) => Settings) => {
    if (!settings) return
    useOwner.getState().touch()
    void saveSettings(change(structuredClone(settings)))
  }
}

function DisplaySection({ settings }: { settings: Settings }) {
  const save = useSave()
  const d = settings.display
  const set = (patch: Partial<Settings['display']>) =>
    save((s) => ({ ...s, display: { ...s.display, ...patch } }))
  const sleepEverywhere = usePrefs((s) => s.sleepEverywhere)
  const kiosk = kioskFlag()
  const battery = useRoom((s) => s.system?.power.provider === 'simulated_battery')
  return (
    <Section title="Display and sleep">
      <LabeledSlider
        label="Brightness"
        value={d.brightness}
        min={5}
        max={100}
        format={pct}
        onCommit={(brightness) => set({ brightness })}
      />
      <Row label="Sleep after" hint="On wall power, from the last touch">
        <Choice
          label="Sleep after on wall power"
          wrap
          value={String(d.sleepAfterWallSec)}
          options={WALL_SLEEP}
          onChange={(v) => set({ sleepAfterWallSec: Number(v) })}
        />
      </Row>
      <Row
        label="Sleep after on battery"
        hint={battery ? 'Simulated battery' : 'Used only with a battery (future hardware)'}
      >
        <Choice
          label="Sleep after on battery"
          wrap
          value={String(d.sleepAfterBatterySec)}
          options={BATTERY_SLEEP}
          onChange={(v) => set({ sleepAfterBatterySec: Number(v) })}
        />
      </Row>
      <Row label="Dim first" hint="At three quarters of the sleep time">
        <Toggle
          label="Dim before sleep"
          on={d.dimBeforeSleep}
          onChange={(dimBeforeSleep) => set({ dimBeforeSleep })}
        />
      </Row>
      {d.dimBeforeSleep ? (
        <LabeledSlider
          label="Dimmed brightness"
          value={d.dimLevel}
          min={5}
          max={60}
          format={pct}
          onCommit={(dimLevel) => set({ dimLevel })}
        />
      ) : null}
      <Row label="Ambient clock" hint="A dim clock before the screen goes dark (not on battery)">
        <Toggle
          label="Ambient clock"
          on={d.ambientClock}
          onChange={(ambientClock) => set({ ambientClock })}
        />
      </Row>
      {d.ambientClock ? (
        <Row label="Clock shows for">
          <Choice
            label="Ambient clock duration"
            value={String(d.ambientMinutes)}
            options={AMBIENT_MIN}
            onChange={(v) => set({ ambientMinutes: Number(v) })}
          />
        </Row>
      ) : null}
      <Row label="Night dimming" hint="Lower brightness overnight">
        <Toggle
          label="Night dimming"
          on={d.nightDim.enabled}
          onChange={(enabled) => set({ nightDim: { ...d.nightDim, enabled } })}
        />
      </Row>
      {d.nightDim.enabled ? (
        <>
          <div className="settings__times">
            <Field label="From">
              <TimeStepper
                label="Night from"
                value={d.nightDim.from}
                minuteStep={15}
                onChange={(from) => set({ nightDim: { ...d.nightDim, from } })}
              />
            </Field>
            <Field label="Until">
              <TimeStepper
                label="Night until"
                value={d.nightDim.to}
                minuteStep={15}
                onChange={(to) => set({ nightDim: { ...d.nightDim, to } })}
              />
            </Field>
          </div>
          <LabeledSlider
            label="Night brightness"
            value={d.nightDim.level}
            min={5}
            max={100}
            format={pct}
            onCommit={(level) => set({ nightDim: { ...d.nightDim, level } })}
          />
        </>
      ) : null}
      {kiosk ? null : (
        <Row
          label="Simulate panel sleep on this screen"
          hint="Review aid: dims and sleeps this browser like the panel (this screen only)"
        >
          <Toggle
            label="Simulate panel sleep on this screen"
            on={sleepEverywhere}
            onChange={(v) => usePrefs.getState().set({ sleepEverywhere: v })}
          />
        </Row>
      )}
      <div className="settings__actions">
        <button
          type="button"
          className="btn btn--outline"
          onClick={() => useDisplay.getState().sleepNow()}
        >
          <Moon aria-hidden="true" />
          Sleep now
        </button>
      </div>
      <p className="t-xs t-muted">
        The first touch on a dimmed or sleeping screen only wakes it; it never presses anything.
        This is always on. The browser cannot set the panel backlight, so the prototype darkens the
        page instead; the real backlight path is tested on the Pi. <Tag tone="warn">Needs test</Tag>
      </p>
    </Section>
  )
}

function SetTime() {
  const now = useNow(60_000)
  const [open, setOpen] = useState(false)
  const [time, setTime] = useState('')
  const clockFmt = useRoom((s) => s.settings?.units.clock ?? '24h')
  if (!open)
    return (
      <button
        type="button"
        className="btn btn--outline"
        onClick={() => {
          setTime(formatClock(now, '24h'))
          setOpen(true)
        }}
      >
        Set time
      </button>
    )
  return (
    <div className="settings__set-time">
      <Field label="Time now">
        <TimeStepper label="Time" value={time} minuteStep={1} onChange={setTime} />
      </Field>
      <div className="settings__actions">
        <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={async () => {
            const [h, m] = time.split(':').map(Number) as [number, number]
            const t = new Date()
            t.setHours(h, m, 0, 0)
            const ok = await withOwner(
              'Setting the clock needs the owner PIN.',
              async (pin) => {
                await getApi().setClock(t.toISOString(), pin)
              },
              `Clock set to ${formatClock(t, clockFmt)}. Time-based routines resume.`,
            )
            if (ok) setOpen(false)
          }}
        >
          Set clock
        </button>
      </div>
    </div>
  )
}

function RoomSection({ settings }: { settings: Settings }) {
  const save = useSave()
  const system = useRoom((s) => s.system)
  const [name, setName] = useState(settings.homeName)
  const trimmed = name.trim()
  const commit = () => {
    if (trimmed && trimmed !== settings.homeName) save((s) => ({ ...s, homeName: trimmed }))
    else setName(settings.homeName)
  }
  const clock = system?.clock
  return (
    <Section title="Room and time">
      <label className="field">
        <span className="field__label">Room name</span>
        <input
          className="input"
          value={name}
          maxLength={40}
          enterKeyHint="done"
          onChange={(e) => setName(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
      </label>
      <Row
        label="Clock"
        hint={
          clock?.trusted
            ? `Set (${clock.source === 'manual' ? 'by hand' : clock.source === 'rtc' ? 'battery clock' : 'network time'}, simulated)`
            : 'Not set: time-based routines are paused'
        }
      >
        {clock?.trusted ? <Tag tone="ok">Set</Tag> : <Tag tone="warn">Not set</Tag>}
      </Row>
      <SetTime />
      <p className="t-xs t-muted">
        Sunrise {settings.sun.sunrise} and sunset {settings.sun.sunset} are simulated times. Times
        from the room's location come later (Phase 5). Temperature unit and clock format are in{' '}
        <Link to="/customize">Customize</Link>.
      </p>
    </Section>
  )
}

function AccessSection({ settings }: { settings: Settings }) {
  const save = useSave()
  const unlocked = useOwner((s) => s.pin !== null)
  return (
    <Section title="Owner PIN">
      <Row label="Ask for the PIN on the panel" hint="Phones and computers always ask">
        <Toggle
          label="Ask for the PIN on the panel"
          on={settings.pinOnPanel}
          onChange={(pinOnPanel) => save((s) => ({ ...s, pinOnPanel }))}
        />
      </Row>
      <div className="settings__actions">
        <button
          type="button"
          className="btn btn--outline"
          onClick={async () => {
            const current = await ownerPin('Enter the current PIN first.')
            if (!current) return
            const next = await requestPin({
              title: 'New owner PIN',
              body: 'Used for settings and system actions.',
              mode: 'new',
              confirmLabel: 'Change PIN',
            })
            if (!next) return
            try {
              await getApi().changePin(current, next)
              useOwner.getState().unlock(next)
              notify('ok', 'Owner PIN changed.')
            } catch (e) {
              notify('error', e instanceof Error ? e.message : 'Could not change the PIN.')
            }
          }}
        >
          Change PIN
        </button>
        {unlocked ? (
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => useOwner.getState().lock()}
          >
            <Lock aria-hidden="true" />
            Lock settings
          </button>
        ) : null}
      </div>
      <p className="t-xs t-muted">
        After a correct PIN, settings stay unlocked on this screen for 5 minutes from the last
        change. Five wrong tries lock PIN entry for a minute.
      </p>
    </Section>
  )
}

function AssistantSection({ settings }: { settings: Settings }) {
  const save = useSave()
  return (
    <Section title="Assistant">
      <Row label="Assistant" hint="Rule-based and simulated; runs only ROOM OS actions">
        <Toggle
          label="Assistant"
          on={settings.assistant.enabled}
          onChange={(enabled) => save((s) => ({ ...s, assistant: { enabled } }))}
        />
      </Row>
    </Section>
  )
}

function UpdatesSection() {
  const [info, setInfo] = useState<UpdateInfo | null>(null)
  const [busy, setBusy] = useState<'check' | 'install' | null>(null)
  return (
    <Section title="Updates" aside={<Tag tone="sim">Simulated</Tag>}>
      <Row label="Version" hint={info ? info.notes : undefined}>
        <span className="t-sm">{info?.current ?? APP_VERSION}</span>
      </Row>
      <div className="settings__actions">
        <button
          type="button"
          className="btn btn--outline"
          disabled={busy !== null}
          onClick={async () => {
            setBusy('check')
            try {
              setInfo(await getApi().checkForUpdates())
            } catch (e) {
              notify('error', e instanceof Error ? e.message : 'Could not check for updates.')
            } finally {
              setBusy(null)
            }
          }}
        >
          {busy === 'check' ? 'Checking…' : 'Check for updates'}
        </button>
        {info?.available ? (
          <button
            type="button"
            className="btn btn--primary"
            disabled={busy !== null}
            onClick={async () => {
              setBusy('install')
              await withOwner(
                'Installing an update needs the owner PIN.',
                async (pin) => setInfo(await getApi().applyUpdate(pin)),
                `Update ${info.available} installed (simulated; nothing was downloaded).`,
              )
              setBusy(null)
            }}
          >
            {busy === 'install' ? 'Installing… (simulated)' : `Install ${info.available}`}
          </button>
        ) : null}
      </div>
    </Section>
  )
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The private Claude preview cannot download files, so it copies the configuration instead. */
async function saveConfig() {
  try {
    const json = await getApi().exportConfig()
    if (BUILD_TARGET === 'artifact') {
      await navigator.clipboard.writeText(json)
      notify('ok', 'Configuration copied. Paste it into a .json file to keep it.')
    } else {
      download(`room-os-config-${new Date().toISOString().slice(0, 10)}.json`, json)
      notify('ok', 'Configuration file saved.')
    }
  } catch (e) {
    notify(
      'error',
      e instanceof Error && e.name !== 'NotAllowedError'
        ? e.message
        : 'This browser did not allow copying. Nothing was saved.',
    )
  }
}

function BackupSection() {
  const fileRef = useRef<HTMLInputElement>(null)
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 2_000_000) {
      notify('error', 'That file is too large for a ROOM OS configuration.')
      return
    }
    const text = await file.text()
    const ok = await confirmAction({
      title: 'Restore this configuration?',
      body: `Groups, scenes, routines and the room layout are replaced by the ones in “${file.name}”. Lights and settings are not changed.`,
      confirmLabel: 'Restore',
      danger: true,
    })
    if (!ok) return
    await withOwner(
      'Restoring a configuration needs the owner PIN.',
      (pin) => getApi().importConfig(text, pin),
      'Configuration restored.',
    )
  }
  return (
    <Section title="Backup and restore">
      <p className="t-sm t-muted">
        A configuration file holds groups, scenes, routines and the room layout. It contains no PIN,
        passwords or network details.
        {BUILD_TARGET === 'artifact'
          ? ' This preview cannot download files, so it copies instead.'
          : ''}
      </p>
      <div className="settings__actions">
        <button type="button" className="btn btn--outline" onClick={() => void saveConfig()}>
          {BUILD_TARGET === 'artifact' ? 'Copy configuration' : 'Save configuration file'}
        </button>
        <button type="button" className="btn btn--outline" onClick={() => fileRef.current?.click()}>
          Restore from file
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          aria-label="Configuration file to restore"
          onChange={(e) => void onFile(e)}
        />
      </div>
    </Section>
  )
}

function SystemSection() {
  return (
    <Section title="System" aside={<Tag tone="sim">Simulated</Tag>}>
      <div className="settings__actions settings__actions--start">
        <button
          type="button"
          className="btn btn--outline"
          onClick={async () => {
            const ok = await confirmAction({
              title: 'Restart ROOM OS?',
              body: 'The service restarts (simulated). Lights keep their state, but ROOM OS marks infrared and RF lights as unknown until you confirm them.',
              confirmLabel: 'Restart',
            })
            if (ok)
              await withOwner(
                'Restarting needs the owner PIN.',
                (pin) => getApi().restart(pin),
                'ROOM OS restarted (simulated).',
              )
          }}
        >
          Restart ROOM OS
        </button>
        <button
          type="button"
          className="btn btn--outline"
          onClick={async () => {
            const ok = await confirmAction({
              title: 'Shut down the Pi?',
              body: 'In the prototype nothing is powered off; the request is only logged. On the Pi this shuts down safely and the screen goes dark until power is cycled.',
              confirmLabel: 'Shut down',
              danger: true,
            })
            if (ok)
              await withOwner(
                'Shutting down needs the owner PIN.',
                (pin) => getApi().shutdown(pin),
                'Shutdown requested (simulated; nothing was powered off).',
              )
          }}
        >
          Shut down
        </button>
        <button
          type="button"
          className="btn btn--danger"
          onClick={async () => {
            const ok = await confirmAction({
              title: 'Erase everything?',
              body: 'All devices, groups, scenes, routines, settings and the PIN go back to a fresh simulation, and first-run setup starts again. Save a configuration file first if you want to keep anything.',
              confirmLabel: 'Erase everything',
              danger: true,
            })
            if (!ok) return
            const done = await withOwner('Erasing needs the owner PIN.', (pin) =>
              getApi().resetAll(pin),
            )
            if (done) window.location.reload()
          }}
        >
          Erase everything
        </button>
      </div>
    </Section>
  )
}

function AboutSection() {
  const system = useRoom((s) => s.system)
  return (
    <Section title="About">
      <dl className="settings__about">
        <dt>Version</dt>
        <dd>{system?.version ?? APP_VERSION}</dd>
        <dt>Data contract</dt>
        <dd>{system?.contractVersion}</dd>
        <dt>Mode</dt>
        <dd>{system?.mode === 'hardware' ? 'Real devices' : 'Simulation (no real devices)'}</dd>
      </dl>
      <p className="t-xs t-muted">
        Arriving in later phases: network status and Wi-Fi (Phase 6), remote access through a
        private VPN (Phase 9; public sharing stays off), battery hardware (Phase 9) and the
        open-source licence list.
      </p>
    </Section>
  )
}

function Locked() {
  const simulation = useRoom((s) => s.system?.mode === 'simulation')
  return (
    <div className="empty settings__locked">
      <Lock aria-hidden="true" />
      <p className="empty__title">Settings are locked</p>
      <p className="t-muted">Enter the owner PIN to change display, PIN and system settings.</p>
      <button
        type="button"
        className="btn btn--primary"
        onClick={() => void ownerPin('Settings need the owner PIN.')}
      >
        Unlock
      </button>
      {simulation ? <p className="t-xs t-muted">Demo setup PIN: 1234 (simulation).</p> : null}
    </div>
  )
}

export function SettingsScreen() {
  const settings = useRoom((s) => s.settings)
  const pinSet = useRoom((s) => s.system?.pinSet ?? false)
  const unlocked = useOwner((s) => s.pin !== null)
  const { mode } = useLayout()
  const open = !pinSet || unlocked || (mode === 'panel' && settings?.pinOnPanel === false)
  return (
    <Screen
      title="Settings"
      className="settings form-screen"
      actions={
        open && unlocked ? (
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => useOwner.getState().lock()}
          >
            <Lock aria-hidden="true" />
            Lock
          </button>
        ) : null
      }
    >
      {!settings ? null : !open ? (
        <Locked />
      ) : (
        <div className="form-grid">
          <div className="form-col">
            <DisplaySection settings={settings} />
            <RoomSection key={settings.homeName} settings={settings} />
          </div>
          <div className="form-col">
            <AccessSection settings={settings} />
            <AssistantSection settings={settings} />
            <UpdatesSection />
            <BackupSection />
            <SystemSection />
            <AboutSection />
          </div>
        </div>
      )}
    </Screen>
  )
}
