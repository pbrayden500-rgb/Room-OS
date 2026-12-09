import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LayoutContext } from '../app/LayoutContext'
import type { LayoutInfo } from '../app/layout'
import { routes } from '../app/router'
import { ConfirmHost } from '../components/ConfirmHost'
import { Toaster } from '../components/Toaster'
import { resetStorageForTests } from '../lib/storage'
import { useDisplay } from '../power/useDisplay'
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
  useDisplay.setState({ phase: 'active', waking: false, forcedSleep: false })
  api = new SimApi({ persist: false, timers: false, seed: 5 })
  setApi(api)
  await useRoom.getState().connect(api)
})

afterEach(() => {
  vi.restoreAllMocks()
  setApi(null)
})

const PANEL: LayoutInfo = { mode: 'panel', orientation: 'landscape', compact: false }
const PHONE: LayoutInfo = { mode: 'phone', orientation: 'portrait', compact: false }

function renderAt(path = '/settings', layout = PANEL) {
  const router = createMemoryRouter(
    [
      { path: '/settings', element: <SettingsScreen /> },
      { path: '*', element: <p>Elsewhere</p> },
    ],
    { initialEntries: [path] },
  )
  render(
    <LayoutContext.Provider value={layout}>
      <RouterProvider router={router} />
      <ConfirmHost />
      <Toaster />
    </LayoutContext.Provider>,
  )
  return router
}

const tab = (name: string) =>
  within(screen.getByRole('group', { name: 'Settings section' })).getByRole('button', { name })

describe('Settings', () => {
  it('opens without a PIN on the panel and on phones', () => {
    renderAt('/settings', PANEL)
    expect(screen.getByRole('heading', { name: 'Display and sleep' })).toBeInTheDocument()
    expect(screen.queryByText(/locked|Owner PIN|Unlock/i)).toBeNull()
  })

  it('opens without a PIN on a phone too', () => {
    renderAt('/settings', PHONE)
    expect(screen.getByRole('heading', { name: 'Display and sleep' })).toBeInTheDocument()
  })

  it('saves display and sleep settings for the room', async () => {
    renderAt()
    const save = vi.spyOn(api, 'saveSettings')
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('group', { name: 'Sleep after on wall power' })).getByRole(
          'button',
          { name: '5 min' },
        ),
      )
    })
    expect(save).toHaveBeenCalledTimes(1)
    expect(useRoom.getState().settings?.display.sleepAfterWallSec).toBe(300)
    await act(async () => {
      fireEvent.click(screen.getByRole('switch', { name: 'Ambient clock' }))
    })
    expect(useRoom.getState().settings?.display.ambientClock).toBe(false)
    expect(screen.queryByRole('group', { name: 'Ambient clock duration' })).toBeNull()
  })

  it('saves units for the whole room through the API', async () => {
    const save = vi.spyOn(api, 'saveSettings')
    renderAt()
    const unit = () => within(screen.getByRole('group', { name: 'Temperature unit' }))
    await act(async () => {
      fireEvent.click(unit().getByRole('button', { name: '°C' }))
    })
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ units: expect.objectContaining({ temperature: 'C' }) }),
    )
    expect(useRoom.getState().settings?.units.temperature).toBe('C')
    expect(unit().getByRole('button', { name: '°C' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('Sleep now puts the screen to sleep', () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Sleep now' }))
    expect(useDisplay.getState().phase).toBe('asleep')
  })

  it('offers no PIN, restart, shutdown, update, restore, reset or battery controls', () => {
    renderAt()
    for (const name of [
      /Change PIN/,
      /Restart ROOM OS/,
      /Shut down/,
      /Check for updates/,
      /Restore/,
      /Reset everything/,
      /Set time/,
    ])
      expect(screen.queryByRole('button', { name })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Sleep after on battery' })).toBeNull()
    expect(screen.getByText(/Deferred until after review/)).toBeInTheDocument()
  })

  it('switches between General, Appearance and Diagnostics in place', () => {
    const router = renderAt()
    fireEvent.click(tab('Appearance'))
    expect(router.state.location.search).toBe('?tab=appearance')
    expect(screen.getByRole('radiogroup', { name: 'Accent colour' })).toBeInTheDocument()
    fireEvent.click(tab('Diagnostics'))
    expect(screen.getByRole('region', { name: 'Adapters and hubs' })).toBeInTheDocument()
    fireEvent.click(tab('General'))
    expect(router.state.location.search).toBe('')
    expect(screen.getByRole('heading', { name: 'Display and sleep' })).toBeInTheDocument()
  })
})

describe('old addresses', () => {
  it.each([
    ['/more', '/settings', ''],
    ['/customize', '/settings', '?tab=appearance'],
    ['/diagnostics', '/settings', '?tab=diagnostics'],
    ['/setup', '/', ''],
  ])('%s leads to %s%s', async (from, path, search) => {
    const router = createMemoryRouter(routes, { initialEntries: [from] })
    render(<RouterProvider router={router} />)
    await act(async () => {})
    expect(router.state.location.pathname).toBe(path)
    expect(router.state.location.search).toBe(search)
  })
})
