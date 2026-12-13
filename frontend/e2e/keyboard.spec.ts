import { expect, test } from '@playwright/test'

test('the kiosk types with its on-screen keyboard', async ({ page }) => {
  await page.goto('/?seed=7&kiosk=1#/settings')
  await page.getByLabel('Room name').click()
  const osk = page.getByRole('group', { name: 'On-screen keyboard' })
  await expect(osk).toBeVisible()
  for (let i = 0; i < 12; i++) await osk.getByRole('button', { name: 'Delete' }).click()
  // An empty field starts with Shift on, like a phone keyboard.
  await expect(osk.getByRole('button', { name: 'Shift' })).toHaveAttribute('aria-pressed', 'true')
  for (const k of 'Loft') await osk.getByRole('button', { name: k, exact: true }).click()
  await expect(page.getByLabel('Room name')).toHaveValue('Loft')
  await osk.getByRole('button', { name: 'Done' }).click()
  await expect(osk).toHaveCount(0)
})

test('the kiosk keyboard submits a form with its Enter key', async ({ page }) => {
  await page.goto('/?seed=7&kiosk=1#/devices')
  await page.locator('.device-card[data-device="L06"] .device-card__main').click()
  const sheet = page.getByRole('dialog', { name: 'Under-bed LED strip' })
  await sheet.getByRole('button', { name: 'Name and location' }).click()
  const name = sheet.getByLabel(/^Name/)
  await name.click()
  const osk = page.getByRole('group', { name: 'On-screen keyboard' })
  await expect(osk).toBeVisible()
  await osk.getByRole('button', { name: 'Space' }).click()
  for (const k of 'two') await osk.getByRole('button', { name: k, exact: true }).click()
  await expect(name).toHaveValue('Under-bed LED strip two')
  await osk.getByRole('button', { name: 'Done' }).click()
  await expect(sheet.getByRole('status')).toHaveText('Saved.')
})
