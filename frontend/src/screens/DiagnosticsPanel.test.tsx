import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppShell } from '../app/AppShell'
import { OnScreenKeyboard } from '../components/OnScreenKeyboard'
import { resetStorageForTests } from '../lib/storage'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { useNotices } from '../state/notices'
import { DEFAULT_PREFS, usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'
import { SettingsScreen } from './SettingsScreen'

let api: SimApi

beforeEach(async () => {
  resetStorageForTests()
  usePrefs.setState({ ...DEFAULT_PREFS })
  useRoom.getState().reset()
  useUi.setState({ sheet: null, confirm: null })
  useNotices.setState({ items: [] })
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
      {
        path: '/',
        element: <AppShell />,
        children: [
          { index: true, element: <p>Home screen</p> },
          { path: 'settings', element: <SettingsScreen /> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('no first-run setup', () => {
  it('opens Home straight away, without setup, PIN or sign-in', () => {
    expect(useRoom.getState().system?.setupComplete).toBe(false)
    const router = renderApp('/')
    expect(router.state.location.pathname).toBe('/')
    expect(screen.getByText('Home screen')).toBeInTheDocument()
    expect(screen.queryByText(/Welcome to ROOM OS|PIN/)).toBeNull()
  })
})

describe('diagnostics (Settings › Diagnostics)', () => {
  it('labels hubs and lights as simulated and shows no invented Pi readings', async () => {
    renderApp('/settings?tab=diagnostics')
    await act(async () => {})
    const hubs = screen.getByRole('region', { name: 'Adapters and hubs' })
    expect(within(hubs).getAllByText('Simulated')).toHaveLength(3)
    expect(screen.getByText(/The browser prototype has no such values/)).toBeInTheDocument()
    expect(screen.queryByText(/°C.*CPU|CPU.*%/)).toBeNull()
    expect(screen.getByRole('list', { name: 'Recent activity' })).toBeInTheDocument()
  })

  it('simulator controls take a hub offline and lose the clock', async () => {
    renderApp('/settings?tab=diagnostics')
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

  it('a light can be made offline; battery controls are deferred', async () => {
    renderApp('/settings?tab=diagnostics')
    await act(async () => {})
    const offline = screen.getAllByRole('button', { name: 'Offline' })[0]!
    fireEvent.click(offline)
    expect(offline).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('switch', { name: 'Simulated battery' })).toBeNull()
    expect(screen.queryByText(/battery/i)).toBeNull()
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
