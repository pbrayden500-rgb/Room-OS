import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Viewport } from '../app/Viewport'
import { ConfirmHost } from '../components/ConfirmHost'
import { Toaster } from '../components/Toaster'
import { resetStorageForTests } from '../lib/storage'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { useNotices } from '../state/notices'
import { DEFAULT_PREFS, usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'
import { AppearancePanel } from './AppearancePanel'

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
  setApi(null)
})

function renderScreen() {
  render(
    <Viewport>
      <AppearancePanel />
      <ConfirmHost />
      <Toaster />
    </Viewport>,
  )
}

describe('Settings › Appearance', () => {
  it('applies the accent, motion, text size and contrast at once', () => {
    renderScreen()
    const root = document.documentElement
    expect(screen.getByRole('radio', { name: 'Amber' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Sage' }))
    expect(root.dataset.accent).toBe('sage')
    expect(screen.getByRole('radio', { name: 'Sage' })).toHaveAttribute('aria-checked', 'true')

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Motion' })).getByRole('button', { name: 'Off' }),
    )
    expect(root.dataset.motion).toBe('off')

    fireEvent.click(screen.getByRole('switch', { name: 'Larger text' }))
    expect(root.dataset.text).toBe('large')
    fireEvent.click(screen.getByRole('switch', { name: 'High-contrast outlines' }))
    expect(root.dataset.contrast).toBe('high')
    expect(usePrefs.getState()).toMatchObject({
      accent: 'sage',
      motion: 'off',
      largeText: true,
      highContrast: true,
    })
  })

  it('sets the room-view preferences and has no Home scene or widget options', () => {
    renderScreen()
    expect(screen.queryByRole('switch', { name: 'Greeting' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Home widget' })).toBeNull()
    expect(screen.queryByText(/Scenes on Home/)).toBeNull()
    // Home's room is a picture only: no options that only changed tapping it.
    expect(screen.queryByRole('group', { name: 'Start with' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Light markers' })).toBeNull()
    expect(screen.queryByRole('switch', { name: 'Press and hold to switch' })).toBeNull()
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Room drawing' })).getByRole('button', {
        name: 'Static',
      }),
    )
    expect(usePrefs.getState()).toMatchObject({ roomQuality: 'static' })
  })

  it('resets this screen’s preferences only after confirmation', async () => {
    renderScreen()
    const reset = screen.getByRole('button', { name: 'Reset this screen’s preferences' })
    expect(reset).toBeDisabled()
    fireEvent.click(screen.getByRole('radio', { name: 'Steel' }))
    expect(reset).toBeEnabled()

    fireEvent.click(reset)
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await act(async () => {})
    expect(usePrefs.getState().accent).toBe('steel')

    fireEvent.click(reset)
    fireEvent.click(await screen.findByRole('button', { name: 'Reset preferences' }))
    await act(async () => {})
    expect(usePrefs.getState().accent).toBe('amber')
    expect(reset).toBeDisabled()
  })
})
