import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, layoutMode, openApp } from './fixtures'
import { MIN_TARGET } from './viewports'

test.describe('diagnostics', () => {
  test('a simulated hub outage shows on the Devices screen', async ({ page }) => {
    await openApp(page, '/diagnostics')
    await page.getByRole('switch', { name: 'RF bridge (provisional) online' }).click()
    await expect(
      page.getByRole('region', { name: 'Adapters and hubs' }).getByText('Offline'),
    ).toBeVisible()
    await page.goto(page.url().replace(/#.*$/, '#/devices'))
    await expect(page.locator('.device-card').filter({ hasText: /offline/i })).toHaveCount(4)
  })

  test('controls are large enough to touch and nothing overflows', async ({ page }) => {
    await openApp(page, '/diagnostics')
    const min = MIN_TARGET[await layoutMode(page)]!
    for (const b of await page.locator('.diagnostics .switch, .diagnostics .chip').all()) {
      const r = (await b.boundingBox())!
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(min - 0.5)
    }
    await expectNoHorizontalOverflow(page)
  })
})
