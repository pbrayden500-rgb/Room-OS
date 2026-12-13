import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, layoutMode, openApp } from './fixtures'
import { MIN_TARGET } from './viewports'

test.describe('devices and controls', () => {
  test('master power runs at once and offers Undo', async ({ page }) => {
    await openApp(page, '/devices')
    const master = page.getByRole('region', { name: 'All lights' })
    await master.getByRole('button', { name: 'On', exact: true }).click()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(page.getByText(/All lights on: sent to 8 · 1 skipped/)).toBeVisible()
    await expect(master).toContainText(/All 8 on|8 of 9 on/, { timeout: 5000 })
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(master).toContainText(/5 of 9 on/, { timeout: 5000 })
  })

  test('the attention filter lists only the light in an unknown state', async ({ page }) => {
    await openApp(page, '/devices')
    await page.getByRole('button', { name: /Needs attention/ }).click()
    await expect(page.locator('.device-card')).toHaveCount(1)
    await expect(page.locator('.device-card')).toHaveAttribute('data-device', 'L07')
  })

  test('a card opens the sheet; keys change brightness; Escape returns focus', async ({ page }) => {
    await openApp(page, '/devices')
    const open = page.locator('.device-card[data-device="L06"] .device-card__main')
    await open.click()
    const sheet = page.getByRole('dialog', { name: 'Under-bed LED strip' })
    await expect(sheet).toBeVisible()
    const slider = sheet.getByRole('slider', { name: 'Brightness' })
    await slider.focus()
    await page.keyboard.press('End')
    await expect(slider).toHaveAttribute('aria-valuenow', '100')
    await expect(sheet.getByText(/Confirmed: the light reported/)).toBeVisible({ timeout: 5000 })
    await expect(page.locator('.device-card[data-device="L06"]')).toContainText('100%')

    // Everything in the sheet fits on screen and is large enough to touch.
    await expectNoHorizontalOverflow(page)
    const box = (await sheet.boundingBox())!
    const vp = page.viewportSize()!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1)
    const min = MIN_TARGET[await layoutMode(page)]!
    for (const b of await sheet.locator('.chip, .swatch, .fill-slider').all()) {
      if (!(await b.isVisible())) continue
      const r = (await b.boundingBox())!
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(min - 0.5)
    }

    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    await expect(open).toBeFocused()
  })

  test('an unknown toggle light asks the user rather than guessing', async ({ page }) => {
    await openApp(page, '/devices')
    await page.locator('.device-card[data-device="L07"] .device-card__main').click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByText(/Controls unlock/)).toBeVisible()
    await sheet.getByRole('button', { name: 'It is off' }).click()
    await expect(sheet.getByText('Assumed').first()).toBeVisible()
    await expect(sheet.getByRole('switch')).toHaveAttribute('aria-checked', 'false')
  })

  test('a hotspot on Home opens the same sheet', async ({ page }) => {
    await openApp(page, '/', { query: 'room=placeholder' })
    await page.locator('.hotspot[data-device]').first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('groups are created and deleted with confirmation', async ({ page }) => {
    await openApp(page, '/devices')
    await page.getByRole('button', { name: 'New group' }).click()
    const sheet = page.getByRole('dialog', { name: 'New group' })
    await sheet.getByLabel('Name', { exact: true }).fill('Reading')
    await sheet.getByRole('checkbox', { name: /^Suspended desk light\b/ }).click()
    await sheet.getByRole('button', { name: 'Save group' }).click()
    await expect(page.getByRole('button', { name: /^Edit group Reading\b/ })).toBeVisible()

    await page.getByRole('button', { name: /^Edit group Reading\b/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toContainText('Delete the group “Reading”?')
    await confirm.getByRole('button', { name: 'Delete group' }).click()
    await expect(page.getByRole('button', { name: /^Edit group Reading\b/ })).toHaveCount(0)
  })
})
