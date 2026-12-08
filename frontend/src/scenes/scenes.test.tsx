import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfirmHost } from '../components/ConfirmHost'
import { Toaster } from '../components/Toaster'
import { greetingFor } from '../home/Greeting'
import { nextRoutine } from '../home/HomeWidget'
import { resetStorageForTests } from '../lib/storage'
import { HomeScreen } from '../screens/HomeScreen'
import { SceneEditorScreen } from '../screens/SceneEditorScreen'
import { ScenesScreen } from '../screens/ScenesScreen'
import { DEFAULT_ROUTINES, DEFAULT_SCENES } from '../sim/defaults'
import { SimApi } from '../sim/SimApi'
import { activationText } from '../state/actions'
import { setApi } from '../state/api'
import { useNotices } from '../state/notices'
import { DEFAULT_PREFS, usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'
import { pickHomeScenes } from './useScenes'

let api: SimApi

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
    right: 900,
    bottom: 600,
    width: 900,
    height: 600,
    toJSON: () => ({}),
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  setApi(null)
})

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <HomeScreen /> },
      { path: '/scenes', element: <ScenesScreen /> },
      { path: '/scenes/:id', element: <SceneEditorScreen /> },
      { path: '/assistant', element: <p>Assistant screen</p> },
      { path: '/devices', element: <p>Devices screen</p> },
    ],
    { initialEntries: [path] },
  )
  render(
    <>
      <RouterProvider router={router} />
      <ConfirmHost />
      <Toaster />
    </>,
  )
  return router
}

const flush = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(10)
  })

describe('scene library', () => {
  it('runs a scene at once and offers Undo', async () => {
    renderAt('/scenes')
    const run = vi.spyOn(api, 'activateScene')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Run Morning/ }))
    })
    expect(run).toHaveBeenCalledWith('scene-morning', 'panel')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByText('Morning: sent to 4')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  })

  it('reports lights a scene could not reach', async () => {
    renderAt('/scenes')
    // Accent B is a toggle remote in an unknown state: Gaming cannot switch it on safely.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Run Gaming/ }))
    })
    expect(screen.getByText(/^Gaming: sent to 6 · 1 not sent\./)).toBeInTheDocument()
  })

  it('marks favourites and filters by them', async () => {
    renderAt('/scenes')
    const star = screen.getByRole('button', { name: 'Favourite: Morning' })
    expect(star).toHaveAttribute('aria-pressed', 'true')
    await act(async () => {
      fireEvent.click(star)
    })
    expect(useRoom.getState().scenes.find((s) => s.id === 'scene-morning')?.favorite).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Favourites' }))
    expect(screen.queryByRole('button', { name: /^Run Morning/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Mine' }))
    expect(screen.getByText('No scenes of your own yet')).toBeInTheDocument()
  })
})

describe('scene editor', () => {
  it('captures the room, refuses a duplicate name, then saves', async () => {
    const router = renderAt('/scenes/new?capture=1')
    // Accent B's state is unknown, so it is not captured.
    expect(
      screen.getByText(/Not captured \(state unknown or offline\): Accent B/),
    ).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Include Accent B' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(screen.getByRole('switch', { name: 'Include Bed strip' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'study' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save scene' }))
    })
    expect(screen.getByRole('alert')).toHaveTextContent('A scene called “study” already exists.')
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Evening' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save scene' }))
    })
    await flush()
    const saved = useRoom.getState().scenes.find((s) => s.name === 'Evening')!
    expect(saved.actions.map((a) => a.deviceId)).not.toContain('L-02')
    expect(saved.builtIn).toBe(false)
    expect(router.state.location.pathname).toBe('/scenes')
  })

  it('edits one light with only the controls it supports, and previews without sending', async () => {
    renderAt('/scenes/scene-study')
    const send = vi.spyOn(api, 'sendCommand')
    // Central ceiling 1 is selected: an RF light with a stepper and white presets.
    const group = screen.getByRole('group', { name: 'Brightness' })
    fireEvent.click(within(group).getByRole('button', { name: 'Brightness down' }))
    expect(screen.getByText('On · 70% · 4000 K')).toBeInTheDocument()
    expect(screen.queryByRole('slider', { name: 'Colour' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Scene preview' })).toBeInTheDocument()
    expect(send).not.toHaveBeenCalled()
  })

  it('asks before discarding changes', async () => {
    const router = renderAt('/scenes/scene-study')
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Study late' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    })
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent('Discard changes to this scene?')
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' }))
    })
    expect(router.state.location.pathname).toBe('/scenes/scene-study')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    })
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Discard' }),
      )
    })
    expect(router.state.location.pathname).toBe('/scenes')
    expect(useRoom.getState().scenes.find((s) => s.id === 'scene-study')?.name).toBe('Study')
  })

  it('deletes a scene after confirmation', async () => {
    const router = renderAt('/scenes/scene-movie')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    })
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete scene' }),
      )
    })
    await flush()
    expect(useRoom.getState().scenes.some((s) => s.id === 'scene-movie')).toBe(false)
    expect(router.state.location.pathname).toBe('/scenes')
  })
})

describe('home', () => {
  it('shows a greeting, four scenes, the next routine and master power', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Good evening.')
    const scenes = screen.getByRole('region', { name: 'Scenes' })
    expect(within(scenes).getAllByRole('button', { name: /^Run / })).toHaveLength(4)
    expect(screen.getByRole('button', { name: /Next routine.*Lights out/ })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'All lights' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Room view' })).toBeInTheDocument()
  })

  it('the assistant shortcut opens the assistant', async () => {
    const router = renderAt('/')
    fireEvent.click(screen.getByRole('button', { name: 'Ask ROOM OS (assistant)' }))
    await flush()
    expect(router.state.location.pathname).toBe('/assistant')
  })

  it('says when timed routines are paused because the clock is not set', () => {
    useRoom.setState((s) => ({
      system: s.system && { ...s.system, clock: { ...s.system.clock, trusted: false } },
    }))
    renderAt('/')
    expect(screen.getByRole('button', { name: /clock not set/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Bedroom')
  })
})

describe('helpers', () => {
  it('greets by time of day', () => {
    expect([6, 13, 19, 23, 3].map(greetingFor)).toEqual([
      'Good morning.',
      'Good afternoon.',
      'Good evening.',
      'Good night.',
      'Good night.',
    ])
  })

  it('finds the next routine', () => {
    const now = new Date(2026, 11, 7, 21, 0).getTime() // Monday 21:00
    const next = nextRoutine(DEFAULT_ROUTINES, now, { sunrise: '07:15', sunset: '17:20' })
    expect(next?.routine.id).toBe('routine-lights-out')
    expect(new Date(next!.at).getHours()).toBe(23)
  })

  it('puts chosen scenes first, else favourites', () => {
    expect(pickHomeScenes(DEFAULT_SCENES, ['scene-sleep', 'gone'], 4).map((s) => s.id)).toEqual([
      'scene-sleep',
    ])
    expect(pickHomeScenes(DEFAULT_SCENES, [], 4)).toHaveLength(4)
  })

  it('words partial activations honestly', () => {
    expect(
      activationText('Movie', [
        { deviceId: 'L-03', outcome: 'sent', reason: null },
        { deviceId: 'L-02', outcome: 'failed', reason: 'Accent B: state unknown.' },
      ]),
    ).toEqual({ tone: 'warn', text: 'Movie: sent to 1 · 1 not sent. Accent B: state unknown.' })
  })
})
