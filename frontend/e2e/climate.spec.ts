import { expect, test } from '@playwright/test'
import { layoutMode, openApp } from './fixtures'
import { MIN_TARGET } from './viewports'

test.describe('climate', () => {
  test('shows current values, both charts and the simulated label', async ({ page }) => {
    await openApp(page, '/climate')
    await expect(page.locator('.climate-now--hero .climate-now__value')).toHaveText(/\d+\.\d °F/)
    await expect(page.locator('.climate-chart')).toHaveCount(2)
    await expect(page.locator('.climate-chart__line')).toHaveCount(2)
    await expect(page.locator('.climate__note')).toContainText('Generated readings, not measured')
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('touching the chart reads a value; the keyboard does too', async ({ page }) => {
    await openApp(page, '/climate')
    const readout = page.locator('.climate-charts__readout')
    await expect(readout).toContainText('Latest')
    const svg = page.locator('.climate-chart svg').first()
    const box = (await svg.boundingBox())!
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.up()
    await expect(readout).not.toContainText('Latest')
    await expect(page.locator('.climate-chart__cross')).toHaveCount(2)
    const slider = page.getByRole('slider', { name: /Climate history/ })
    await slider.focus()
    await page.keyboard.press('End')
    await expect(slider).toHaveAttribute('aria-valuenow', /\d+/)
  })

  test('period and table view controls work and are large enough', async ({ page }) => {
    await openApp(page, '/climate')
    const min = MIN_TARGET[await layoutMode(page)]!
    for (const b of await page.locator('.climate__filters .segmented__item').all()) {
      const r = (await b.boundingBox())!
      // Segmented items sit inside a 3 px padded pill (DESIGN_SYSTEM §6).
      expect(r.height).toBeGreaterThanOrEqual(min - 8.5)
    }
    await page.getByRole('button', { name: '30 days' }).click()
    await expect(page.getByText(/^Over the last 30 days/)).toBeAttached()
    await page.getByRole('button', { name: 'Table' }).click()
    await expect(page.getByRole('table')).toBeVisible()
    expect(await page.getByRole('row').count()).toBeGreaterThan(25)
  })
})
