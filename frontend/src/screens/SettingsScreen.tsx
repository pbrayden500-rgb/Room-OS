/**
 * Settings (ST-01, ST-05, ST-08 and DG-01 in their refined form). Three tabs: General
 * (display and sleep, room and time, units, about), Appearance (this screen's look) and
 * Diagnostics. There is no owner PIN: ROOM OS trusts its local network (UI refinement,
 * 2026-12-09). Administrative actions that the service still guards with the old PIN
 * (restart, shutdown, updates, restore, reset, setting the clock by hand) are deferred
 * and not offered. Every system value here is simulated and says so.
 */
import { Moon } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Screen } from '../app/Screen'
import { Tag } from '../components/Badges'
import { FillSlider, type FillSliderProps } from '../components/controls/FillSlider'
import { TimeStepper } from '../components/controls/ValueStepper'
import { Choice, Field, Row, Section, Toggle } from '../components/Form'
import type { Settings } from '../contracts/schemas'
import { APP_VERSION, kioskFlag } from '../lib/env'
import { useDisplay } from '../power/useDisplay'
import { saveSettings } from '../state/actions'
import { getApi } from '../state/api'
import { usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { AppearancePanel } from './AppearancePanel'
import { DiagnosticsPanel } from './DiagnosticsPanel'
import { RoomPackageSection } from './RoomPackageSection'

const WALL_SLEEP = [
  { value: '30', label: '30 s' },
  { value: '60', label: '1 min' },
  { value: '120', label: '2 min' },
  { value: '300', label: '5 min' },
  { value: '600', label: '10 min' },
  { value: '0', label: 'Never' },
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

function useSave() {
  const settings = useRoom((s) => s.settings)
  return (change: (s: Settings) => Settings) => {
    if (!settings) return
    void saveSettings(change(structuredClone(settings)))
  }
}

const CLOCK_WORDS = {
  ntp: 'network time',
  rtc: 'battery clock',
  manual: 'by hand',
  host: 'development computer clock',
  none: 'no source',
} as const

function DisplaySection({ settings }: { settings: Settings }) {
  const save = useSave()
  const d = settings.display
  const set = (patch: Partial<Settings['display']>) =>
    save((s) => ({ ...s, display: { ...s.display, ...patch } }))
  const sleepEverywhere = usePrefs((s) => s.sleepEverywhere)
  const kiosk = kioskFlag()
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
      <Row label="Sleep after" hint="From the last touch">
        <Choice
          label="Sleep after on wall power"
          wrap
          value={String(d.sleepAfterWallSec)}
          options={WALL_SLEEP}
          onChange={(v) => set({ sleepAfterWallSec: Number(v) })}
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
      <Row label="Ambient clock" hint="A dim clock before the screen goes dark">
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
  const simulatedApi = getApi().info.kind === 'simulated'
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
            ? `Set (${CLOCK_WORDS[clock.source]}${simulatedApi ? ', simulated' : ''})`
            : 'Not set: time-based routines are paused'
        }
      >
        {clock?.trusted ? <Tag tone="ok">Set</Tag> : <Tag tone="warn">Not set</Tag>}
      </Row>
      <Row label="Temperature">
        <Choice<'C' | 'F'>
          label="Temperature unit"
          value={settings.units.temperature}
          options={[
            { value: 'C', label: '°C' },
            { value: 'F', label: '°F' },
          ]}
          onChange={(temperature) => save((s) => ({ ...s, units: { ...s.units, temperature } }))}
        />
      </Row>
      <Row label="Clock format">
        <Choice<'24h' | '12h'>
          label="Clock format"
          value={settings.units.clock}
          options={[
            { value: '24h', label: '24-hour' },
            { value: '12h', label: '12-hour' },
          ]}
          onChange={(clock) => save((s) => ({ ...s, units: { ...s.units, clock } }))}
        />
      </Row>
      <p className="t-xs t-muted">
        Sunrise {settings.sun.sunrise} and sunset {settings.sun.sunset} are simulated times. Times
        from the room's location come in a later phase. On the Pi the clock comes from network time;
        setting it by hand is deferred.
      </p>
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
        ROOM OS has no PIN or sign-in: it is meant for the room's trusted local network only and is
        never exposed to the internet.
      </p>
      <p className="t-xs t-muted">
        Deferred until after review: restart and shut down, software updates, backup and restore,
        reset, setting the clock by hand, and battery support. Arriving in later phases: network
        status and Wi-Fi (Phase 6), remote access through a private VPN (Phase 9; public sharing
        stays off) and the open-source licence list.
      </p>
    </Section>
  )
}

type Tab = 'general' | 'appearance' | 'diagnostics'
const TABS: Array<{ value: Tab; label: string }> = [
  { value: 'general', label: 'General' },
  { value: 'appearance', label: 'Appearance' },
  { value: 'diagnostics', label: 'Diagnostics' },
]

export function SettingsScreen() {
  const settings = useRoom((s) => s.settings)
  const [params, setParams] = useSearchParams()
  const asked = params.get('tab')
  const tab: Tab = TABS.some((t) => t.value === asked) ? (asked as Tab) : 'general'
  return (
    <Screen title="Settings" className="settings form-screen">
      <div className="settings__tabs">
        <Choice<Tab>
          label="Settings section"
          value={tab}
          options={TABS}
          onChange={(t) => setParams(t === 'general' ? {} : { tab: t }, { replace: true })}
        />
      </div>
      {tab === 'appearance' ? (
        <AppearancePanel />
      ) : tab === 'diagnostics' ? (
        <DiagnosticsPanel />
      ) : !settings ? null : (
        <div className="form-grid">
          <div className="form-col">
            <DisplaySection settings={settings} />
          </div>
          <div className="form-col">
            <RoomSection key={settings.homeName} settings={settings} />
            <RoomPackageSection />
            <AboutSection />
          </div>
        </div>
      )}
    </Screen>
  )
}
