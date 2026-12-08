import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DisplaySettings } from '../contracts/schemas'
import { resetStorageForTests } from '../lib/storage'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { DEFAULT_PREFS, usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { Toaster } from '../components/Toaster'
import { useNotices } from '../state/notices'
import { BatteryWatcher } from './BatteryWatcher'
import { DisplayManager } from './DisplayManager'
import {
  backlightFor,
  inWindow,
  nextChangeIn,
  phaseAfter,
  simulatedShade,
  timersFor,
} from './displayModel'
import { useDisplay } from './useDisplay'

const display: DisplaySettings = {
  brightness: 70,
  sleepAfterWallSec: 120,
  sleepAfterBatterySec: 30,
  dimBeforeSleep: true,
  dimLevel: 20,
  ambientClock: true,
  ambientMinutes: 1,
  nightDim: { enabled: true, from: '22:00', to: '07:00', level: 30 },
}

describe('display model', () => {
  it('uses 2 minutes on wall power and 30 seconds on battery', () => {
    expect(timersFor(display, false)).toEqual({
      dimAfterMs: 90_000,
      sleepAfterMs: 120_000,
      ambientMs: 60_000,
    })
    // On battery: no ambient clock, sleep after 30 s.
    expect(timersFor(display, true)).toEqual({
      dimAfterMs: 22_500,
      sleepAfterMs: 30_000,
      ambientMs: 0,
    })
    expect(timersFor({ ...display, sleepAfterWallSec: 0 }, false).sleepAfterMs).toBeNull()
  })

  it('moves through active, dimmed, ambient and asleep', () => {
    const t = timersFor(display, false)
    expect(phaseAfter(0, t)).toBe('active')
    expect(phaseAfter(89_999, t)).toBe('active')
    expect(phaseAfter(90_000, t)).toBe('dimmed')
    expect(phaseAfter(120_000, t)).toBe('ambient')
    expect(phaseAfter(180_000, t)).toBe('asleep')
    expect(nextChangeIn(100_000, t)).toBe(20_000)
    expect(nextChangeIn(200_000, t)).toBeNull()
    const noDimNoClock = timersFor(
      { ...display, dimBeforeSleep: false, ambientClock: false },
      false,
    )
    expect(phaseAfter(119_000, noDimNoClock)).toBe('active')
    expect(phaseAfter(120_000, noDimNoClock)).toBe('asleep')
    expect(phaseAfter(1e9, timersFor({ ...display, sleepAfterWallSec: 0 }, false))).toBe('active')
  })

  it('handles night windows across midnight and lowers the backlight', () => {
    const at = (h: number, m = 0) => new Date(2026, 11, 8, h, m)
    expect(inWindow(at(23), '22:00', '07:00')).toBe(true)
    expect(inWindow(at(6, 59), '22:00', '07:00')).toBe(true)
    expect(inWindow(at(7), '22:00', '07:00')).toBe(false)
    expect(inWindow(at(12), '09:00', '17:00')).toBe(true)
    expect(backlightFor('active', display, false)).toBe(70)
    expect(backlightFor('active', display, true)).toBe(30)
    expect(backlightFor('dimmed', display, true)).toBe(10)
    expect(backlightFor('asleep', display, false)).toBe(0)
    expect(simulatedShade(70, display)).toBe(0)
    expect(simulatedShade(0, display)).toBe(1)
  })
})

describe('wake-shield and idle sleep', () => {
  let api: SimApi
  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 8, 14, 0), shouldAdvanceTime: false })
    resetStorageForTests()
    usePrefs.setState({ ...DEFAULT_PREFS })
    useRoom.getState().reset()
    useDisplay.setState({ phase: 'active', waking: false, forcedSleep: false, wakePoint: null })
    api = new SimApi({ persist: false, timers: false, seed: 5 })
    setApi(api)
    await useRoom.getState().connect(api)
  })
  afterEach(() => {
    vi.useRealTimers()
    setApi(null)
  })

  function setup() {
    const onClick = vi.fn()
    render(
      <>
        <button type="button" onClick={onClick}>
          All lights off
        </button>
        <DisplayManager />
      </>,
    )
    return { onClick, button: screen.getByRole('button', { name: 'All lights off' }) }
  }

  /** A complete tap as a touchscreen delivers it. */
  const tap = (el: Element) => {
    fireEvent.pointerDown(el, { pointerId: 1, clientX: 10, clientY: 10 })
    fireEvent.mouseDown(el)
    fireEvent.pointerUp(el, { pointerId: 1 })
    fireEvent.mouseUp(el)
    fireEvent.click(el)
  }

  it('the touch that wakes the screen never reaches the control underneath', async () => {
    const { onClick, button } = setup()
    act(() => useDisplay.getState().sleepNow())
    expect(document.documentElement.dataset.display).toBe('asleep')
    expect(screen.getByTestId('wake-shield')).toBeInTheDocument()

    tap(button)
    expect(onClick).not.toHaveBeenCalled()
    expect(useDisplay.getState().phase).toBe('active')

    // A second tap during the 450 ms wake fade is also swallowed.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200)
    })
    tap(button)
    expect(onClick).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(screen.queryByTestId('wake-shield')).toBeNull()
    tap(button)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('keeps the shield while the finger stays down', async () => {
    const { onClick, button } = setup()
    act(() => useDisplay.getState().sleepNow())
    fireEvent.pointerDown(button, { pointerId: 1 })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })
    expect(screen.getByTestId('wake-shield')).toBeInTheDocument()
    fireEvent.pointerUp(button, { pointerId: 1 })
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(299)
    })
    expect(screen.getByTestId('wake-shield')).toBeInTheDocument()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2)
    })
    expect(screen.queryByTestId('wake-shield')).toBeNull()
  })

  it('a key press only wakes the screen', async () => {
    const { onClick, button } = setup()
    act(() => useDisplay.getState().sleepNow())
    fireEvent.keyDown(button, { key: 'Enter' })
    fireEvent.keyUp(button, { key: 'Enter' })
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
    expect(useDisplay.getState().phase).toBe('active')
  })

  it('dims, shows the clock and sleeps after the idle timers when idle sleep is on', async () => {
    usePrefs.setState({ sleepEverywhere: true })
    const { onClick, button } = setup()
    const advance = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms)
      })
    await advance(89_000)
    expect(useDisplay.getState().phase).toBe('active')
    await advance(2_000)
    expect(useDisplay.getState().phase).toBe('dimmed')
    // Dimmed: the screen is visible, but the first tap still only wakes it.
    tap(button)
    expect(onClick).not.toHaveBeenCalled()
    await advance(1_000)
    expect(useDisplay.getState().phase).toBe('active')

    await advance(121_000)
    expect(useDisplay.getState().phase).toBe('ambient')
    expect(document.querySelector('.ambient__time')).toHaveTextContent('2:03 PM')
    expect(document.querySelector('.ambient__meta')).toHaveTextContent(/lights? (on|off)/)
    await advance(60_000)
    expect(useDisplay.getState().phase).toBe('asleep')
  })

  it('uses the 30 second battery timer and no ambient clock on battery', async () => {
    usePrefs.setState({ sleepEverywhere: true })
    api.sim.setPower({ provider: 'simulated_battery', source: 'battery', batteryPercent: 60 })
    setup()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(31_000)
    })
    expect(useDisplay.getState().phase).toBe('asleep')
  })

  it('does not sleep on its own when idle sleep is off', async () => {
    setup()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600_000)
    })
    expect(useDisplay.getState().phase).toBe('active')
  })
})

