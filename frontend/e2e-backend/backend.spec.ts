import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { VIEWPORTS } from '../e2e/viewports'

const PHONE = VIEWPORTS.phone

/**
 * The real service with the real browser client. Tests run in order on one database:
 * the panel opens straight on Home (there is no setup, PIN or sign-in), controls, °F/12h
 * defaults, recovery after a service restart, and the local-network protections that
 * replace sign-in (cross-site requests and foreign pages are refused).
 */
test.describe.configure({ mode: 'serial' })

/** The wall panel, as the kiosk opens it. */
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
  await expect(page.locator('.lc-row')).toHaveCount(9)
  await expect(page.getByText(/Welcome to ROOM OS|Sign in to ROOM OS|Owner PIN/)).toHaveCount(0)
  expect((await page.request.get('/api/v1/auth/status')).status()).toBe(404) // no sign-in
  const snap = await (await page.request.get('/api/v1/snapshot')).json()
  expect(snap.system).not.toHaveProperty('pinSet')

  // A Home slider reaches the service: the Bluetooth strip reports its new level back.
  const slider = page.getByRole('slider', { name: 'Under-bed LED strip brightness' })
  await slider.focus()
  await page.keyboard.press('End')
  await expect
    .poll(async () => {
      const snap = await (await page.request.get('/api/v1/snapshot')).json()
      const st = snap.states.find((s: { deviceId: string }) => s.deviceId === 'L06')
      return st.pending === null ? `${st.confidence}:${st.brightness}` : 'pending'
    })
    .toBe('confirmed:100')
  expect(problems).toEqual([])
})

test('controls change real service state and survive a reload', async () => {
  const problems = watchConsole(page)
  await page.goto('/#/devices')
  await page.locator('.device-card[data-device="L06"] .device-card__main').click()
  const sheet = page.getByRole('dialog', { name: 'Under-bed LED strip' })
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'Blue', exact: true }).click()
  // The service sends it, reads the state back and only then reports it confirmed.
  await expect
    .poll(async () => {
      const snap = await (await page.request.get('/api/v1/snapshot')).json()
      const st = snap.states.find((s: { deviceId: string }) => s.deviceId === 'L06')
      return st.pending === null ? `${st.confidence}:${st.color?.b}` : 'pending'
    })
    .toBe('confirmed:255')
  await expect(sheet.getByText(/^Confirmed: the light reported the new state/)).toBeVisible()
  await page.reload()
  await expect(page.locator('.device-card[data-device="L06"]')).toBeVisible()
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
  const l04 = page.locator('.device-card[data-device="L04"] .device-card__main')
  await expect(l04).toHaveAccessibleName(/Middle ceiling light , Off/)
  const before = (await (await page.request.get('/api/v1/snapshot')).json()).system.startedAt
  const r = await page.request.post('/api/v1/system/restart')
  expect(r.status()).toBe(202)
  // After a restart nothing about a one-way light is assumed: the screen shows that by itself,
  // without a reload, once its WebSocket has reconnected and loaded the fresh snapshot.
  await expect(l04).toHaveAccessibleName(/Middle ceiling light , Unknown/, { timeout: 15_000 })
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

test('requests from another website are refused, so a web page cannot work the lights', async ({
  request,
}) => {
  const command = { deviceId: 'L04', patch: { power: true }, source: 'phone' }
  const evil = await request.post('/api/v1/commands', {
    data: command,
    headers: { Origin: 'http://evil.example' },
  })
  expect(evil.status()).toBe(403)
  expect(await evil.json()).toMatchObject({ code: 'forbidden' })
  const plain = await request.post('/api/v1/commands', {
    data: 'power=on',
    headers: { 'Content-Type': 'text/plain' },
  })
  expect(plain.status()).toBe(403) // a form or text body never reaches a handler
  const nameless = await request.get('/api/v1/health', { headers: { Host: 'rebind.example' } })
  expect(nameless.status()).toBe(403) // DNS-rebinding defence: unknown host names are refused
})

test('the phone and the panel share one light state across both room views', async ({
  browser,
  baseURL,
}) => {
  const problems = watchConsole(page)
  await page.goto('/#/')
  const lit = page.locator('.lit-room')
  await expect(lit).toHaveAttribute('data-view-id', 'main_iso')
  const panelL08 = page.locator('.lit-group__light[data-zone="L08"]')
  await expect(panelL08).toBeVisible()

  const phone = await browser.newContext({ baseURL, ...PHONE })
  const p = await phone.newPage()
  try {
    await p.goto('/#/')
    // The phone looks at the poster wall; the panel stays on the room view.
    await p.getByRole('button', { name: 'Posters', exact: true }).click()
    await expect(p.locator('.lit-room')).toHaveAttribute('data-view-id', 'poster_wall')
    await expect(lit).toHaveAttribute('data-view-id', 'main_iso')

    // After the restart above the infrared poster lights are unknown (toggle remotes): the
    // owner tells ROOM OS they are off, from the phone. The panel shows it at once.
    for (const [id, name] of [
      ['L08', 'Middle poster light'],
      ['L09', 'Left poster light'],
    ]) {
      const tag = p.locator(`.lit-tag[data-zone="${id}"]`)
      if (!/lit-tag--unknown/.test((await tag.getAttribute('class')) ?? '')) continue
      await p.locator(`.lc-row[data-device="${id}"] .lc-row__name`).click()
      const sheet = p.getByRole('dialog', { name })
      await sheet.getByRole('button', { name: 'It is off' }).click()
      await sheet.getByRole('button', { name: 'Close', exact: true }).click()
      await expect(sheet).toBeHidden()
      await expect(page.locator(`.lit-group__light[data-zone="${id}"]`)).toHaveClass(
        /lit-group__light--off/,
      )
    }

    // A scene from the phone turns the poster lights on: the panel's poster group follows.
    const run = await p.request.post('/api/v1/scenes/scene-poster-showcase/activate', {
      data: { source: 'phone' },
    })
    expect(run.ok()).toBe(true)
    await expect(panelL08).toHaveClass(/lit-group__light--on/)

    // The middle poster switched off on the phone: off on the panel, in the same view.
    const row = p.locator('.lc-row[data-device="L08"]')
    await row.getByRole('switch').click()
    await expect(panelL08).toHaveClass(/lit-group__light--off/)
    await expect(p.locator('.lit-tag[data-zone="L08"]')).toHaveClass(/lit-tag--off/)

    // A routine run on the service reaches both screens.
    const r = await p.request.post('/api/v1/routines/routine-lights-out/run', {
      data: { source: 'phone' },
    })
    expect(r.ok()).toBe(true)
    await expect(page.locator('.lit-group__light[data-zone="L09"]')).toHaveClass(
      /lit-group__light--off/,
    )
    await expect(p.locator('.lit-tag[data-zone="L09"]')).toHaveClass(/lit-tag--off/)
  } finally {
    await phone.close()
  }
  expect(problems).toEqual([])
})
