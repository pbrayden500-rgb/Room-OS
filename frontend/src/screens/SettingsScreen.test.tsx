import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LayoutContext } from '../app/LayoutContext'
import type { LayoutInfo } from '../app/layout'
import { ConfirmHost } from '../components/ConfirmHost'
import { PinHost } from '../components/PinHost'
import { Toaster } from '../components/Toaster'
import { resetStorageForTests } from '../lib/storage'
import { useDisplay } from '../power/useDisplay'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { useNotices } from '../state/notices'
import { useOwner } from '../state/owner'
import { DEFAULT_PREFS, usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'
import { MoreScreen } from './MoreScreen'
import { SettingsScreen } from './SettingsScreen'

let api: SimApi

beforeEach(async () => {
  resetStorageForTests()
  usePrefs.setState({ ...DEFAULT_PREFS })
  useRoom.getState().reset()
  useUi.setState({ sheet: null, confirm: null })
  useNotices.setState({ items: [] })
  useOwner.getState().lock()
  useOwner.setState({ request: null })
  useDisplay.setState({ phase: 'active', waking: false, forcedSleep: false })
  api = new SimApi({ persist: false, timers: false, seed: 5 })
  api.sim.completeDemoSetup()
  setApi(api)
  await useRoom.getState().connect(api)
})

afterEach(() => {
  vi.restoreAllMocks()
  setApi(null)
})

const PANEL: LayoutInfo = { mode: 'panel', orientation: 'landscape', compact: false }
const PHONE: LayoutInfo = { mode: 'phone', orientation: 'portrait', compact: false }

function renderAt(node: React.ReactNode, layout = PANEL) {
  render(
    <LayoutContext.Provider value={layout}>
      <MemoryRouter>
        {node}
        <PinHost />
        <ConfirmHost />
        <Toaster />
      </MemoryRouter>
    </LayoutContext.Provider>,
  )
}

const pad = () => within(screen.getByRole('group', { name: 'Number pad' }))
async function typePin(pin: string, confirm = 'Unlock') {
  for (const d of pin) fireEvent.click(pad().getByRole('button', { name: d }))
  const dialog = screen.getByRole('dialog')
  await act(async () => {
    fireEvent.click(within(dialog).getByRole('button', { name: confirm }))
  })
}

async function unlock() {
  fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
  await typePin('1234')
}

describe('Settings', () => {
  it('is locked until the owner PIN is entered, and refuses a wrong PIN', async () => {
    renderAt(<SettingsScreen />)
    expect(screen.getByText('Settings are locked')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    expect(screen.getByRole('img', { name: '0 of 8 digits entered' })).toBeInTheDocument()
    await typePin('9999')
    expect(screen.getByRole('alert')).toHaveTextContent('Incorrect PIN.')
    expect(screen.getByRole('img', { name: '0 of 8 digits entered' })).toBeInTheDocument()
    await typePin('1234')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Display and sleep' })).toBeInTheDocument()
  })

  it('locks PIN entry for a minute after five wrong tries', async () => {
    renderAt(<SettingsScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    for (let i = 0; i < 5; i++) await typePin('0000')
    await typePin('1234')
    expect(screen.getByRole('alert')).toHaveTextContent(/Too many attempts/)
    expect(useOwner.getState().pin).toBeNull()
  })

  it('opens without a PIN on the panel when the owner turned that off, never on a phone', async () => {
    const s = useRoom.getState().settings!
    await act(async () => {
      await api.saveSettings({ ...s, pinOnPanel: false })
    })
    renderAt(<SettingsScreen />, PANEL)
    expect(screen.getByRole('heading', { name: 'Display and sleep' })).toBeInTheDocument()
  })

  it('asks for the PIN on a phone even when the panel does not', async () => {
    const s = useRoom.getState().settings!
    await act(async () => {
      await api.saveSettings({ ...s, pinOnPanel: false })
    })
    renderAt(<SettingsScreen />, PHONE)
    expect(screen.getByText('Settings are locked')).toBeInTheDocument()
  })

  it('saves display and sleep settings for the room', async () => {
    renderAt(<SettingsScreen />)
    await unlock()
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

  it('Sleep now puts the screen to sleep', async () => {
    renderAt(<SettingsScreen />)
    await unlock()
    fireEvent.click(screen.getByRole('button', { name: 'Sleep now' }))
    expect(useDisplay.getState().phase).toBe('asleep')
  })

  it('changes the PIN after entering the new one twice', async () => {
    renderAt(<SettingsScreen />)
    await unlock()
    fireEvent.click(screen.getByRole('button', { name: 'Change PIN' }))
    await act(async () => {})
    await typePin('2468', 'Next')
    await typePin('1357', 'Change PIN')
    expect(screen.getByRole('alert')).toHaveTextContent('did not match')
    await typePin('2468', 'Next')
    await typePin('2468', 'Change PIN')
    expect(await api.verifyPin('2468')).toBe(true)
    expect(await api.verifyPin('1234')).toBe(false)
    expect(screen.getByText('Owner PIN changed.')).toBeInTheDocument()
  })

  it('restarts only after confirmation and says it is simulated', async () => {
    renderAt(<SettingsScreen />)
    await unlock()
    const restart = vi.spyOn(api, 'restart')
    fireEvent.click(screen.getByRole('button', { name: 'Restart ROOM OS' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await act(async () => {})
    expect(restart).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Restart ROOM OS' }))
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Restart' }))
    })
    expect(restart).toHaveBeenCalledWith('1234')
    expect(screen.getByText('ROOM OS restarted (simulated).')).toBeInTheDocument()
  })

  it('checks for updates and labels them simulated', async () => {
    renderAt(<SettingsScreen />)
    await unlock()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }))
    })
    expect(screen.getByText(/\(simulated check\)|Simulated update/)).toBeInTheDocument()
  })
})

describe('More', () => {
  it('lists the sections, the connection and the room editor as not available yet', () => {
    renderAt(<MoreScreen />, PHONE)
    expect(screen.getByText('Connected to the simulator')).toBeInTheDocument()
    for (const name of ['Climate', 'Customize', 'Settings', 'Diagnostics'])
      expect(screen.getByRole('link', { name: new RegExp(`^${name}`) })).toBeInTheDocument()
    // Removed features (2026-12-08) leave no entries behind.
    expect(screen.queryByText(/Assistant|Music/)).toBeNull()
    expect(screen.queryByRole('link', { name: /Room editor/ })).toBeNull()
    expect(screen.getByText('Room editor')).toBeInTheDocument()
  })

  it('shows Climate only where it is not a tab, and Sleep now on the panel', () => {
    renderAt(<MoreScreen />, PANEL)
    expect(screen.queryByRole('link', { name: /^Climate/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Sleep now' }))
    expect(useDisplay.getState().phase).toBe('asleep')
  })
})
