import { expect, test, type BrowserContext, type Page } from '@playwright/test'

/**
 * The real service with the real browser client. Tests run in order on one database:
 * first-run setup on the panel, control, persistence across a service restart, and sign-in
 * for a second browser.
 */
test.describe.configure({ mode: 'serial' })

const PIN = '2468'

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

async function pressPin(page: Page, pin: string) {
  const pad = page.getByRole('group', { name: 'Number pad' })
  for (const d of pin) await pad.getByRole('button', { name: d, exact: true }).click()
}

function watchConsole(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  page.on('pageerror', (e) => problems.push(String(e)))
  return problems
}

test('first-run setup on the panel talks to the service', async () => {
  const problems = watchConsole(page)
  await page.goto('/#/')
  await expect(page.getByRole('heading', { name: 'Welcome to ROOM OS' })).toBeVisible()
  await page.getByRole('button', { name: 'Start in simulation' }).click()
  await page.getByLabel('Room name').fill('Bedroom')
  await page.getByRole('button', { name: 'Choose PIN' }).click()
  await pressPin(page, PIN)
  await page.getByRole('dialog').getByRole('button', { name: 'Next' }).click()
  await pressPin(page, PIN)
  await page.getByRole('dialog').getByRole('button', { name: 'Use this PIN' }).click()
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Finish setup' }).click()
  await expect(page).toHaveURL(/#\/$/)
  const status = await page.request.get('/api/v1/auth/status')
  expect((await status.json()).setupComplete).toBe(true)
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
  const r = await page.request.post('/api/v1/system/restart', { data: { pin: PIN } })
  expect(r.status()).toBe(202)
  // After a restart nothing about a one-way light is assumed: the screen shows that by itself,
  // without a reload, once its WebSocket has reconnected and loaded the fresh snapshot.
  await expect(l04).toHaveAccessibleName(/Central ceiling 1 , Unknown/, { timeout: 15_000 })
  await expect(page.locator('.link-banner')).toHaveCount(0, { timeout: 15_000 })
  const after = (await (await page.request.get('/api/v1/snapshot')).json()).system.startedAt
  expect(after).not.toBe(before)
})

test('a new browser must sign in with the owner PIN', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL })
  const page = await context.newPage()
  const problems = watchConsole(page)
  await page.goto('/#/')
  await expect(page.getByRole('heading', { name: 'Sign in to ROOM OS' })).toBeVisible()
  await page.getByRole('button', { name: 'Enter owner PIN' }).click()
  await pressPin(page, '1111')
  await page.getByRole('dialog').getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Incorrect PIN.' })).toBeVisible()
  await pressPin(page, PIN)
  await page.getByRole('dialog').getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in to ROOM OS' })).toHaveCount(0)
  await expect(page.locator('.app, main').first()).toBeVisible()
  // The session is an HttpOnly cookie: page scripts cannot read it.
  expect(await page.evaluate(() => document.cookie)).not.toContain('roomos_session')
  // 401s from the wrong PIN are expected console noise from the browser; nothing else.
  expect(problems.filter((p) => !/401|403|Failed to load resource/.test(p))).toEqual([])
  await context.close()
})
