import {
  expect,
  test,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, writeFile, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import type { Snapshot } from '../src/contracts/api'
import type { RoutineRun, Scene } from '../src/contracts/schemas'

test.describe.configure({ mode: 'serial' })
const root = resolve(import.meta.dirname, '../..')
const privateArt = process.env.ROOMOS_VERIFY_PRIVATE_ART === '1'
let data: string
let service: ChildProcess | undefined
let panel: BrowserContext
let phone: BrowserContext
let page: Page
let other: Page
let request: APIRequestContext
let captured: Scene
let routineId: string
const errors: string[] = []

async function snapshot(): Promise<Snapshot> {
  const response = await request.get('/api/v1/snapshot')
  expect(response.ok()).toBe(true)
  return response.json()
}

async function state(id: string) {
  return (await snapshot()).states.find((s) => s.deviceId === id)!
}

async function startService() {
  service = spawn(join(root, 'backend/.venv/bin/python'), ['tests/live_server.py'], {
    cwd: join(root, 'backend'),
    env: {
      ...process.env,
      ROOMOS_HOST: '127.0.0.1',
      ROOMOS_PORT: '8781',
      ROOMOS_DATA_DIR: data,
      ROOMOS_ALLOWED_NETWORKS: '127.0.0.0/8,::1/128',
      ROOMOS_ALLOWED_HOSTS: '',
      ROOMOS_ALLOWED_ORIGINS: '',
      ROOMOS_STATIC_DIR: join(root, 'frontend/dist-pi'),
      ROOMOS_INVENTORY: join(root, 'config/inventory/simulated-bedroom.json'),
      ROOMOS_ROOM: join(
        root,
        privateArt ? 'config/room/bedroom.json' : 'frontend/src/room/bedroom-room.json',
      ),
      ROOMOS_ROOM_ASSETS_DIR: privateArt
        ? join(root, 'frontend/room-private')
        : join(data, 'empty-art'),
      ROOMOS_CLOCK_TRUST: 'host',
      ROOMOS_TIMEZONE: 'America/New_York',
      ROOMOS_TEST_FAULT_FILE: join(data, 'faults.json'),
      ROOMOS_READBACK_INTERVAL: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  service.stderr?.on('data', (chunk: Buffer) => process.stderr.write(chunk))
  await expect
    .poll(
      async () => {
        try {
          return (await request.get('/api/v1/health')).status()
        } catch {
          return 0
        }
      },
      { timeout: 20_000 },
    )
    .toBe(200)
}

async function stopService() {
  const child = service
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  await new Promise<void>((resolveStop, reject) => {
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error('Service did not stop gracefully'))
    }, 15_000)
    child.once('exit', () => {
      clearTimeout(timer)
      resolveStop()
    })
    child.kill('SIGTERM')
  })
  service = undefined
}

async function setFaults(deviceOffline: boolean, hubOffline: boolean) {
  const path = join(data, 'faults.json')
  await writeFile(`${path}.tmp`, JSON.stringify({ deviceOffline, hubOffline }))
  await rename(`${path}.tmp`, path)
}

function row(p: Page, id: string) {
  return p.locator(`.lc-row[data-device="${id}"]`)
}

test.beforeAll(async ({ browser, playwright, baseURL }) => {
  request = await playwright.request.newContext({ baseURL })
  // Refuse to touch an existing service on the dedicated test port.
  let occupied = false
  try {
    await request.get('/api/v1/health', { timeout: 1000 })
    occupied = true
  } catch {
    /* unused */
  }
  if (occupied) throw new Error('Port 8781 is occupied; stop that test service first.')
  data = await mkdtemp(join(tmpdir(), 'room-os-verification-'))
  await setFaults(false, false)
  await startService()
  panel = await browser.newContext({ baseURL, viewport: { width: 1280, height: 720 } })
  phone = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  page = await panel.newPage()
  other = await phone.newPage()
  for (const p of [page, other]) p.on('pageerror', (e) => errors.push(String(e)))
})

test.afterAll(async () => {
  await panel?.close()
  await phone?.close()
  await stopService()
  await request?.dispose()
  if (data) await rm(data, { recursive: true, force: true })
})

test('actual backend, all nine zones and two independent viewpoints respond to UI power controls', async () => {
  await page.goto('/#/')
  await other.goto('/#/')
  await expect(page.locator('.lc-row')).toHaveCount(9)
  await other.getByRole('button', { name: 'Posters', exact: true }).click()
  await expect(page.locator('.lit-room')).toHaveAttribute('data-view-id', 'main_iso')
  await expect(other.locator('.lit-room')).toHaveAttribute('data-view-id', 'poster_wall')
  await expect(page.locator('.lit-room')).toHaveAttribute('data-render', 'webgl', {
    timeout: 20_000,
  })
  const snap = await snapshot()
  const ids = Array.from({ length: 9 }, (_, i) => `L0${i + 1}`)
  expect(snap.devices.map((d) => d.id)).toEqual(ids)
  expect(snap.devices.every((d) => d.simulated)).toBe(true)
  expect(snap.room.elements.map((e) => [e.id, e.deviceId])).toEqual(ids.map((id) => [id, id]))
  const packagePath = snap.room.lighting!.package
  const pkg = await (await request.get(`/${packagePath}/dashboard.json`)).json()
  expect(pkg.zone_order).toEqual(ids)
  expect(snap.room.lighting!.synthetic).toBe(!privateArt)
  // A known starting state is needed for toggle-only remotes; correction sends no command.
  for (const id of ids) {
    if (snap.devices.find((d) => d.id === id)!.feedback !== 'readback') {
      expect(
        (await request.put(`/api/v1/devices/${id}/state`, { data: { power: false } })).ok(),
      ).toBe(true)
    }
  }
  expect(
    (await request.post('/api/v1/commands/all', { data: { power: false, source: 'panel' } })).ok(),
  ).toBe(true)
  await expect
    .poll(async () => (await snapshot()).states.every((s) => s.power === false && !s.pending))
    .toBe(true)
  for (const id of ids) {
    const draws = Number(await page.locator('.lit-room').getAttribute('data-draws'))
    await row(page, id).getByRole('switch').click()
    await expect
      .poll(async () => {
        const s = await state(id)
        return [s.power, s.pending, s.confidence]
      })
      .toEqual([true, null, id === 'L06' ? 'confirmed' : 'assumed'])
    await expect(row(other, id).getByRole('switch')).toHaveAttribute('aria-checked', 'true')
    await expect
      .poll(async () => Number(await page.locator('.lit-room').getAttribute('data-draws')))
      .toBeGreaterThan(draws)
    // Only this zone is on; changing views never changes the backend mapping or power.
    expect((await snapshot()).states.filter((s) => s.power).map((s) => s.deviceId)).toEqual([id])
    await other.getByRole('button', { name: 'Room', exact: true }).click()
    await expect(row(other, id).getByRole('switch')).toHaveAttribute('aria-checked', 'true')
    await other.getByRole('button', { name: 'Posters', exact: true }).click()
    await row(other, id).getByRole('switch').click()
    await expect
      .poll(async () => {
        const s = await state(id)
        return [s.power, s.pending]
      })
      .toEqual([false, null])
    await expect(row(page, id).getByRole('switch')).toHaveAttribute('aria-checked', 'false')
  }
  expect(errors).toEqual([])
})

test('brightness for every capable light and RGB for each RGB light reach the backend', async () => {
  const snap = await snapshot()
  for (const d of snap.devices) {
    if (!d.capabilities.brightness) continue
    const slider = page.getByRole('slider', { name: `${d.name} brightness`, exact: true })
    await slider.focus()
    await page.keyboard.press('End')
    await expect
      .poll(async () => {
        const s = await state(d.id)
        return s.pending ? null : s.brightness
      })
      .toBe(100)
    await slider.focus()
    await page.keyboard.press('Home')
    await expect
      .poll(async () => {
        const s = await state(d.id)
        return s.pending ? null : s.brightness
      })
      .toBe(d.capabilities.brightness.min)
  }
  for (const d of snap.devices.filter((d) => d.capabilities.color?.mode === 'rgb')) {
    await row(page, d.id).locator('.lc-row__name').click()
    const sheet = page.getByRole('dialog', { name: d.name, exact: true })
    for (const [name, rgb] of [
      ['Red', { r: 255, g: 30, b: 30 }],
      ['Green', { r: 30, g: 220, b: 70 }],
      ['Blue', { r: 30, g: 70, b: 255 }],
    ] as const) {
      await sheet.getByRole('button', { name, exact: true }).click()
      await expect
        .poll(async () => {
          const s = await state(d.id)
          return s.pending ? null : [s.mode, s.color]
        })
        .toEqual(['color', rgb])
    }
    await sheet.getByRole('button', { name: 'Close', exact: true }).click()
  }
})

test('a scene is created and saved through the UI, then activated from another client', async () => {
  await page.goto('/#/scenes')
  await page.getByRole('button', { name: 'Capture current room' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Verification scene')
  await page.getByRole('button', { name: 'Save scene', exact: true }).click()
  await expect(page.locator('.scene-tile', { hasText: 'Verification scene' })).toBeVisible()
  captured = (await snapshot()).scenes.find((s) => s.name === 'Verification scene')!
  expect(captured.actions).toHaveLength(9)
  await request.post('/api/v1/commands/all', { data: { power: true, source: 'panel' } })
  await expect.poll(async () => (await snapshot()).states.every((s) => !s.pending)).toBe(true)
  await other.goto('/#/scenes')
  await other.getByRole('button', { name: /^Run Verification scene/ }).click()
  for (const action of captured.actions) {
    await expect
      .poll(async () => {
        const s = await state(action.deviceId)
        return s.pending ? null : s.power
      })
      .toBe(action.patch.power)
  }
  await page.reload()
  await expect(page.locator('.scene-tile', { hasText: 'Verification scene' })).toBeVisible()
})

test('UI settings, scenes and routines survive browser refresh and a real process restart', async () => {
  await page.goto('/#/settings')
  const sleepChoice = page
    .getByRole('group', { name: 'Sleep after on wall power' })
    .getByRole('button', { name: '5 min', exact: true })
  await sleepChoice.click()
  await expect.poll(async () => (await snapshot()).settings.display.sleepAfterWallSec).toBe(300)
  await page.reload()
  await expect(sleepChoice).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/#/routines')
  await page.getByRole('button', { name: 'New routine', exact: true }).click()
  await page.getByLabel('Name', { exact: true }).fill('Verification schedule')
  await page.getByRole('button', { name: 'Run a scene', exact: true }).click()
  await page.getByRole('button', { name: 'Save routine', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Verification schedule\b/ })).toBeVisible()
  routineId = (await snapshot()).routines.find((r) => r.name === 'Verification schedule')!.id
  await other.goto('/#/')
  const before = (await snapshot()).system.startedAt
  await stopService()
  await expect(other.locator('.link-banner')).toBeVisible({ timeout: 15_000 })
  await startService()
  expect((await snapshot()).system.startedAt).not.toBe(before)
  await expect(other.locator('.link-banner')).toHaveCount(0, { timeout: 20_000 })
  await page.goto('/#/settings')
  await expect(sleepChoice).toHaveAttribute('aria-pressed', 'true')
  const snap = await snapshot()
  expect(snap.scenes.find((s) => s.id === captured.id)).toMatchObject({
    id: captured.id,
    name: captured.name,
    actions: captured.actions,
  })
  expect(snap.routines.some((r) => r.id === routineId)).toBe(true)
  expect(snap.states.find((s) => s.deviceId === 'L04')!.confidence).toBe('unknown')
})

test('scheduled routine fires on the real clock without a browser, then does not replay after restart', async () => {
  test.setTimeout(120_000)
  const snap = await snapshot()
  // Disable defaults in this isolated test DB so they cannot interfere with the evidence.
  for (const r of snap.routines) {
    expect(
      (await request.put(`/api/v1/routines/${r.id}`, { data: { ...r, enabled: false } })).ok(),
    ).toBe(true)
  }
  const routine = snap.routines.find((r) => r.id === routineId)!
  const due = new Date(Math.ceil((Date.now() + 12_000) / 60_000) * 60_000)
  const hhmm = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/New_York',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(due)
  expect(
    (
      await request.put(`/api/v1/routines/${routineId}`, {
        data: {
          ...routine,
          enabled: true,
          trigger: { type: 'time', time: hhmm, days: [0, 1, 2, 3, 4, 5, 6] },
          conditions: [],
          actions: [{ type: 'device', deviceId: 'L06', patch: { power: true, brightness: 73 } }],
        },
      })
    ).ok(),
  ).toBe(true)
  await page.goto('about:blank')
  await other.goto('about:blank')
  await expect
    .poll(
      async () => {
        const runs: RoutineRun[] = await (await request.get('/api/v1/routines/runs')).json()
        return runs.filter((r) => r.routineId === routineId).map((r) => [r.status, r.trigger])
      },
      { timeout: 85_000, intervals: [1000] },
    )
    .toEqual([['ran', 'schedule']])
  await expect
    .poll(async () => {
      const s = await state('L06')
      return [s.brightness, s.power, s.pending]
    })
    .toEqual([73, true, null])
  await stopService()
  await startService()
  const runs: RoutineRun[] = await (await request.get('/api/v1/routines/runs')).json()
  expect(runs.filter((r) => r.routineId === routineId)).toHaveLength(1)
  await expect
    .poll(async () => {
      const s = await state('L06')
      return [s.brightness, s.confidence]
    })
    .toEqual([73, 'confirmed'])
})

test('disconnected simulated device and hub fail honestly, other lights work, then recover', async () => {
  await page.goto('/#/devices')
  await other.goto('/#/')
  await expect.poll(async () => (await state('L06')).confidence).toBe('confirmed')
  await setFaults(true, true)
  const card = page.locator('.device-card[data-device="L06"]')
  await expect(card).toContainText(/offline/i)
  for (const id of ['L01', 'L02', 'L03', 'L04']) {
    await expect(page.locator(`.device-card[data-device="${id}"]`)).toContainText(/offline/i)
  }
  const before = await state('L06')
  // Offline controls are intentionally replaced by a status icon; they cannot be pressed.
  await expect(card.getByRole('switch')).toHaveCount(0)
  await expect(card.getByRole('img', { name: 'Under-bed LED strip is offline' })).toBeVisible()
  // A stale client that still submits a command gets an explicit backend failure as well.
  expect(
    (
      await request.post('/api/v1/commands', {
        data: { deviceId: 'L06', patch: { power: !before.power }, source: 'panel' },
      })
    ).ok(),
  ).toBe(true)
  await expect.poll(async () => (await state('L06')).lastError?.code).toBe('offline')
  expect((await state('L06')).power).toBe(before.power)
  await request.post('/api/v1/commands', {
    data: { deviceId: 'L05', patch: { power: true }, source: 'panel' },
  })
  await expect
    .poll(async () => {
      const s = await state('L05')
      return [s.power, s.pending]
    })
    .toEqual([true, null])
  await setFaults(false, false)
  await expect(card).not.toContainText(/offline/i)
  await expect.poll(async () => (await state('L06')).confidence).toBe('confirmed')
  await card.getByRole('switch').click()
  await expect
    .poll(async () => {
      const s = await state('L06')
      return [s.pending, s.lastError, s.confidence]
    })
    .toEqual([null, null, 'confirmed'])
  await expect(row(other, 'L06').getByRole('switch')).toHaveAttribute(
    'aria-checked',
    String(!before.power),
  )
  expect(errors).toEqual([])
})

test('the actual private B13 artwork matches all 16 Blender reference renders', async () => {
  test.skip(!privateArt, 'Requires the owner’s local private package and references')
  await page.goto(
    '/room-verify.html?base=room-private/b13&refs=room-private/b13/reference&ceiling=1',
  )
  type Results = {
    all: boolean
    rows: {
      view: string
      size: number
      preset: string
      mean: number
      max: number
      px_over_8: number
      pass: boolean
    }[]
  }
  type VerifyWindow = Window & { RESULTS?: Results }
  await page.waitForFunction(() => (window as VerifyWindow).RESULTS !== undefined, null, {
    timeout: 60_000,
  })
  const results = await page.evaluate(() => (window as VerifyWindow).RESULTS!)
  expect(results.rows).toHaveLength(16)
  expect(results.all).toBe(true)
  for (const result of results.rows) expect(result.pass).toBe(true)
  console.log('Private Blender comparison (numeric results only):', JSON.stringify(results))
})
