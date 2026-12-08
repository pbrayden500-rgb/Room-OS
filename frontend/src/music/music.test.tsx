import { act, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster } from '../components/Toaster'
import { resetStorageForTests } from '../lib/storage'
import { MusicScreen } from '../screens/MusicScreen'
import { DEVICES } from '../sim/profiles'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { useNotices } from '../state/notices'
import { DEFAULT_PREFS, usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import {
  canJoin,
  flashesPerSecond,
  frameFor,
  simLevel,
  slowEffectFor,
  STROBE_MAX_HZ,
  supportOf,
} from './musicModel'
import { MusicEngine, useMusic } from './useMusic'

const dev = (id: string) => DEVICES.find((d) => d.id === id)!

describe('music model', () => {
  it('is honest about what each light can do', () => {
    expect(supportOf(dev('L-03')).level).toBe('beat')
    expect(supportOf(dev('L-01')).level).toBe('slow')
    expect(supportOf(dev('L-04')).level).toBe('none')
    expect(slowEffectFor(dev('L-01'), 'pulse')).toBe('fade')
    expect(slowEffectFor(dev('L-01'), 'cycle')).toBe('smooth')
    expect(canJoin(dev('L-04'), 'pulse').ok).toBe(false)
    // Infrared strobe speed is unknown, so infrared lights never strobe.
    expect(canJoin(dev('L-01'), 'strobe')).toEqual({
      ok: false,
      why: 'Not used with Strobe: its own flash speed is unknown',
    })
    expect(canJoin(dev('L-03'), 'strobe').ok).toBe(true)
  })

  it('never strobes more than three times a second', () => {
    for (const sensitivity of [0, 60, 100]) {
      const samples: number[] = []
      for (let t = 0; t < 10_000; t += 5)
        samples.push(frameFor('strobe', t, sensitivity).brightness)
      // Every one-second window, not just the average.
      for (let start = 0; start + 200 <= samples.length; start += 20) {
        const window = samples.slice(start, start + 200)
        expect(flashesPerSecond(window, 1000)).toBeLessThanOrEqual(STROBE_MAX_HZ)
      }
    }
  })

  it('keeps the simulated signal between 0 and 1', () => {
    for (let t = 0; t < 5000; t += 37) {
      const v = simLevel(t)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
  })
})

describe('music screen', () => {
  let api: SimApi

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 7, 21, 0), shouldAdvanceTime: true })
    resetStorageForTests()
    usePrefs.setState({ ...DEFAULT_PREFS })
    useRoom.getState().reset()
    useMusic.getState().reset()
    useNotices.setState({ items: [] })
    api = new SimApi({ persist: false, timers: false, seed: 5 })
    setApi(api)
    await useRoom.getState().connect(api)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    setApi(null)
  })

  const renderScreen = (reduced = false) => {
    const router = createMemoryRouter(
      [
        {
          path: '/music',
          element: (
            <>
              <MusicScreen />
              <MusicEngine reducedMotion={reduced} />
              <Toaster />
            </>
          ),
        },
      ],
      { initialEntries: ['/music'] },
    )
    render(<RouterProvider router={router} />)
  }
  const flush = (ms = 20) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms)
    })

  it('says it is simulated and shows each light’s support', () => {
    renderScreen()
    expect(screen.getByText(/No audio is captured/)).toBeInTheDocument()
    expect(screen.getAllByText('Not supported')).toHaveLength(4)
    expect(screen.getByText('Follows the beat')).toBeInTheDocument()
    expect(screen.getAllByText('Slow changes only')).toHaveLength(2)
    expect(screen.queryByRole('switch', { name: 'Include Central ceiling 1' })).toBeNull()
  })

  it('starts on the included lights and restores them on stop', async () => {
    renderScreen()
    const sent = vi.spyOn(api, 'sendCommand')
    const before = structuredClone(useRoom.getState().states['L-03']!)
    fireEvent.click(screen.getByRole('switch', { name: 'Include Accent A' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    await flush()
    expect(sent.mock.calls.map((c) => c[0].deviceId).sort()).toEqual(['L-01', 'L-03'])
    expect(sent.mock.calls.find((c) => c[0].deviceId === 'L-01')![0].patch).toEqual({
      effect: 'fade',
    })
    expect(sent.mock.calls.every((c) => c[0].source === 'music')).toBe(true)
    expect(
      screen.getByText(/Music sync started on 2 lights \(simulated signal\)/),
    ).toBeInTheDocument()
    // The engine updates beat lights once a second.
    sent.mockClear()
    await flush(1100)
    expect(sent.mock.calls.map((c) => c[0].deviceId)).toEqual(['L-03'])
    // Music updates are not listed in the activity feed.
    expect(
      useRoom
        .getState()
        .activity.some((a) => a.event.type === 'command' && a.event.result.source === 'music'),
    ).toBe(false)
    sent.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await flush()
    const restore = sent.mock.calls.find((c) => c[0].deviceId === 'L-03')![0].patch
    expect(restore.power).toBe(before.power ?? undefined)
    expect(useMusic.getState().running).toBe(false)
  })

  it('turns Strobe off while motion is reduced', async () => {
    useMusic.getState().setEffect('strobe')
    renderScreen(true)
    await flush()
    expect(useMusic.getState().effect).toBe('pulse')
    usePrefs.setState({ motion: 'reduced' })
    await flush()
    expect(screen.getByRole('button', { name: 'Strobe' })).toBeDisabled()
    expect(screen.getByText(/Strobe is off while motion is reduced/)).toBeInTheDocument()
  })

  it('never previews the strobe on screen', () => {
    useMusic.getState().setEffect('strobe')
    renderScreen()
    expect(screen.getByText(/Strobe is not shown on screen/)).toBeInTheDocument()
    expect(document.querySelector('.music-preview__swatch')).toBeNull()
  })
})
