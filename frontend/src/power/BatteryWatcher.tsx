/**
 * Battery states (POWER_MANAGEMENT_UI.md §6). Only reachable with the simulated battery
 * provider: the wall provider reports no battery, so nothing here shows. Thresholds are
 * placeholders until a certified UPS is approved and measured.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { useFocusTrap } from '../components/Sheet'
import { getApi } from '../state/api'
import { notify } from '../state/notices'
import { useRoom } from '../state/room'
import { isSimApi } from '../sim/SimApi'
import { CRITICAL_BATTERY_PERCENT, CRITICAL_COUNTDOWN_S, LOW_BATTERY_PERCENT } from './displayModel'
import { useDisplay } from './useDisplay'

/** none → open → (hidden) → done → closed; wall power returns it to none. */
type CriticalState = 'none' | 'open' | 'hidden' | 'done' | 'closed'

function CriticalDialog({
  seconds,
  done,
  onHide,
  onShutdown,
}: {
  seconds: number
  done: boolean
  onHide: () => void
  onShutdown: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const bodyId = useId()
  useFocusTrap(ref, onHide)
  return (
    <div className="dialog-root">
      <div className="sheet-scrim" aria-hidden="true" />
      <div
        ref={ref}
        className="dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
      >
        <h2 className="dialog__title" id={titleId}>
          {done ? 'Shut down (simulated)' : 'Battery critical'}
        </h2>
        <p className="dialog__body" id={bodyId}>
          {done
            ? 'On the Pi, ROOM OS would now shut down safely and the screen would go dark. Nothing was powered off. Plug in to carry on.'
            : `ROOM OS shuts down safely in ${seconds} s unless wall power returns. Plugging in cancels this. (Simulated battery.)`}
        </p>
        <div className="dialog__actions">
          <button type="button" className="btn btn--outline" data-autofocus onClick={onHide}>
            {done ? 'Close' : 'Hide'}
          </button>
          {done ? null : (
            <button type="button" className="btn btn--danger-fill" onClick={onShutdown}>
              Shut down now
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function BatteryWatcher() {
  const power = useRoom((s) => s.system?.power)
  const prevRef = useRef<{ source: string; low: boolean } | null>(null)
  const [critical, setCritical] = useState<CriticalState>('none')
  const [seconds, setSeconds] = useState(CRITICAL_COUNTDOWN_S)
  const remainingRef = useRef(CRITICAL_COUNTDOWN_S)

  const battery = power?.provider === 'simulated_battery' && power.batteryPercent !== null
  const onBattery = battery && power.source === 'battery'
  const pct = power?.batteryPercent ?? 100
  const isCritical = onBattery && pct <= CRITICAL_BATTERY_PERCENT

  // Source changes and the low threshold: one toast each.
  useEffect(() => {
    if (!battery) {
      prevRef.current = null
      return
    }
    const low = onBattery && pct <= LOW_BATTERY_PERCENT
    const prev = prevRef.current
    prevRef.current = { source: power.source, low }
    if (!prev) return
    if (prev.source !== power.source) {
      if (power.source === 'battery')
        notify('warn', `Running on battery · ${pct} % (simulated). The screen sleeps after 30 s.`)
      else notify('ok', `Wall power restored · charging · ${pct} % (simulated).`)
    } else if (low && !prev.low) {
      const left = power.minutesRemaining
      notify(
        'warn',
        `Battery low · ${pct} %${left !== null ? ` · about ${left} min left` : ''} (simulated).`,
      )
    }
  }, [battery, onBattery, pct, power?.source, power?.minutesRemaining])

  // Critical: open the countdown once per episode; wall power cancels it. (State is
  // adjusted during render, React's pattern for state that follows props.)
  if (isCritical && critical === 'none') {
    setCritical('open')
    setSeconds(CRITICAL_COUNTDOWN_S)
  } else if (!isCritical && critical !== 'none') setCritical('none')

  // The countdown keeps running while the dialog is hidden.
  const counting = critical === 'open' || critical === 'hidden'
  useEffect(() => {
    if (!counting) return
    remainingRef.current = CRITICAL_COUNTDOWN_S
    const id = window.setInterval(() => {
      remainingRef.current -= 1
      setSeconds(Math.max(0, remainingRef.current))
      if (remainingRef.current <= 0) {
        window.clearInterval(id)
        const api = getApi()
        if (isSimApi(api)) api.sim.criticalShutdown()
        setCritical('done')
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [counting])
  const shutdown = () => {
    const api = getApi()
    if (isSimApi(api)) api.sim.criticalShutdown()
    setCritical('done')
  }

  // A critical battery wakes the screen so the countdown can be seen.
  useEffect(() => {
    if (critical === 'open') {
      const d = useDisplay.getState()
      if (d.phase !== 'active') d.wake(null)
    }
  }, [critical])

  if (critical !== 'open' && critical !== 'done') return null
  return (
    <CriticalDialog
      seconds={seconds}
      done={critical === 'done'}
      onHide={() => setCritical(critical === 'done' ? 'closed' : 'hidden')}
      onShutdown={shutdown}
    />
  )
}
