import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppShell } from '../app/AppShell'
import { OnScreenKeyboard } from '../components/OnScreenKeyboard'
import { PinHost } from '../components/PinHost'
import { resetStorageForTests } from '../lib/storage'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { useNotices } from '../state/notices'
import { useOwner } from '../state/owner'
import { DEFAULT_PREFS, usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'
import { DiagnosticsScreen } from './DiagnosticsScreen'
import { SetupScreen } from './SetupScreen'

let api: SimApi

beforeEach(async () => {
  resetStorageForTests()
  usePrefs.setState({ ...DEFAULT_PREFS })
  useRoom.getState().reset()
  useUi.setState({ sheet: null, confirm: null })
  useNotices.setState({ items: [] })
  useOwner.getState().lock()
  useOwner.setState({ request: null })
  api = new SimApi({ persist: false, timers: false, seed: 5 })
  setApi(api)
  await useRoom.getState().connect(api)
})

afterEach(() => {
  vi.restoreAllMocks()
  setApi(null)
})

function renderApp(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/setup', element: <SetupScreen /> },
      {
        path: '/',
        element: <AppShell />,
        children: [
          { index: true, element: <p>Home screen</p> },
          { path: 'diagnostics', element: <DiagnosticsScreen /> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(
    <>
      <RouterProvider router={router} />
      <PinHost />
    </>,
  )
  return router
}

const pad = () => within(screen.getByRole('group', { name: 'Number pad' }))
async function enterPin(pin: string, confirm: string) {
  for (const d of pin) fireEvent.click(pad().getByRole('button', { name: d }))
  await act(async () => {
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: confirm }))
  })
}

describe('first-run setup', () => {
  it('opens before anything else until setup is complete', () => {
    const router = renderApp('/')
    expect(router.state.location.pathname).toBe('/setup')
    expect(screen.getByRole('heading', { name: 'Welcome to ROOM OS' })).toBeInTheDocument()
  })

  it('walks through room, PIN and preferences, then saves and goes Home', async () => {
    const complete = vi.spyOn(api, 'completeSetup')
    const router = renderApp('/setup')
    fireEvent.click(screen.getByRole('button', { name: 'Start in simulation' }))
    const name = screen.getByLabelText('Room name')
    fireEvent.change(name, { target: { value: 'Studio' } })
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Choose PIN' }))
    await enterPin('2468', 'Next')
    await enterPin('2468', 'Use this PIN')
    expect(screen.getByText('Chosen. It is never shown again.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Temperature unit' })).getByRole('button', {
        name: '°F',
      }),
    )
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Screen sleeps after' })).getByRole('button', {
        name: '5 min',
      }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getAllByText('Simulated', { selector: '.tag' })).toHaveLength(7)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('Placeholder art')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('7 simulated · 0 real')).toBeInTheDocument()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Finish setup' }))
    })
    expect(complete).toHaveBeenCalledWith(
      expect.objectContaining({
        homeName: 'Studio',
        pin: '2468',
        temperatureUnit: 'F',
        sleepAfterWallSec: 300,
      }),
    )
    expect(router.state.location.pathname).toBe('/')
    expect(useRoom.getState().settings?.homeName).toBe('Studio')
    expect(await api.verifyPin('2468')).toBe(true)
  })

  it('offers the demo setup as a shortcut in the simulation', async () => {
    const router = renderApp('/setup')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Skip with the demo setup/ }))
    })
    expect(router.state.location.pathname).toBe('/')
  })
})

describe('diagnostics', () => {
  beforeEach(() => api.sim.completeDemoSetup())

  it('labels hubs and lights as simulated and shows no invented Pi readings', async () => {
    renderApp('/diagnostics')
    await act(async () => {})
    const hubs = screen.getByRole('region', { name: 'Adapters and hubs' })
    expect(within(hubs).getAllByText('Simulated')).toHaveLength(3)
    expect(screen.getByText(/The browser prototype has no such values/)).toBeInTheDocument()
    expect(screen.queryByText(/°C.*CPU|CPU.*%/)).toBeNull()
    expect(screen.getByRole('list', { name: 'Recent activity' })).toBeInTheDocument()
  })

  it('simulator controls take a hub offline and lose the clock', async () => {
    renderApp('/diagnostics')
    await act(async () => {})
    fireEvent.click(screen.getByRole('switch', { name: 'RF bridge (provisional) online' }))
    const hubs = screen.getByRole('region', { name: 'Adapters and hubs' })
    expect(within(hubs).getByText('Offline')).toBeInTheDocument()
    const lights = screen.getByRole('region', { name: 'Lights' })
    expect(within(lights).getAllByText('Offline')).toHaveLength(4)

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Simulated clock' })).getByRole('button', {
        name: 'Lost',
      }),
    )
    expect(screen.getByText('Not set: time-based routines paused')).toBeInTheDocument()
  })

  it('a light can be made offline and the simulated battery switched on', async () => {
    renderApp('/diagnostics')
    await act(async () => {})
    const offline = screen.getAllByRole('button', { name: 'Offline' })[0]!
    fireEvent.click(offline)
    expect(offline).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('group', { name: 'Power source' })).toBeNull()
    fireEvent.click(screen.getByRole('switch', { name: 'Simulated battery' }))
    expect(screen.getByRole('group', { name: 'Power source' })).toBeInTheDocument()
  })
})

describe('on-screen keyboard', () => {
  function Form({ onDone }: { onDone: (v: string) => void }) {
    const [v, setV] = useState('Be')
    return (
      <>
        <label>
          Name
          <input
            value={v}
            maxLength={6}
            onChange={(e) => setV(e.target.value)}
            onBlur={() => onDone(v)}
          />
        </label>
        <OnScreenKeyboard enabled />
      </>
    )
  }

  it('types into the focused field and closes with Done', () => {
    const onDone = vi.fn()
    render(<Form onDone={onDone} />)
    expect(screen.queryByRole('group', { name: 'On-screen keyboard' })).toBeNull()
    const input = screen.getByLabelText('Name') as HTMLInputElement
    act(() => input.focus())
    input.setSelectionRange(2, 2)
    const osk = within(screen.getByRole('group', { name: 'On-screen keyboard' }))
    for (const k of ['d', 'r', 'o', 'o', 'm']) fireEvent.click(osk.getByRole('button', { name: k }))
    // maxLength 6 is respected.
    expect(input.value).toBe('Bedroo')
    fireEvent.click(osk.getByRole('button', { name: 'Delete' }))
    expect(input.value).toBe('Bedro')
    expect(input).toHaveAttribute('inputmode', 'none')
    expect(document.activeElement).toBe(input)
    act(() => fireEvent.click(osk.getByRole('button', { name: 'Done' })))
    expect(onDone).toHaveBeenCalledWith('Bedro')
  })

  it('is not shown outside the kiosk', () => {
    render(
      <>
        <input aria-label="Field" />
        <OnScreenKeyboard enabled={false} />
      </>,
    )
    act(() => (screen.getByLabelText('Field') as HTMLInputElement).focus())
    expect(screen.queryByRole('group', { name: 'On-screen keyboard' })).toBeNull()
  })
})
