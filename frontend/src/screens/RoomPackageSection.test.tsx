import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetStorageForTests } from '../lib/storage'
import { reloadLightingPackage } from '../room/lit/usePackage'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { DEFAULT_PREFS, usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { RoomPackageSection } from './RoomPackageSection'

const SYNTHETIC = readFileSync(
  resolve(process.cwd(), 'public/room/synthetic/dashboard.json'),
  'utf8',
)
let api: SimApi

function serve(body: string | null) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      body === null ? new Response('', { status: 404 }) : new Response(body, { status: 200 }),
    ),
  )
}

beforeEach(async () => {
  resetStorageForTests()
  usePrefs.setState({ ...DEFAULT_PREFS })
  useRoom.getState().reset()
  api = new SimApi({ persist: false, timers: false, seed: 5 })
  setApi(api)
  await useRoom.getState().connect(api)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  setApi(null)
})

describe('Settings → Room view', () => {
  it('reports a valid package and maps every zone to a light', async () => {
    serve(SYNTHETIC)
    await reloadLightingPackage('/room/synthetic')
    render(<RoomPackageSection />)
    expect(await screen.findByText('Ready')).toBeTruthy()
    expect(screen.getByText(/9 zones/)).toBeTruthy()
    const selects = screen.getAllByRole('combobox')
    expect(selects).toHaveLength(9)
    expect(screen.getByText(/L10 and L11 are retired/)).toBeTruthy()
  })

  it('saves a new zone mapping through RoomApi', async () => {
    serve(SYNTHETIC)
    await reloadLightingPackage('/room/synthetic')
    const save = vi.spyOn(api, 'saveRoom')
    render(<RoomPackageSection />)
    const l07 = screen.getByRole('combobox', { name: /zone L07/ })
    await act(async () => {
      fireEvent.change(l07, { target: { value: 'L08' } })
    })
    expect(save).toHaveBeenCalledOnce()
    const room = useRoom.getState().room!
    expect(room.elements.find((e) => e.id === 'L07')!.deviceId).toBe('L08')
    // One light may drive several zones.
    expect(room.elements.filter((e) => e.deviceId === 'L08')).toHaveLength(2)
  })

  it('sets the view Home opens with', async () => {
    serve(SYNTHETIC)
    await reloadLightingPackage('/room/synthetic')
    render(<RoomPackageSection />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Posters' }))
    })
    expect(useRoom.getState().room!.defaultViewpointId).toBe('poster_wall')
  })

  it('says plainly when the package is not installed', async () => {
    serve(null)
    await reloadLightingPackage('/room/synthetic')
    render(<RoomPackageSection />)
    expect(await screen.findByText('Not installed')).toBeTruthy()
  })

  it('turns the ceiling guide off for this screen', async () => {
    serve(SYNTHETIC)
    render(<RoomPackageSection />)
    fireEvent.click(screen.getByRole('switch', { name: 'Ceiling guide' }))
    await waitFor(() => expect(usePrefs.getState().ceilingGuide).toBe(false))
  })
})
