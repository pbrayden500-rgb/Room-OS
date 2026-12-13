import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nearestValue } from '../components/controls/FillSlider'
import type { DeviceState } from '../contracts/schemas'
import { THROTTLE_MS } from '../devices/usePatchSender'
import { resetStorageForTests } from '../lib/storage'
import { HomeScreen } from '../screens/HomeScreen'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { useNotices } from '../state/notices'
import { DEFAULT_PREFS, usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'

let api: SimApi

/** Every element measures as a 200 × 40 box at the origin, so x maps to a value. */
const TRACK_W = 200

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 7, 21, 0), shouldAdvanceTime: true })
  resetStorageForTests()
  usePrefs.setState({ ...DEFAULT_PREFS })
  useRoom.getState().reset()
  useUi.setState({ sheet: null, confirm: null })
  useNotices.setState({ items: [] })
  api = new SimApi({ persist: false, timers: false, seed: 5 })
  setApi(api)
  await useRoom.getState().connect(api)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: TRACK_W,
    bottom: 40,
    width: TRACK_W,
    height: 40,
    toJSON: () => ({}),
  })
  HTMLElement.prototype.setPointerCapture = () => {}
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  setApi(null)
})

function patchState(id: string, patch: Partial<DeviceState>) {
  useRoom.setState((s) => ({ states: { ...s.states, [id]: { ...s.states[id]!, ...patch } } }))
}

function renderHome() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <HomeScreen /> },
      { path: '*', element: <p>Elsewhere</p> },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
}

const row = (id: string) => document.querySelector<HTMLElement>(`.lc-row[data-device="${id}"]`)!
const slider = (name: string) => screen.getByRole('slider', { name: `${name} brightness` })
/** The x position for a value on a min…max track. */
const xFor = (v: number, min: number, max: number) => ((v - min) / (max - min)) * TRACK_W

