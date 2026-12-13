import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfirmHost } from '../components/ConfirmHost'
import { Toaster } from '../components/Toaster'
import type { DeviceState } from '../contracts/schemas'
import { resetStorageForTests } from '../lib/storage'
import { DevicesScreen } from '../screens/DevicesScreen'
import { DEVICES } from '../sim/profiles'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { useNotices } from '../state/notices'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'
import { resultText } from './DeviceSheet'
import { SheetHost } from './SheetHost'

let api: SimApi

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 7, 21, 0), shouldAdvanceTime: true })
  resetStorageForTests()
  useRoom.getState().reset()
  useUi.setState({ sheet: null, confirm: null })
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

function patchState(id: string, patch: Partial<DeviceState>) {
  useRoom.setState((s) => ({ states: { ...s.states, [id]: { ...s.states[id]!, ...patch } } }))
}

function openSheet(id: string) {
  act(() => useUi.getState().openDevice(id))
  return render(
    <MemoryRouter initialEntries={['/devices']}>
      <SheetHost />
      <ConfirmHost />
      <Toaster />
    </MemoryRouter>,
  )
}

const dialog = () => screen.getByRole('dialog')

describe('device sheet', () => {
  it('shows only what the Govee strip declares: slider, colour, white, effects', () => {
    openSheet('L06')
    const d = dialog()
    expect(within(d).getByRole('slider', { name: 'Brightness' })).toHaveAttribute(
      'aria-valuenow',
      '55',
    )
    expect(within(d).getByRole('slider', { name: 'Colour' })).toBeInTheDocument()
    expect(within(d).getByRole('slider', { name: 'White temperature' })).toBeInTheDocument()
    expect(within(d).getByRole('group', { name: 'Effects' })).toBeInTheDocument()
    expect(within(d).queryByRole('group', { name: 'Brightness' })).toBeNull()
    expect(within(d).getByText('Confirmed')).toBeInTheDocument()
    // Read-back lights cannot be corrected by hand.
    expect(within(d).queryByRole('button', { name: 'Fix shown state' })).toBeNull()
  })

  it('shows a stepped brightness slider for an RF ceiling light, and no colour or white (B13: brightness only)', () => {
    openSheet('L04')
    const d = dialog()
    const slider = within(d).getByRole('slider', { name: 'Brightness' })
    expect(slider).toHaveAttribute('aria-valuemin', '10')
    expect(slider).toHaveAttribute('aria-valuemax', '100')
    expect(within(d).getByText(/10 levels, as the remote offers them/)).toBeInTheDocument()
    expect(within(d).queryByRole('group', { name: 'White presets' })).toBeNull()
    expect(within(d).getAllByRole('slider')).toHaveLength(1)
    expect(within(d).queryByText('Colour')).toBeNull()
    expect(within(d).queryByRole('group', { name: 'Effects' })).toBeNull()
    expect(within(d).getByRole('button', { name: 'Fix shown state' })).toBeInTheDocument()
  })

  it('keeps link, hub, profile and IDs in collapsed technical details', () => {
    openSheet('L04')
    const d = dialog()
    expect(within(d).getByText('SIM')).toBeInTheDocument() // simulation stays visible
    expect(within(d).queryByText('Provisional')).toBeNull()
    expect(within(d).queryByText(/via rf-bridge/)).toBeNull()
    const more = within(d).getByRole('button', { name: 'Technical details' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(more)
    expect(within(d).getByText('RF via rf-bridge')).toBeInTheDocument()
    expect(within(d).getByText('Provisional (placeholder values)')).toBeInTheDocument()
    expect(within(d).getByText('L04')).toBeInTheDocument()
  })

  it('offers only the effects the light declares', () => {
    openSheet('L05')
    const names = within(within(dialog()).getByRole('group', { name: 'Effects' }))
      .getAllByRole('button')
      .map((b) => b.textContent)
    expect(names).toEqual(['Flash', 'Strobe', 'Fade', 'Smooth'])
  })

  it('a stepped slider moves one supported level per key press', async () => {
    patchState('L05', { brightness: 60, power: true })
    openSheet('L05')
    const send = vi.spyOn(api, 'sendCommand')
    const slider = within(dialog()).getByRole('slider', { name: 'Brightness' })
    expect(slider).toHaveAttribute('aria-valuetext', '60%')
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(send).toHaveBeenCalledWith({
      deviceId: 'L05',
      patch: { brightness: 80 },
      source: 'panel',
    })
  })

  it('slider keys commit a new brightness', () => {
    openSheet('L06')
    const send = vi.spyOn(api, 'sendCommand')
    fireEvent.keyDown(within(dialog()).getByRole('slider', { name: 'Brightness' }), {
      key: 'ArrowRight',
    })
    expect(send).toHaveBeenCalledWith({
      deviceId: 'L06',
      patch: { brightness: 56 },
      source: 'panel',
    })
  })

  it('a toggle remote in an unknown state is never driven: the user tells ROOM OS instead', async () => {
    openSheet('L07')
    const d = dialog()
    const send = vi.spyOn(api, 'sendCommand')
    const correct = vi.spyOn(api, 'correctState')
    const slider = within(d).getByRole('slider', { name: 'Brightness' })
    expect(slider).toHaveAttribute('aria-disabled', 'true')
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(within(d).getByText(/Controls unlock/)).toBeInTheDocument()
    await act(async () => {
      fireEvent.click(within(d).getByRole('button', { name: 'It is off' }))
    })
    expect(correct).toHaveBeenCalledWith('L07', { power: false })
    expect(send).not.toHaveBeenCalled()
    expect(useRoom.getState().states['L07']).toMatchObject({ power: false, confidence: 'assumed' })
  })

  it('an unknown light with separate on/off commands offers Send On and Send Off', () => {
    patchState('L04', { power: null, confidence: 'unknown' })
    openSheet('L04')
    const send = vi.spyOn(api, 'sendCommand')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Send On' }))
    expect(send).toHaveBeenCalledWith({ deviceId: 'L04', patch: { power: true }, source: 'panel' })
  })

  it('an offline light explains itself and disables its controls', () => {
    patchState('L06', { online: false })
    openSheet('L06')
    const d = dialog()
    expect(within(d).getByText(/not responding \(simulated\)/)).toBeInTheDocument()
    expect(within(d).getByRole('slider', { name: 'Brightness' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(
      within(d).getByRole('img', { name: 'Under-bed LED strip is offline' }),
    ).toBeInTheDocument()
  })

  it('fix shown state corrects belief without sending anything', async () => {
    openSheet('L02')
    const send = vi.spyOn(api, 'sendCommand')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Fix shown state' }))
    await act(async () => {
      fireEvent.click(within(dialog()).getByRole('button', { name: 'It is actually off' }))
    })
    expect(send).not.toHaveBeenCalled()
    expect(useRoom.getState().states['L02']).toMatchObject({ power: false, source: 'correction' })
  })

  it('renames by location and reports a duplicate name in the form', async () => {
    openSheet('L04')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Name and location' }))
    const name = within(dialog()).getByLabelText(/^Name/)
    fireEvent.change(name, { target: { value: 'Suspended desk light' } })
    await act(async () => {
      fireEvent.click(within(dialog()).getByRole('button', { name: 'Save name' }))
    })
    expect(within(dialog()).getByRole('alert')).toHaveTextContent('already called')
    fireEvent.change(name, { target: { value: 'Window ceiling' } })
    await act(async () => {
      fireEvent.click(within(dialog()).getByRole('button', { name: 'Save name' }))
    })
    expect(useRoom.getState().devices.find((d) => d.id === 'L04')?.name).toBe('Window ceiling')
  })

  it('closes with Escape', () => {
    openSheet('L04')
    fireEvent.keyDown(dialog(), { key: 'Escape' })
    expect(useUi.getState().sheet).toBeNull()
  })
})

describe('command results in plain words', () => {
  const r = (status: 'confirmed' | 'assumed' | 'failed') => ({
    commandId: 'c',
    deviceId: 'x',
    source: 'panel' as const,
    status,
    error:
      status === 'failed'
        ? { code: 'timeout' as const, message: 'No answer from the RF bridge.' }
        : null,
    note: null,
    latencyMs: 320,
    at: '2026-12-07T21:00:00.000Z',
  })
  const govee = DEVICES.find((d) => d.id === 'L06')!
  const rf = DEVICES.find((d) => d.id === 'L04')!

  it('never calls a Bluetooth write a confirmation', () => {
    expect(resultText(govee, r('assumed'))).toBe(
      'Sent over Bluetooth, but not read back, so the state is assumed (0.3 s, simulated).',
    )
    expect(resultText(govee, r('confirmed'))).toMatch(/^Confirmed: the light reported/)
  })

  it('says one-way lights are assumed and failures are not done', () => {
    expect(resultText(rf, r('assumed'))).toMatch(/^Sent by RF\. One-way/)
    expect(resultText(rf, r('failed'))).toBe('Not done: No answer from the RF bridge.')
  })
})

describe('master power and groups', () => {
  function renderDevices() {
    return render(
      <MemoryRouter initialEntries={['/devices']}>
        <DevicesScreen />
        <SheetHost />
        <ConfirmHost />
        <Toaster />
      </MemoryRouter>,
    )
  }

  it('all off runs at once, then Undo restores what was on', async () => {
    renderDevices()
    const all = vi.spyOn(api, 'setAllLights')
    const master = screen.getByRole('group', { name: 'All lights' })
    await act(async () => {
      fireEvent.click(within(master).getByRole('button', { name: 'Off' }))
    })
    expect(all).toHaveBeenCalledWith(false, 'panel')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByText(/All lights off: sent to 8 · 1 skipped/)).toBeInTheDocument()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000)
    })
    const send = vi.spyOn(api, 'sendCommand')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
      await vi.advanceTimersByTimeAsync(10)
    })
    const restored = send.mock.calls.map((c) => c[0].deviceId).sort()
    // The under-bed strip, monitor bars and desk light were on before.
    expect(restored).toEqual(expect.arrayContaining(['L05', 'L06', 'L02']))
    expect(send.mock.calls.find((c) => c[0].deviceId === 'L06')?.[0].patch).toMatchObject({
      power: true,
      brightness: 55,
    })
  })

  it('shows "Needs attention" for the unknown light only', () => {
    renderDevices()
    fireEvent.click(screen.getByRole('button', { name: /Needs attention/ }))
    const cards = document.querySelectorAll('.device-card')
    expect([...cards].map((c) => c.getAttribute('data-device'))).toEqual(['L07'])
  })

  it('creates a group and deletes it after confirmation', async () => {
    renderDevices()
    fireEvent.click(screen.getByRole('button', { name: 'New group' }))
    const d = dialog()
    fireEvent.change(within(d).getByLabelText('Name'), { target: { value: 'Desk group' } })
    fireEvent.click(within(d).getByLabelText(/^Suspended desk light\b/))
    fireEvent.click(within(d).getByLabelText(/Monitor LED bars/))
    await act(async () => {
      fireEvent.click(within(d).getByRole('button', { name: 'Save group' }))
    })
    const g = useRoom.getState().groups.find((x) => x.name === 'Desk group')!
    expect(g.deviceIds).toEqual(['L02', 'L05'])

    fireEvent.click(screen.getByRole('button', { name: /^Edit group Desk group\b/ }))
    await act(async () => {
      fireEvent.click(within(dialog()).getByRole('button', { name: 'Delete' }))
    })
    const confirm = screen.getByRole('alertdialog')
    expect(confirm).toHaveTextContent('Delete the group “Desk group”?')
    await act(async () => {
      fireEvent.click(within(confirm).getByRole('button', { name: 'Delete group' }))
    })
    expect(useRoom.getState().groups.some((x) => x.name === 'Suspended desk light')).toBe(false)
  })
})
