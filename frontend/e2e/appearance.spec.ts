import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, minTarget, openApp } from './fixtures'

test.describe('settings › appearance', () => {
  test('choices apply at once and survive a reload', async ({ page }) => {
    await openApp(page, '/settings?tab=appearance')
    await page.getByRole('radio', { name: 'Copper' }).click()
    await page.getByRole('switch', { name: 'High-contrast outlines' }).click()
    const html = page.locator('html')
    await expect(html).toHaveAttribute('data-accent', 'copper')
    await expect(html).toHaveAttribute('data-contrast', 'high')

    await page.reload()
    await expect(page.getByRole('radio', { name: 'Copper' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await expect(html).toHaveAttribute('data-contrast', 'high')
  })

  test('controls are large enough to touch and nothing overflows', async ({ page }) => {
    await openApp(page, '/settings?tab=appearance')
    const min = await minTarget(page)
    for (const b of await page
      .locator('.cu-accent, .form-row .switch, .form-choice .segmented__item, .customize .chip')
      .all()) {
      const r = (await b.boundingBox())!
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(min - 0.5)
    }
    await expectNoHorizontalOverflow(page)
  })
})
