import { expect, test } from '@playwright/test'
import { layoutMode, openApp } from './fixtures'
import { MIN_TARGET } from './viewports'

test.describe('music sync (simulated)', () => {
  test('starts and stops, labelled simulated', async ({ page }) => {
    await openApp(page, '/music')
    await expect(page.getByText(/No audio is captured/)).toBeVisible()
    await page.getByRole('button', { name: 'Start' }).click()
    await expect(page.getByText(/Music sync started on 1 light \(simulated signal\)/)).toBeVisible()
    await expect(page.getByRole('heading', { name: /Running · Pulse/ })).toBeVisible()
    await page.getByRole('button', { name: 'Stop' }).click()
    await expect(page.getByText(/Music sync stopped/)).toBeVisible()
  })

  test('strobe is unavailable with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openApp(page, '/music')
    await expect(page.getByRole('button', { name: 'Strobe' })).toBeDisabled()
  })

  test('controls are large enough to touch and nothing overflows', async ({ page }) => {
    await openApp(page, '/music')
    const min = MIN_TARGET[await layoutMode(page)]!
    for (const b of await page
      .locator('.music__start, .music__effects .chip, .music-light .switch')
      .all()) {
      const r = (await b.boundingBox())!
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(min - 0.5)
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
