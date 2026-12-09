import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, minTarget, openApp } from './fixtures'

test.describe('settings', () => {
  test('opens without a PIN and a change is kept', async ({ page }) => {
    await openApp(page, '/settings')
    await expect(page.getByRole('heading', { name: 'Display and sleep' })).toBeVisible()
    await expect(page.getByText(/Owner PIN|Unlock|locked/)).toHaveCount(0)
    await page
      .getByRole('group', { name: 'Sleep after on wall power' })
      .getByRole('button', { name: '5 min' })
      .click()
    await page.reload()
    await expect(
      page.getByRole('group', { name: 'Sleep after on wall power' }).getByRole('button', {
        name: '5 min',
      }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  test('the old More, Customize and Diagnostics addresses open the right tab', async ({ page }) => {
    await openApp(page, '/more')
    await expect(page.getByRole('heading', { name: 'Display and sleep' })).toBeVisible()
    await openApp(page, '/customize')
    await expect(page.getByRole('radiogroup', { name: 'Accent colour' })).toBeVisible()
    await openApp(page, '/diagnostics')
    await expect(page.getByRole('region', { name: 'Adapters and hubs' })).toBeVisible()
    await openApp(page, '/setup')
    await expect(page.locator('.lc-row').first()).toBeVisible()
  })

  test('settings controls are large enough; nothing overflows', async ({ page }) => {
    await openApp(page, '/settings')
    const min = await minTarget(page)
    for (const b of await page
      .locator('.settings .switch, .settings .chip, .settings .form-choice .segmented__item')
      .all()) {
      const r = (await b.boundingBox())!
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(min - 0.5)
    }
    await expectNoHorizontalOverflow(page)
  })
})