describe('Home', () => {
  it('shows the room, master power and the lights, and no scenes, routine or activity', () => {
    renderHome()
    expect(screen.getByRole('region', { name: 'Room view' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'All lights' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('list', { name: 'Lights' })).getAllByRole('listitem'),
    ).toHaveLength(9)
    expect(screen.queryByRole('region', { name: 'Scenes' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Run / })).toBeNull()
    expect(
      screen.queryByText(/Next routine|Latest activity|Good (morning|afternoon|evening|night)/),
    ).toBeNull()
  })

  it('gives every dimmable light a slider with its percentage, including the ceiling lights', () => {
    renderHome()
    const devices = useRoom.getState().devices
    for (const d of devices) {
      if (!d.capabilities.brightness) continue
      const s = slider(d.name)
      expect(s).toHaveAttribute('aria-valuemin', String(d.capabilities.brightness.min))
      expect(s).toHaveAttribute('aria-valuemax', String(d.capabilities.brightness.max))
    }
    act(() => patchState('L04', { power: true, brightness: 70, confidence: 'assumed' }))
    expect(slider('Middle ceiling light')).toHaveAttribute('aria-valuetext', '70%')
    expect(within(row('L04')).getByText('70%')).toBeInTheDocument()
  })

  it('snaps a stepped light to its supported levels and sends once, on release', () => {
    patchState('L04', { power: true, brightness: 50, confidence: 'assumed' })
    renderHome()
    const send = vi.spyOn(api, 'sendCommand')
    const s = slider('Middle ceiling light') // RF: 10 levels from 10 to 100
    fireEvent.pointerDown(s, { pointerId: 1, clientX: xFor(63, 10, 100) })
    fireEvent.pointerMove(s, { pointerId: 1, clientX: xFor(66, 10, 100) })
    fireEvent.pointerMove(s, { pointerId: 1, clientX: xFor(84, 10, 100) })
    expect(send).not.toHaveBeenCalled()
    expect(s).toHaveAttribute('aria-valuenow', '80')
    fireEvent.pointerUp(s, { pointerId: 1 })
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith({
      deviceId: 'L04',
      patch: { brightness: 80 },
      source: 'panel',
    })
  })

  it('throttles the continuous Bluetooth strip while dragging and always sends the final value', () => {
    patchState('L06', { power: true, brightness: 50, confidence: 'confirmed' })
    renderHome()
    const send = vi.spyOn(api, 'sendCommand')
    const s = slider('Under-bed LED strip') // continuous 1–100
    fireEvent.pointerDown(s, { pointerId: 1, clientX: xFor(20, 1, 100) })
    for (const v of [25, 30, 35, 40, 45])
      fireEvent.pointerMove(s, { pointerId: 1, clientX: xFor(v, 1, 100) })
    // The first value goes at once; the rest wait for the throttle window.
    expect(send).toHaveBeenCalledTimes(1)
    act(() => {
      vi.advanceTimersByTime(THROTTLE_MS)
    })
    expect(send).toHaveBeenCalledTimes(2)
    fireEvent.pointerMove(s, { pointerId: 1, clientX: xFor(61, 1, 100) })
    fireEvent.pointerUp(s, { pointerId: 1 })
    expect(send.mock.calls.at(-1)![0]).toEqual({
      deviceId: 'L06',
      patch: { brightness: 61 },
      source: 'panel',
    })
    expect(send.mock.calls.length).toBeLessThanOrEqual(3)
  })

  it('sends nothing when an on light is released at its current level', () => {
    patchState('L04', { power: true, brightness: 50, confidence: 'assumed' })
    renderHome()
    const send = vi.spyOn(api, 'sendCommand')
    const s = slider('Middle ceiling light')
    fireEvent.pointerDown(s, { pointerId: 1, clientX: xFor(50, 10, 100) })
    fireEvent.pointerUp(s, { pointerId: 1 })
    expect(send).not.toHaveBeenCalled()
  })

  it('turns an off light on at the level chosen on its slider', () => {
    patchState('L04', { power: false, brightness: 50, confidence: 'assumed' })
    renderHome()
    const send = vi.spyOn(api, 'sendCommand')
    const s = slider('Middle ceiling light')
    expect(s).toHaveAttribute('aria-valuetext', '50% (not in use)')
    fireEvent.pointerDown(s, { pointerId: 1, clientX: xFor(50, 10, 100) })
    fireEvent.pointerUp(s, { pointerId: 1 })
    expect(send).toHaveBeenCalledWith({
      deviceId: 'L04',
      patch: { brightness: 50 },
      source: 'panel',
    })
  })

  it('never guesses: an unknown toggle remote has no number and cannot be dragged', () => {
    patchState('L07', { power: null, brightness: null, confidence: 'unknown' })
    renderHome()
    const send = vi.spyOn(api, 'sendCommand')
    const s = slider('Right poster light')
    expect(s).toHaveAttribute('aria-disabled', 'true')
    expect(s).toHaveAttribute('aria-valuetext', 'Unknown')
    expect(s).not.toHaveAttribute('aria-valuenow')
    expect(within(row('L07')).getByText('Unknown')).toBeInTheDocument()
    fireEvent.pointerDown(s, { pointerId: 1, clientX: 150 })
    fireEvent.pointerUp(s, { pointerId: 1 })
    fireEvent.keyDown(s, { key: 'ArrowRight' })
    expect(send).not.toHaveBeenCalled()
  })

  it('marks offline lights and disables their slider', () => {
    patchState('L02', { online: false })
    renderHome()
    expect(within(row('L02')).getByText('Offline')).toBeInTheDocument()
    expect(slider('Suspended desk light')).toHaveAttribute('aria-disabled', 'true')
  })

  it('opens a light’s full controls from its name', () => {
    renderHome()
    fireEvent.click(screen.getByRole('button', { name: /^Under-bed LED strip.*More controls$/ }))
    expect(useUi.getState().sheet).toEqual({ kind: 'device', id: 'L06' })
  })

  it('labels the simulation and explains assumed state in one footnote', () => {
    renderHome()
    const foot = document.querySelector('.lc__foot')!
    expect(foot).toHaveTextContent('SIM')
    expect(foot).toHaveTextContent('All simulated · IR/RF state assumed')
    expect(screen.queryAllByText('Assumed')).toHaveLength(0)
  })
})

describe('slider snapping', () => {
  it('picks the nearest supported level', () => {
    const levels = [20, 40, 60, 80, 100]
    expect([0, 29, 31, 69, 71, 99, 140].map((v) => nearestValue(levels, v))).toEqual([
      20, 20, 40, 60, 80, 100, 100,
    ])
  })
})
