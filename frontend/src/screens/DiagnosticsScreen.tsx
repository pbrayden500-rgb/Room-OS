/**
 * Diagnostics (DG-01, simulated): system state, adapters and hubs, each light's health,
 * recent activity, and the simulator controls used to review fault handling. Pi health
 * (temperature, CPU, memory) is read on the Pi from Phase 6; the browser has no such
 * values, so none are shown rather than invented.
 */
import { RefreshCw } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Screen } from '../app/Screen'
import { Tag, type TagTone } from '../components/Badges'
import { TransportBadge } from '../components/controls/ConfidenceChip'
import { FillSlider } from '../components/controls/FillSlider'
import { Choice, Field, Row, Section, Toggle } from '../components/Form'
import type { LogEntry } from '../contracts/schemas'
import { formatAgo, formatClock } from '../lib/format'
import { useNow } from '../lib/useNow'
import { isSimApi, NO_FAULT, type SimApi } from '../sim/SimApi'
import { getApi } from '../state/api'
import { notify } from '../state/notices'
import { useRoom } from '../state/room'

const LEVEL: Record<LogEntry['level'], { tone: TagTone; label: string }> = {
  info: { tone: 'neutral', label: 'Info' },
  warn: { tone: 'warn', label: 'Warning' },
  error: { tone: 'danger', label: 'Error' },
}

const CLOCK_SOURCE = {
  ntp: 'network time',
  rtc: 'battery clock',
  manual: 'set by hand',
  host: 'development computer clock',
  none: 'no source',
} as const

function uptime(startedAt: string, now: number): string {
  const mins = Math.max(0, Math.floor((now - Date.parse(startedAt)) / 60_000))
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  return h < 48 ? `${h} h ${mins % 60} min` : `${Math.floor(h / 24)} days`
}

function SystemSection() {
  const system = useRoom((s) => s.system)
  const now = useNow(60_000)
  if (!system) return null
  return (
    <Section title="System" aside={<Tag tone="sim">Simulated</Tag>}>
      <dl className="settings__about">
        <dt>Mode</dt>
        <dd>{system.mode === 'hardware' ? 'Real devices' : 'Simulation (no real devices)'}</dd>
        <dt>Version</dt>
        <dd>{system.version}</dd>
        <dt>Running for</dt>
        <dd>{uptime(system.startedAt, now.getTime())}</dd>
        <dt>Clock</dt>
        <dd>
          {system.clock.trusted
            ? `Set (${CLOCK_SOURCE[system.clock.source]})`
            : 'Not set: time-based routines paused'}
        </dd>
        <dt>Routines</dt>
        <dd>{system.routinesHeld ? 'Held' : 'Running'}</dd>
        <dt>Power</dt>
        <dd>
          {system.power.provider === 'wall'
            ? 'Wall power'
            : `Simulated battery ${system.power.batteryPercent} % · ${system.power.source === 'battery' ? 'on battery' : 'on wall power'}`}
        </dd>
      </dl>
      <p className="t-xs t-muted">
        Pi temperature, processor, memory, Wi-Fi and Bluetooth health are read on the Pi from Phase
        6. The browser prototype has no such values.
      </p>
    </Section>
  )
}

