import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Viewport } from '../app/Viewport'
import { ConfirmHost } from '../components/ConfirmHost'
import { Toaster } from '../components/Toaster'
import { resetStorageForTests } from '../lib/storage'
import { useHomeScenes } from '../scenes/useScenes'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { useNotices } from '../state/notices'
import { DEFAULT_PREFS, usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'
import { CustomizeScreen } from './CustomizeScreen'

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

function HomeScenesProbe() {
  const scenes = useHomeScenes(4)
  return (
    <ol aria-label="Home tiles">
      {scenes.map((s) => (
        <li key={s.id}>{s.name}</li>
      ))}
    </ol>
  )
}

function renderScreen() {
  render(
    <Viewport>
      <CustomizeScreen />
      <HomeScenesProbe />
      <ConfirmHost />
      <Toaster />
    </Viewport>,
  )
}

const names = (label: string) =>
  within(screen.getByRole('list', { name: label }))
    .getAllByRole('listitem')
    .map((li) => li.textContent?.replace(/^\d+\.\s*/, ''))

describe('Customize screen', () => {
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

  it('chooses, orders and removes the scenes shown on Home', () => {
    renderScreen()
    const automatic = names('Home tiles')
    expect(names('Scenes on Home')).toEqual(automatic)
    expect(screen.queryByRole('button', { name: /Move .* up/ })).toBeNull()

    fireEvent.click(screen.getByRole('switch', { name: 'Choose Home scenes myself' }))
    expect(usePrefs.getState().homeSceneIds).toHaveLength(automatic.length)

    const [first, second, third] = automatic as string[]
    expect(screen.getByRole('button', { name: `Move ${first} up` })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: `Move ${second} up` }))
    expect(names('Home tiles').slice(0, 2)).toEqual([second, first])

    fireEvent.click(screen.getByRole('button', { name: `Remove ${third} from Home` }))
    expect(names('Home tiles')).not.toContain(third)
    const add = within(screen.getByRole('group', { name: 'Add a scene to Home' }))
    fireEvent.click(add.getByRole('button', { name: `+ ${third}` }))
    expect(names('Home tiles').at(-1)).toBe(third)

    fireEvent.click(screen.getByRole('switch', { name: 'Choose Home scenes myself' }))
    expect(usePrefs.getState().homeSceneIds).toEqual([])
    expect(names('Home tiles')).toEqual(automatic)
  })

  it('keeps at least one scene on Home', () => {
    renderScreen()
    fireEvent.click(screen.getByRole('switch', { name: 'Choose Home scenes myself' }))
    const shown = names('Scenes on Home') as string[]
    for (const n of shown.slice(1))
      fireEvent.click(screen.getByRole('button', { name: `Remove ${n} from Home` }))
    expect(screen.getByRole('button', { name: `Remove ${shown[0]} from Home` })).toBeDisabled()
  })

  it('sets the Home widget and room-view preferences', () => {
    renderScreen()
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Home widget' })).getByRole('button', {
        name: 'Climate',
      }),
    )
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Start with' })).getByRole('button', {
        name: 'List',
      }),
    )
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Room drawing' })).getByRole('button', {
        name: 'Static',
      }),
    )
    fireEvent.click(screen.getByRole('switch', { name: 'Greeting' }))
    expect(usePrefs.getState()).toMatchObject({
      homeWidget: 'climate',
      roomView: 'list',
      roomQuality: 'static',
      showGreeting: false,
    })
  })

  it('saves units for the whole room through the API', async () => {
    const save = vi.spyOn(api, 'saveSettings')
    renderScreen()
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('group', { name: 'Temperature unit' })).getByRole('button', {
          name: '°F',
        }),
      )
    })
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ units: expect.objectContaining({ temperature: 'F' }) }),
    )
    expect(useRoom.getState().settings?.units.temperature).toBe('F')
    expect(
      within(screen.getByRole('group', { name: 'Temperature unit' })).getByRole('button', {
        name: '°F',
      }),
    ).toHaveAttribute('aria-pressed', 'true')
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
