/**
 * Climate (EN-01): the current temperature and humidity against a comfort range, a
 * history chart (24 h, 7 days, 30 days) with a table view, and the sensor's source.
 * Everything here comes from the simulated HTS2 sensor until Phase 7 hardware tests.
 */
import { AlertTriangle, ArrowDown, ArrowUp, Check, RefreshCw, Thermometer } from 'lucide-react'
import { createElement, useEffect, useState, type ReactNode } from 'react'
import { Screen } from '../app/Screen'
import { Tag } from '../components/Badges'
import { ClimateCharts } from '../climate/ClimateChart'
import {
  bandText,
  comfortIn,
  comfortOf,
  comfortText,
  formatValue,
  pointTime,
  RANGES,
  tableRows,
  type Metric,
  type RangeKey,
} from '../climate/climateModel'
import type { ClimateReading } from '../contracts/schemas'
import { cToF, formatAgo, type TempUnit } from '../lib/format'
import { useNow } from '../lib/useNow'
import { getApi } from '../state/api'
import { useRoom } from '../state/room'

const COMFORT_ICON = { low: ArrowDown, ok: Check, high: ArrowUp } as const

function NowCard({
  metric,
  reading,
  unit,
  hero = false,
}: {
  metric: Metric
  reading: ClimateReading | null
  unit: TempUnit
  hero?: boolean
}) {
  const valueC = reading ? (metric === 'humidity' ? reading.humidity : reading.temperatureC) : null
  const shown =
    valueC === null ? null : metric === 'temperature' && unit === 'F' ? cToF(valueC) : valueC
  const state = valueC === null ? null : comfortOf(metric, valueC)
  const band = comfortIn(metric, unit)
  const icon = state ? createElement(COMFORT_ICON[state], { 'aria-hidden': true }) : null
  return (
    <section className={`climate-now${hero ? ' climate-now--hero' : ''}`} data-metric={metric}>
      <h2 className="climate-now__label">
        {metric === 'temperature' ? 'Temperature' : 'Humidity'}
      </h2>
      <p className="climate-now__value">
        {shown === null ? '—' : formatValue(metric, shown, unit)}
      </p>
      <p className="climate-now__state">
        {state ? (
          <>
            {icon}
            {comfortText(metric, state)}
          </>
        ) : (
          'No reading'
        )}
      </p>
      <p className="climate-now__band t-xs t-muted">Comfort range {bandText(metric, band, unit)}</p>
    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="climate-source__row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

export function ClimateScreen() {
  const climate = useRoom((s) => s.climate)
  const last = useRoom((s) => s.lastClimate)
  const sensor = useRoom((s) => s.sensors[0])
  const settings = useRoom((s) => s.settings)
  const unit = settings?.units.temperature ?? 'F'
  const clock = settings?.units.clock ?? '12h'
  const now = useNow(60_000)
  // Reload the history every 5 minutes (and when the range changes).
  const tick = Math.floor(useNow(5 * 60_000).getTime() / (5 * 60_000))
  const [range, setRange] = useState<RangeKey>('24h')
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const [data, setData] = useState<{
    key: string
    readings: ClimateReading[]
    endMs: number
  } | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const r = RANGES.find((x) => x.key === range)!
  // Refetch when the link to ROOM OS comes back.
  const link = useRoom((s) => s.link)
  const key = `${range}:${tick}:${attempt}:${link}`

  useEffect(() => {
    let live = true
    getApi()
      .getClimateHistory(r.hours)
      .then((readings) => {
        if (!live) return
        setFailed(null)
        setData({ key, readings, endMs: Date.now() })
      })
      .catch((e: unknown) => {
        if (live) setFailed(e instanceof Error ? e.message : 'Could not load the history.')
      })
    return () => {
      live = false
    }
  }, [key, r.hours])

  const offline = sensor ? !sensor.online : true
  const reading = climate ?? (offline ? last : null)
  const loading = data === null || data.key !== key
  const shownRange = data ? RANGES.find((x) => data.key.startsWith(`${x.key}:`))! : r

  return (
    <Screen title="Climate" className="climate">
      <div className="climate__grid">
        <div className="climate__now">
          {offline ? (
            <p className="banner banner--warn" role="status">
              <AlertTriangle aria-hidden="true" />
              <span>
                Sensor offline.{' '}
                {last
                  ? `Showing the last reading, ${formatAgo(last.at, now.getTime())}.`
                  : 'No reading yet.'}
              </span>
            </p>
          ) : null}
          <NowCard metric="temperature" reading={reading} unit={unit} hero />
          <NowCard metric="humidity" reading={reading} unit={unit} />
        </div>

        <section className="climate__history" aria-labelledby="climate-history">
          <div className="climate__filters">
            <h2 className="sr-only" id="climate-history">
              History
            </h2>
            <div className="segmented" role="group" aria-label="Period">
              {RANGES.map((x) => (
                <button
                  key={x.key}
                  type="button"
                  className="segmented__item"
                  aria-pressed={range === x.key}
                  onClick={() => setRange(x.key)}
                >
                  {x.label}
                </button>
              ))}
            </div>
            <div className="segmented" role="group" aria-label="Show as">
              <button
                type="button"
                className="segmented__item"
                aria-pressed={view === 'chart'}
                onClick={() => setView('chart')}
              >
                Chart
              </button>
              <button
                type="button"
                className="segmented__item"
                aria-pressed={view === 'table'}
                onClick={() => setView('table')}
              >
                Table
              </button>
            </div>
          </div>

          {failed && !data ? (
            <div className="empty empty--small" role="alert">
              <p className="empty__title">History unavailable</p>
              <p className="t-sm t-muted">{failed}</p>
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => setAttempt((a) => a + 1)}
              >
                <RefreshCw aria-hidden="true" />
                Try again
              </button>
            </div>
          ) : data === null ? (
            <p className="climate__loading t-muted">Loading history…</p>
          ) : (
            <div className={`climate__body${loading ? ' is-refreshing' : ''}`} aria-busy={loading}>
              {view === 'chart' ? (
                <ClimateCharts
                  readings={data.readings}
                  unit={unit}
                  clock={clock}
                  range={shownRange.key}
                  rangeLong={shownRange.long}
                  endMs={data.endMs}
                  hours={shownRange.hours}
                />
              ) : (
                <div className="climate-table-wrap">
                  <table className="climate-table">
                    <caption className="sr-only">Climate readings, {shownRange.long}</caption>
                    <thead>
                      <tr>
                        <th scope="col">Time</th>
                        <th scope="col">Temperature</th>
                        <th scope="col">Humidity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tableRows(data.readings, shownRange.key)
                        .reverse()
                        .map((row) => (
                          <tr key={row.at}>
                            <th scope="row">
                              {pointTime(Date.parse(row.at), shownRange.key, clock)}
                            </th>
                            <td>
                              {formatValue(
                                'temperature',
                                unit === 'F' ? cToF(row.temperatureC) : row.temperatureC,
                                unit,
                              )}
                            </td>
                            <td>{formatValue('humidity', row.humidity, unit)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="climate__note t-xs t-muted">
                <Tag tone="sim" dashed>
                  Simulated
                </Tag>{' '}
                Generated readings, not measured. Comfort ranges are proposed defaults.
              </p>
            </div>
          )}
        </section>
        <section className="climate-source" aria-labelledby="climate-source">
          <h2 className="climate-source__title" id="climate-source">
            <Thermometer aria-hidden="true" />
            Source
          </h2>
          <dl>
            <Row label="Sensor">{sensor ? `${sensor.name} · ${sensor.model}` : 'None'}</Row>
            <Row label="Status">
              {sensor?.simulated ? (
                <Tag tone="sim" dashed>
                  Simulated
                </Tag>
              ) : null}{' '}
              {offline ? <Tag tone="warn">Offline</Tag> : <Tag tone="ok">Reporting</Tag>}
            </Row>
            <Row label="Updated">{reading ? formatAgo(reading.at, now.getTime()) : '—'}</Row>
          </dl>
          <p className="t-xs t-muted">
            Real readings from this sensor are not tested yet (NEEDS-TEST, Phase 7). No other
            sensors are set up.
          </p>
        </section>
      </div>
    </Screen>
  )
}