function HubsSection() {
  const hubs = useRoom((s) => s.system?.hubs ?? [])
  return (
    <Section title="Adapters and hubs">
      <ul className="diag__list">
        {hubs.map((h) => (
          <li key={h.id} className="diag__item">
            <div className="diag__main">
              <span className="diag__name">{h.name}</span>
              <span className="t-xs t-muted">{h.note}</span>
            </div>
            <TransportBadge transport={h.transport} />
            {h.simulated ? <Tag tone="sim">Simulated</Tag> : <Tag tone="info">Physical</Tag>}
            <Tag tone={h.online ? 'ok' : 'danger'}>{h.online ? 'Online' : 'Offline'}</Tag>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function LightsSection() {
  const devices = useRoom((s) => s.devices)
  const states = useRoom((s) => s.states)
  return (
    <Section title="Lights">
      <ul className="diag__list">
        {devices.map((d) => {
          const st = states[d.id]
          const health = !st?.online
            ? { tone: 'danger' as const, text: 'Offline' }
            : st.lastError
              ? { tone: 'warn' as const, text: 'Last command failed' }
              : { tone: 'ok' as const, text: 'OK' }
          return (
            <li key={d.id} className="diag__item">
              <div className="diag__main">
                <span className="diag__name">{d.name}</span>
                <span className="t-xs t-muted">
                  {d.feedback === 'readback' ? 'Reports its state' : 'One-way: state is assumed'}
                  {st?.lastError ? ` · ${st.lastError.message}` : ''}
                </span>
              </div>
              <TransportBadge transport={d.transport} />
              {d.simulated ? <Tag tone="sim">Simulated</Tag> : null}
              <Tag tone={health.tone}>{health.text}</Tag>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

function ActivitySection() {
  const [log, setLog] = useState<LogEntry[] | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const link = useRoom((s) => s.link)
  const now = useNow(60_000)
  const clock = useRoom((s) => s.settings?.units.clock ?? '12h')
  useEffect(() => {
    let alive = true
    if (link !== 'online') return
    getApi()
      .getLog(30)
      .then((l) => {
        if (!alive) return
        setFailed(null)
        setLog(l)
      })
      .catch((e: unknown) => {
        if (alive) setFailed(e instanceof Error ? e.message : 'Could not load the log.')
      })
    return () => {
      alive = false
    }
  }, [tick, link])
  useEffect(() => {
    let timer: number | undefined
    const unsub = getApi().subscribe((e) => {
      if (e.type !== 'log') return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setTick((t) => t + 1), 300)
    })
    return () => {
      unsub()
      window.clearTimeout(timer)
    }
  }, [])
  const errors = log?.filter((l) => l.level !== 'info').length ?? 0
  return (
    <Section
      title="Recent activity"
      aside={
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          aria-label="Refresh recent activity"
          onClick={() => setTick((t) => t + 1)}
        >
          <RefreshCw aria-hidden="true" />
        </button>
      }
    >
      {failed && log === null ? (
        <p className="t-sm t-muted" role="status">
          Could not load the log. {failed}
        </p>
      ) : log === null ? (
        <p className="t-sm t-muted">Loading…</p>
      ) : log.length === 0 ? (
        <p className="t-sm t-muted">Nothing yet.</p>
      ) : (
        <>
          <p className="t-sm t-muted">
            {errors === 0
              ? 'No warnings or errors in the last 30 entries.'
              : `${errors} warning${errors === 1 ? '' : 's'} or error${errors === 1 ? '' : 's'} in the last 30 entries.`}
          </p>
          <ol className="diag__log" aria-label="Recent activity">
            {log.map((l) => (
              <li key={l.id} className="diag__log-item">
                <span className="diag__time" title={formatAgo(l.at, now.getTime())}>
                  {formatClock(new Date(l.at), clock)}
                </span>
                <Tag tone={LEVEL[l.level].tone}>{LEVEL[l.level].label}</Tag>
                <span className="diag__msg">{l.message}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </Section>
  )
}

function useSimFaults(api: SimApi) {
  return useSyncExternalStore(
    (l) => api.sim.onChange(l),
    () => JSON.stringify(api.sim.faults()),
  )
}

function SimulatorSection({ api }: { api: SimApi }) {
  const faults = JSON.parse(useSimFaults(api)) as ReturnType<SimApi['sim']['faults']>
  const link = useSyncExternalStore(
    (l) => api.sim.onChange(l),
    () => api.sim.link(),
  )
  const devices = useRoom((s) => s.devices)
  const system = useRoom((s) => s.system)
  const sensorOnline = useRoom((s) => s.sensors.some((x) => x.online))
  if (!system) return null
  const power = system.power
  const battery = power.provider === 'simulated_battery'
  return (
    <Section title="Simulator controls" aside={<Tag tone="sim">Review aid</Tag>}>
      <p className="t-sm t-muted">
        These change only the simulated room, to show how ROOM OS handles faults. They are not part
        of the real product.
      </p>

      <h3 className="diag__sub">Connection</h3>
      <Row
        label="Link to ROOM OS"
        hint="Turn off to see this screen lose Wi-Fi or the service. The room keeps running."
      >
        <Toggle
          label="Link to ROOM OS"
          on={link}
          onChange={(on) => {
            api.sim.setLink(on)
            if (!on) notify('info', 'Link dropped (simulated). Turn it back on here to reconnect.')
          }}
        />
      </Row>

      <h3 className="diag__sub">Hubs</h3>
      {system.hubs.map((h) => (
        <Row key={h.id} label={h.name}>
          <Toggle
            label={`${h.name} online`}
            on={h.online}
            onChange={(on) => api.sim.setHubOnline(h.id, on)}
          />
        </Row>
      ))}
      <Row label="Climate sensor">
        <Toggle
          label="Climate sensor online"
          on={sensorOnline}
          onChange={(on) => api.sim.setSensorOnline(on)}
        />
      </Row>

      <h3 className="diag__sub">Lights</h3>
      {devices.map((d) => {
        const f = faults[d.id] ?? NO_FAULT
        const unreliable = f.failureRate > 0 || f.missRate > 0
        return (
          <div key={d.id} className="diag__sim-light">
            <span className="diag__name">{d.name}</span>
            <div className="diag__sim-actions">
              <button
                type="button"
                className="chip"
                aria-pressed={f.offline}
                onClick={() => api.sim.setFault(d.id, { offline: !f.offline })}
              >
                Offline
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={unreliable}
                onClick={() =>
                  api.sim.setFault(
                    d.id,
                    unreliable
                      ? { failureRate: 0, missRate: 0 }
                      : d.feedback === 'readback'
                        ? { failureRate: 0.4 }
                        : { missRate: 0.4 },
                  )
                }
              >
                Unreliable
              </button>
              <button
                type="button"
                className="chip"
                onClick={() => {
                  api.sim.physicalRemote(d.id, { power: true })
                  notify('info', `Pressed power on ${d.name}’s own remote (simulated).`)
                }}
              >
                Use its remote
              </button>
            </div>
          </div>
        )
      })}

      <h3 className="diag__sub">Clock and power</h3>
      <Row label="Clock" hint="Losing it shows what happens after a power cut without RTC">
        <Choice
          label="Simulated clock"
          value={system.clock.trusted ? 'set' : 'lost'}
          options={[
            { value: 'set', label: 'Set' },
            { value: 'lost', label: 'Lost' },
          ]}
          onChange={(v) => api.sim.setClockTrusted(v === 'set')}
        />
      </Row>
      <Row label="Battery" hint="A future feature; no battery hardware is approved">
        <Toggle
          label="Simulated battery"
          on={battery}
          onChange={(on) =>
            api.sim.setPower(
              on
                ? { provider: 'simulated_battery', source: 'wall' }
                : { provider: 'wall', source: 'wall', batteryPercent: 100 },
            )
          }
        />
      </Row>
      {battery ? (
        <>
          <Row label="Power source">
            <Choice
              label="Power source"
              value={power.source}
              options={[
                { value: 'wall', label: 'Wall' },
                { value: 'battery', label: 'Battery' },
              ]}
              onChange={(source) => api.sim.setPower({ source })}
            />
          </Row>
          <Field label="Battery charge">
            <FillSlider
              label="Battery charge"
              value={power.batteryPercent ?? 100}
              min={0}
              max={100}
              format={(v) => `${v} %`}
              onCommit={(batteryPercent) => api.sim.setPower({ batteryPercent })}
            />
          </Field>
        </>
      ) : null}

      <div className="settings__actions settings__actions--start">
        <button
          type="button"
          className="btn btn--outline"
          onClick={() => {
            api.sim.restart()
            notify(
              'info',
              'ROOM OS restarted (simulated). Light states are unknown until confirmed.',
            )
          }}
        >
          Simulate a restart
        </button>
        <button type="button" className="btn btn--outline" onClick={() => api.sim.clearFaults()}>
          Clear all faults
        </button>
      </div>
    </Section>
  )
}

export function DiagnosticsScreen() {
  const api = getApi()
  return (
    <Screen title="Diagnostics" className="diagnostics form-screen">
      <div className="form-grid">
        <div className="form-col">
          <SystemSection />
          <HubsSection />
          <LightsSection />
          <Section title="Hardware tests">
            <p className="t-sm t-muted">
              None yet. Guided tests (infrared coverage, Bluetooth reliability, touch-to-wake)
              arrive with the hardware in Phases 6 and 7, and every result will say whether it was
              physical or simulated.
            </p>
          </Section>
        </div>
        <div className="form-col">
          <ActivitySection />
          {isSimApi(api) ? <SimulatorSection api={api} /> : null}
        </div>
      </div>
    </Screen>
  )
}
