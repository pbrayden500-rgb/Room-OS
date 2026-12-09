import { expect, test, type BrowserContext, type Page } from '@playwright/test'

/**
 * The real service with the real browser client. Tests run in order on one database:
 * the panel opens straight on Home (no setup, PIN or sign-in), controls, °F/12h defaults,
 * and recovery after a service restart.
 *
 * The service itself is unchanged (backend work is paused for the UI review): it still has
 * its PIN and session code, but with no PIN set it lets a local client in without signing
 * in, and its old `pin` fields accept any value. The UI never sends one.
 */
test.describe.configure({ mode: 'serial' })

/** Any non-empty value satisfies the service's legacy `pin` field while no PIN is set. */
const NO_PIN = '0'

/** The wall panel: one browser that keeps its session cookie, as the kiosk does. */
let panel: BrowserContext
let page: Page

test.beforeAll(async ({ browser, baseURL }) => {
  panel = await browser.newContext({ baseURL, viewport: { width: 1024, height: 576 } })
  page = await panel.newPage()
})

test.afterAll(async () => {
  await panel.close()
})

function watchConsole(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  page.on('pageerror', (e) => problems.push(String(e)))
  return problems
}

test('the panel opens on Home with no setup, PIN or sign-in, and talks to the service', async () => {
  const problems = watchConsole(page)
  await page.goto('/#/')
  await expect(page.locator('.lc-row')).toHaveCount(7)
  await expect(page.getByText(/Welcome to ROOM OS|Sign in to ROOM OS|Owner PIN/)).toHaveCount(0)
  const status = await (await page.request.get('/api/v1/auth/status')).json()
  expect(status.setupComplete).toBe(false)
  const snap = await (await page.request.get('/api/v1/snapshot')).json()
  expect(snap.system.pinSet).toBe(false)

  // A Home slider reaches the service: the Bluetooth strip reports its new level back.
  const slider = page.getByRole('slider', { name: 'Bed strip brightness' })
  await slider.focus()
  await page.keyboard.press('End')
  await expect
    .poll(async () => {
      const snap = await (await page.request.get('/api/v1/snapshot')).json()
      const st = snap.states.find((s: { deviceId: string }) => s.deviceId === 'L-03')
      return st.pending === null ? `${st.confidence}:${st.brightness}` : 'pending'
    })
    .toBe('confirmed:100')
  expect(problems).toEqual([])
})

test('controls change real service state and survive a reload', async () => {
  const problems = watchConsole(page)
  await page.goto('/#/devices')
  await page.locator('.device-card[data-device="L-03"] .device-card__main').click()
  const sheet = page.getByRole('dialog', { name: 'Bed strip' })
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'Blue', exact: true }).click()
  // The service sends it, reads the state back and only then reports it confirmed.
  await expect
    .poll(async () => {
      const snap = await (await page.request.get('/api/v1/snapshot')).json()
      const st = snap.states.find((s: { deviceId: string }) => s.deviceId === 'L-03')
      return st.pending === null ? `${st.confidence}:${st.color?.b}` : 'pending'
    })
    .toBe('confirmed:255')
  await expect(sheet.getByText(/^Confirmed: the light reported the new state/)).toBeVisible()
  await page.reload()
  await expect(page.locator('.device-card[data-device="L-03"]')).toBeVisible()
  expect(problems).toEqual([])
})

test('temperature shows in °F and times in 12-hour format by default', async () => {
  await page.goto('/#/climate')
  await expect(page.getByText(/°F/).first()).toBeVisible()
  await page.goto('/#/routines')
  await expect(page.getByText('Weekdays · 7:00 AM')).toBeVisible()
})

test('the screen reconnects and resyncs after a service restart', async () => {
  await page.goto('/#/devices')
  const l04 = page.locator('.device-card[data-device="L-04"] .device-card__main')
  await expect(l04).toHaveAccessibleName(/Central ceiling 1 , Off/)
  const before = (await (await page.request.get('/api/v1/snapshot')).json()).system.startedAt
  const r = await page.request.post('/api/v1/system/restart', { data: { pin: NO_PIN } })
  expect(r.status()).toBe(202)
  // After a restart nothing about a one-way light is assumed: the screen shows that by itself,
  // without a reload, once its WebSocket has reconnected and loaded the fresh snapshot.
  await expect(l04).toHaveAccessibleName(/Central ceiling 1 , Unknown/, { timeout: 15_000 })
  await expect(page.locator('.link-banner')).toHaveCount(0, { timeout: 15_000 })
  const after = (await (await page.request.get('/api/v1/snapshot')).json()).system.startedAt
  expect(after).not.toBe(before)
})

test('a second browser on this computer needs no sign-in either', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL })
  const page = await context.newPage()
  const problems = watchConsole(page)
  await page.goto('/#/settings')
  await expect(page.getByRole('heading', { name: 'Display and sleep' })).toBeVisible()
  await expect(page.getByText(/Sign in|Owner PIN|locked/)).toHaveCount(0)
  expect(problems).toEqual([])
  await context.close()
})
