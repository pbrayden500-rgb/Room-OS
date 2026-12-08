import { expect, test, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, layoutMode } from './fixtures'
import { MIN_TARGET } from './viewports'

async function choosePin(page: Page, pin: string) {
  await page.getByRole('button', { name: 'Choose PIN' }).click()
  const pad = page.getByRole('group', { name: 'Number pad' })
  for (const d of pin) await pad.getByRole('button', { name: d, exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Next' }).click()
  for (const d of pin) await pad.getByRole('button', { name: d, exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Use this PIN' }).click()
}

test.describe('first-run setup', () => {
  test('runs once, then the app opens on Home', async ({ page }) => {
    await page.goto('/?seed=7#/')
    await expect(page.getByRole('heading', { name: 'Welcome to ROOM OS' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    const min = MIN_TARGET[await layoutMode(page)]!
    for (const b of await page.locator('.setup__actions .btn').all()) {
      const r = (await b.boundingBox())!
      expect(r.height).toBeGreaterThanOrEqual(min - 0.5)
    }
    await page.getByRole('button', { name: 'Start in simulation' }).click()
    await page.getByLabel('Room name').fill('Studio')
    await choosePin(page, '2468')
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByText('7 simulated · 0 real')).toBeVisible()
    await page.getByRole('button', { name: 'Finish setup' }).click()
    await expect(page).toHaveURL(/#\/$/)
    await page.reload()
    await expect(page).toHaveURL(/#\/$/)
    await expect(page.getByRole('heading', { name: 'Welcome to ROOM OS' })).toHaveCount(0)
  })

  test('the kiosk types with its on-screen keyboard', async ({ page }) => {
    await page.goto('/?seed=7&kiosk=1#/setup')
    await page.getByRole('button', { name: 'Start in simulation' }).click()
    await page.getByLabel('Room name').click()
    const osk = page.getByRole('group', { name: 'On-screen keyboard' })
    await expect(osk).toBeVisible()
    for (let i = 0; i < 7; i++) await osk.getByRole('button', { name: 'Delete' }).click()
    // An empty field starts with Shift on, like a phone keyboard.
    await expect(osk.getByRole('button', { name: 'Shift' })).toHaveAttribute('aria-pressed', 'true')
    for (const k of 'Loft') await osk.getByRole('button', { name: k, exact: true }).click()
    await expect(page.getByLabel('Room name')).toHaveValue('Loft')
    await osk.getByRole('button', { name: 'Done' }).click()
    await expect(osk).toHaveCount(0)
  })
})

test('the kiosk keyboard submits a form with its Enter key', async ({ page }) => {
  await page.goto('/?setup=skip&seed=7&kiosk=1#/devices')
  await page.locator('.device-card[data-device="L-03"] .device-card__main').click()
  const sheet = page.getByRole('dialog', { name: 'Bed strip' })
  await sheet.getByRole('button', { name: 'Name and location' }).click()
  const name = sheet.getByLabel(/^Name/)
  await name.click()
  const osk = page.getByRole('group', { name: 'On-screen keyboard' })
  await expect(osk).toBeVisible()
  await osk.getByRole('button', { name: 'Space' }).click()
  for (const k of 'two') await osk.getByRole('button', { name: k, exact: true }).click()
  await expect(name).toHaveValue('Bed strip two')
  await osk.getByRole('button', { name: 'Done' }).click()
  await expect(sheet.getByRole('status')).toHaveText('Saved.')
})
