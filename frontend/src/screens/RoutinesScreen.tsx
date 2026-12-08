/**
 * Routines (RT-01, RT-03): the list with plain-language triggers and status, the next
 * run with a Skip button, pause-all, and the run history. Timed routines are held
 * while the clock is not trusted, and the screen says so.
 */
import { AlertTriangle, CalendarClock, Pause, Play, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Screen } from '../app/Screen'
import { Tag } from '../components/Badges'
import type { RoutineRun } from '../contracts/schemas'
import { nextRoutine } from '../home/HomeWidget'
import { formatAgo, formatWhen } from '../lib/format'
import { useNow } from '../lib/useNow'
import { actionsSummary, routineStatus, triggerText } from '../routines/routineModel'
import { pauseAllRoutines, setRoutineEnabled, setSkipNext, testRunRoutine } from '../state/actions'
import { getApi } from '../state/api'
import { useRoom } from '../state/room'

type Tab = 'routines' | 'history'

const RUN_TONE: Record<RoutineRun['status'], 'ok' | 'warn' | 'danger' | 'neutral'> = {
  ran: 'ok',
  skipped: 'neutral',
  missed: 'warn',
  held: 'warn',
  failed: 'danger',
}

export function RoutinesScreen() {
  const routines = useRoom((s) => s.routines)
  const scenes = useRoom((s) => s.scenes)
  const devices = useRoom((s) => s.devices)
  const system = useRoom((s) => s.system)
  const sensorOnline = useRoom((s) => s.sensors.some((x) => x.online))
  const settings = useRoom((s) => s.settings)
  const navigate = useNavigate()
  const now = useNow(60_000, system?.clock.offsetMs ?? 0)
  const nowMs = now.getTime()
  const clock = settings?.units.clock ?? '12h'
  const unit = settings?.units.temperature ?? 'F'
  const [tab, setTab] = useState<Tab>('routines')
  const trusted = system?.clock.trusted ?? true
  const next = trusted && settings ? nextRoutine(routines, nowMs, settings.sun) : null
  const anyPaused = routines.some(
    (r) => r.enabled && r.options.pausedUntil && Date.parse(r.options.pausedUntil) > nowMs,
  )

  return (
    <Screen title="Routines" className="routines">
      {!trusted ? (
        <div className="banner banner--warn" role="status">
          <AlertTriangle aria-hidden="true" />
          <span>
            The clock is not set, so timed routines are paused. They start again once the time is
            set (Settings › Date and time).
          </span>
        </div>
      ) : null}
      <div className="screen__toolbar">
        <div className="segmented" role="group" aria-label="Show">
          <button
            type="button"
            className="segmented__item"
            aria-pressed={tab === 'routines'}
            onClick={() => setTab('routines')}
          >
            Routines
          </button>
          <button
            type="button"
            className="segmented__item"
            aria-pressed={tab === 'history'}
            onClick={() => setTab('history')}
          >
            History
          </button>
        </div>
        <span className="screen__toolbar-spacer" />
        <button
          type="button"
          className="btn btn--outline"
          onClick={() =>
            void pauseAllRoutines(anyPaused ? null : new Date(nowMs + 3_600_000).toISOString())
          }
        >
          {anyPaused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          {anyPaused ? 'Resume all' : 'Pause all 1 h'}
        </button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => navigate('/routines/new')}
        >
          <Plus aria-hidden="true" />
          New routine
        </button>
      </div>

      {tab === 'routines' ? (
        <>
          {next ? (
            <section className="next-up" aria-labelledby="next-up-title">
              <span className="next-up__icon" aria-hidden="true">
                <CalendarClock />
              </span>
              <div className="next-up__text">
                <h2 className="t-eyebrow" id="next-up-title">
                  Next up
                </h2>
                <p className="next-up__name">
                  {next.routine.name} · {formatWhen(next.at, nowMs, clock)}
                </p>
              </div>
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => void setSkipNext(next.routine, !next.routine.options.skipNext)}
              >
                {next.routine.options.skipNext ? 'Don’t skip' : 'Skip this time'}
              </button>
            </section>
          ) : null}
          {routines.length === 0 ? (
            <div className="empty empty--small">
              <p className="empty__title">No routines yet</p>
              <p className="t-sm t-muted">
                A routine runs scenes or switches lights at a time, at sunset or when the room gets
                warm.
              </p>
            </div>
          ) : (
            <ul className="routine-list" aria-label="Routines">
              {routines.map((r) => {
                const st = routineStatus(r, system, nowMs, clock, sensorOnline)
                return (
                  <li key={r.id} className="routine-row" data-routine={r.id}>
                    <button
                      type="button"
                      className="routine-row__main"
                      onClick={() => navigate(`/routines/${r.id}`)}
                    >
                      <span className="routine-row__name">
                        {r.name}
                        <span className="sr-only">.</span>{' '}
                      </span>
                      <span className="routine-row__when">
                        {triggerText(r.trigger, clock, unit)}
                        <span className="sr-only">.</span>{' '}
                      </span>
                      <span className="routine-row__then">
                        {actionsSummary(r.actions, scenes, devices)}
                        <span className="sr-only">.</span>{' '}
                        <span className="sr-only">{st.label}.</span>{' '}
                        <span className="sr-only">Edit</span>
                      </span>
                    </button>
                    <Tag tone={st.tone}>{st.label}</Tag>
                    {r.trigger.type === 'manual' ? (
                      <button
                        type="button"
                        className="btn btn--outline btn--sm"
                        onClick={() => void testRunRoutine(r)}
                      >
                        <Play aria-hidden="true" />
                        Run
                      </button>
                    ) : null}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={r.enabled}
                      aria-label={`${r.name} enabled`}
                      className={`switch${r.enabled ? ' is-on' : ''}`}
                      onClick={() => void setRoutineEnabled(r, !r.enabled)}
                    >
                      <span className="switch__knob" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="routines__hint t-sm t-muted">
            Routines run in the simulator while this page is open. On the Pi they run in the
            background service (Phase 5). A run missed by up to its catch-up time (for example after
            a restart) still runs once; anything later is recorded as missed.
          </p>
        </>
      ) : (
        <RunHistory nowMs={nowMs} />
      )}
    </Screen>
  )
}

function RunHistory({ nowMs }: { nowMs: number }) {
  const activity = useRoom((s) => s.activity)
  const [runs, setRuns] = useState<RoutineRun[] | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const link = useRoom((s) => s.link)
  // Reload when a routine runs (the activity feed carries routine.run events).
  const latestRun = activity.find((a) => a.event.type === 'routine.run')?.key
  useEffect(() => {
    let live = true
    getApi()
      .listRoutineRuns(50)
      .then((r) => {
        if (!live) return
        setFailed(null)
        setRuns(r)
      })
      .catch((e: unknown) => {
        if (live) setFailed(e instanceof Error ? e.message : 'Could not load the history.')
      })
    return () => {
      live = false
    }
  }, [latestRun, attempt, link])
  if (failed && runs === null)
    return (
      <div className="empty empty--small" role="status">
        <p className="empty__title">History could not be loaded</p>
        <p className="t-sm t-muted">{failed}</p>
        <button
          type="button"
          className="btn btn--outline btn--sm"
          onClick={() => setAttempt((a) => a + 1)}
        >
          Try again
        </button>
      </div>
    )
  if (runs === null) return <p className="t-muted">Loading…</p>
  if (runs.length === 0)
    return (
      <div className="empty empty--small">
        <p className="empty__title">No runs yet</p>
        <p className="t-sm t-muted">
          Each time a routine runs, is skipped or is missed, it shows here.
        </p>
      </div>
    )
  return (
    <ul className="run-list" aria-label="Routine history">
      {runs.map((r) => (
        <li key={r.id} className="run-row">
          <span className="run-row__when">{formatAgo(r.at, nowMs)}</span>
          <span className="run-row__name">{r.routineName}</span>
          <Tag tone={RUN_TONE[r.status]}>{r.status}</Tag>
          <span className="run-row__trigger t-sm t-muted">{r.trigger}</span>
          {r.reason ? <span className="run-row__reason t-sm t-muted">{r.reason}</span> : null}
        </li>
      ))}
    </ul>
  )
}
