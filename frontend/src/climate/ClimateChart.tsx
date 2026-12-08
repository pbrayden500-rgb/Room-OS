/**
 * Climate history (EN-01): temperature and humidity as two stacked single-series line
 * charts on a shared time axis (never one chart with two y-scales). One crosshair is
 * shared by both charts; the readout above them shows the values (touch-friendly: a
 * finger never covers it). The chart group is a slider for keyboard and screen-reader
 * users, and a table view lists the same readings without any pointer.
 */
import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { ClimateReading } from '../contracts/schemas'
import type { ClockFormat, TempUnit } from '../lib/format'
import { useElementSize } from '../lib/useElementSize'
import {
  bandText,
  comfortIn,
  domainFor,
  formatRound,
  formatValue,
  pointTime,
  seriesOf,
  summaryOf,
  timeTicks,
  type Metric,
  type Point,
  type RangeKey,
} from './climateModel'

const M = { left: 44, right: 14, top: 10, bottom: 24 }

interface Frame {
  start: number
  end: number
  range: RangeKey
  clock: ClockFormat
}

function MetricChart({
  metric,
  points,
  unit,
  frame,
  hover,
  onHover,
}: {
  metric: Metric
  points: Point[]
  unit: TempUnit
  frame: Frame
  hover: number | null
  onHover: (i: number | null) => void
}) {
  const [ref, size] = useElementSize<HTMLDivElement>()
  const w = Math.max(160, size.width)
  const h = Math.max(100, size.height)
  const band = comfortIn(metric, unit)
  const { domain, ticks } = domainFor(points, band)
  const pw = w - M.left - M.right
  const ph = h - M.top - M.bottom
  const span = Math.max(1, frame.end - frame.start)
  const x = (t: number) => M.left + ((t - frame.start) / span) * pw
  const y = (v: number) => M.top + (1 - (v - domain[0]) / (domain[1] - domain[0])) * ph
  const line = points
    .map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`)
    .join('')
  const last = points[points.length - 1]
  const hv = hover !== null ? points[hover] : undefined
  const xTicks = timeTicks(frame.start, frame.end, frame.range, frame.clock)
  const colour = metric === 'temperature' ? 'var(--c-viz-temp)' : 'var(--c-viz-humid)'

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    if (points.length === 0) return
    const box = e.currentTarget.getBoundingClientRect()
    const t = frame.start + ((e.clientX - box.left - M.left) / pw) * span
    let best = 0
    for (let i = 1; i < points.length; i++)
      if (Math.abs(points[i]!.t - t) < Math.abs(points[best]!.t - t)) best = i
    onHover(best)
  }

  return (
    <div className="climate-chart__plot" ref={ref}>
      <svg
        width={w}
        height={h}
        aria-hidden="true"
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={(e) => e.pointerType === 'mouse' && onHover(null)}
      >
        <rect
          className="climate-chart__band"
          x={M.left}
          width={pw}
          y={y(band[1])}
          height={Math.max(0, y(band[0]) - y(band[1]))}
        />
        {ticks.map((v) => (
          <g key={v}>
            <line
              className={v === domain[0] ? 'climate-chart__axis' : 'climate-chart__grid'}
              x1={M.left}
              x2={w - M.right}
              y1={y(v)}
              y2={y(v)}
            />
            <text className="climate-chart__tick" x={M.left - 8} y={y(v) + 4} textAnchor="end">
              {formatRound(metric, v, unit, false)}
            </text>
          </g>
        ))}
        {xTicks.map((tk) => (
          <text
            key={tk.t}
            className="climate-chart__tick"
            x={x(tk.t)}
            y={h - 6}
            textAnchor={x(tk.t) > w - 30 ? 'end' : 'middle'}
          >
            {tk.label}
          </text>
        ))}
        <path className="climate-chart__line" d={line} stroke={colour} />
        {hv ? (
          <>
            <line
              className="climate-chart__cross"
              x1={x(hv.t)}
              x2={x(hv.t)}
              y1={M.top}
              y2={M.top + ph}
            />
            <circle className="climate-chart__dot" cx={x(hv.t)} cy={y(hv.v)} r={4} fill={colour} />
          </>
        ) : last ? (
          <circle
            className="climate-chart__dot"
            cx={x(last.t)}
            cy={y(last.v)}
            r={4}
            fill={colour}
          />
        ) : null}
      </svg>
    </div>
  )
}

function ChartCard({
  metric,
  title,
  points,
  unit,
  children,
}: {
  metric: Metric
  title: string
  points: Point[]
  unit: TempUnit
  children: ReactNode
}) {
  const s = summaryOf(points)
  const band = comfortIn(metric, unit)
  return (
    <figure className="climate-chart" data-metric={metric}>
      <figcaption className="climate-chart__head">
        <span className="climate-chart__title">{title}</span>
        <span className="climate-chart__sub">
          {s
            ? `${formatValue(metric, s.min, unit, false)}–${formatValue(metric, s.max, unit)}`
            : 'No data'}
          <span className="climate-chart__key" aria-hidden="true" />
          {`Comfort ${bandText(metric, band, unit)}`}
        </span>
      </figcaption>
      {children}
    </figure>
  )
}

export function ClimateCharts({
  readings,
  unit,
  clock,
  range,
  rangeLong,
  endMs,
  hours,
}: {
  readings: ClimateReading[]
  unit: TempUnit
  clock: ClockFormat
  range: RangeKey
  rangeLong: string
  endMs: number
  hours: number
}) {
  const [hover, setHover] = useState<number | null>(null)
  const temp = seriesOf(readings, 'temperature', unit)
  const hum = seriesOf(readings, 'humidity', unit)
  const frame: Frame = { start: endMs - hours * 3_600_000, end: endMs, range, clock }
  const n = readings.length
  const shown = hover !== null && hover < n ? hover : null
  const at = shown ?? n - 1
  const readout =
    n === 0
      ? 'No readings'
      : `${shown === null ? 'Latest' : pointTime(temp[at]!.t, range, clock)} · ${formatValue('temperature', temp[at]!.v, unit)} · ${formatValue('humidity', hum[at]!.v, unit)} humidity`

  const onKey = (e: KeyboardEvent) => {
    if (n === 0) return
    const step = e.shiftKey ? 6 : 1
    const cur = shown ?? n - 1
    let next: number | null
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(0, cur - step)
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(n - 1, cur + step)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = n - 1
    else if (e.key === 'Escape') next = null
    else return
    e.preventDefault()
    setHover(next)
  }

  const ts = summaryOf(temp)
  const hs = summaryOf(hum)
  const summary =
    ts && hs
      ? `Over the ${rangeLong}, temperature ranged from ${formatValue('temperature', ts.min, unit)} to ${formatValue('temperature', ts.max, unit)} and humidity from ${formatValue('humidity', hs.min, unit)} to ${formatValue('humidity', hs.max, unit)}.`
      : 'No readings for this period.'

  return (
    <div className="climate-charts">
      <p className="climate-charts__readout" aria-hidden="true">
        <span className={shown === null ? 't-muted' : undefined}>{readout}</span>
      </p>
      <p className="sr-only">{summary}</p>
      <div
        className="climate-charts__stack"
        role="slider"
        tabIndex={0}
        aria-label="Climate history. Use the arrow keys to read each value."
        aria-valuemin={0}
        aria-valuemax={Math.max(0, n - 1)}
        aria-valuenow={at}
        aria-valuetext={readout}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
      >
        <ChartCard metric="temperature" title="Temperature" points={temp} unit={unit}>
          <MetricChart
            metric="temperature"
            points={temp}
            unit={unit}
            frame={frame}
            hover={shown}
            onHover={setHover}
          />
        </ChartCard>
        <ChartCard metric="humidity" title="Humidity" points={hum} unit={unit}>
          <MetricChart
            metric="humidity"
            points={hum}
            unit={unit}
            frame={frame}
            hover={shown}
            onHover={setHover}
          />
        </ChartCard>
      </div>
    </div>
  )
}
