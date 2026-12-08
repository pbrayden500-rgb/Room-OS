import { expect, test } from '@playwright/test'
import { layoutMode, openApp } from './fixtures'
import { MIN_TARGET } from './viewports'

test.describe('routines', () => {
  test('the list shows each routine and its switch works', async ({ page }) => {
    await openApp(page, '/routines')
    const sunset = page.locator('[data-routine="routine-sunset"]')
    await expect(sunset).toContainText('Sunset glow')
    const sw = page.getByRole('switch', { name: 'Sunset glow enabled' })
    await expect(sw).toHaveAttribute('aria-checked', 'false')
    await sw.click()
    await expect(sw).toHaveAttribute('aria-checked', 'true')
    await expect(sunset).toContainText('Active')
  })

  test('create a routine, find it in the list, then delete it', async ({ page }) => {
    await openApp(page, '/routines')
    await page.getByRole('button', { name: 'New routine' }).click()
    await expect(page).toHaveURL(/#\/routines\/new$/)
    await page.getByLabel('Name').fill('Evening read')
    await page.getByRole('button', { name: 'Time hour up' }).click()
    await page.getByRole('button', { name: 'Run a scene' }).click()
    await page.getByRole('button', { name: 'Save routine' }).click()
    await expect(page).toHaveURL(/#\/routines$/)
    const made = page.getByRole('button', { name: /^Evening read\./ })
    await expect(made).toBeVisible()
    await made.click()
    await page.getByRole('button', { name: 'Delete' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete routine' }).click()
    await expect(page).toHaveURL(/#\/routines$/)
    await expect(page.getByRole('button', { name: /^Evening read\./ })).toHaveCount(0)
  })

  test('leaving with unsaved changes asks first', async ({ page }) => {
    await openApp(page, '/routines/routine-wake')
    await page.getByRole('button', { name: 'Time minute up' }).click()
    await page.getByRole('button', { name: 'Cancel' }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toContainText('Discard changes to this routine?')
    await dialog.getByRole('button', { name: 'Keep editing' }).click()
    await expect(page).toHaveURL(/#\/routines\/routine-wake$/)
  })

  test('editor controls are large enough to touch and fit the screen', async ({ page }) => {
    await openApp(page, '/routines/routine-lights-out')
    const min = MIN_TARGET[await layoutMode(page)]!
    for (const b of await page.locator('.day-chip, .time-stepper button, .re__bar .btn').all()) {
      const r = (await b.boundingBox())!
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(min - 0.5)
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