describe('simulated battery', () => {
  let api: SimApi
  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 8, 14, 0), shouldAdvanceTime: false })
    resetStorageForTests()
    useRoom.getState().reset()
    useNotices.setState({ items: [] })
    useDisplay.setState({ phase: 'active', waking: false, forcedSleep: false, wakePoint: null })
    api = new SimApi({ persist: false, timers: false, seed: 5 })
    setApi(api)
    await useRoom.getState().connect(api)
  })
  afterEach(() => {
    vi.useRealTimers()
    setApi(null)
  })

  const power = (patch: Parameters<SimApi['sim']['setPower']>[0]) =>
    act(() => api.sim.setPower(patch))

  it('shows nothing on wall power without a battery', () => {
    render(
      <>
        <BatteryWatcher />
        <Toaster />
      </>,
    )
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('announces battery, low battery and wall power once each', async () => {
    render(
      <>
        <BatteryWatcher />
        <Toaster />
      </>,
    )
    await power({ provider: 'simulated_battery', source: 'wall', batteryPercent: 50 })
    await power({ source: 'battery' })
    expect(screen.getByText(/Running on battery · 50 %/)).toBeInTheDocument()
    await power({ batteryPercent: 19 })
    expect(screen.getByText(/Battery low · 19 %/)).toBeInTheDocument()
    await power({ source: 'wall' })
    expect(screen.getByText(/Wall power restored · charging · 19 %/)).toBeInTheDocument()
  })

  it('counts down at critical battery; wall power cancels it', async () => {
    render(<BatteryWatcher />)
    await power({ provider: 'simulated_battery', source: 'battery', batteryPercent: 4 })
    const dialog = screen.getByRole('alertdialog', { name: 'Battery critical' })
    expect(dialog).toHaveTextContent('shuts down safely in 60 s')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000)
    })
    expect(dialog).toHaveTextContent('in 50 s')
    await power({ source: 'wall' })
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('shuts down (simulated) when the countdown ends, even when hidden', async () => {
    render(<BatteryWatcher />)
    await power({ provider: 'simulated_battery', source: 'battery', batteryPercent: 3 })
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(screen.getByRole('alertdialog', { name: 'Shut down (simulated)' })).toHaveTextContent(
      'Nothing was powered off',
    )
    const log = await api.getLog(5)
    expect(log[0]?.message).toMatch(/Safe shutdown at critical battery \(simulated/)
  })
})
