import { expect, test } from '@playwright/test'
import { openApp } from './fixtures'

test.describe('screen sleep and the wake-shield', () => {
  test('the touch that wakes the screen never sends a command', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-08T15:00:00') })
    await openApp(page, '/devices', { kiosk: true })
    const master = page.getByRole('region', { name: 'All lights' })
    await expect(master).toContainText('3 of 7 on')
    const off = master.getByRole('button', { name: 'Off', exact: true })

    // 2 minutes idle on wall power: dimmed at 90 s, then the ambient clock.
    await page.clock.fastForward(95_000)
    await expect(page.locator('html')).toHaveAttribute('data-display', 'dimmed')
    await page.clock.fastForward(30_000)
    await expect(page.locator('html')).toHaveAttribute('data-display', 'ambient')
    await expect(page.locator('.ambient__time')).toHaveText(/^\d{1,2}:02/)

    // Tap exactly where "Off" is: it only wakes the screen.
    const box = (await off.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page.locator('html')).toHaveAttribute('data-display', 'active')
    await page.clock.runFor(1000)
    await expect(page.locator('.wake-shield')).toHaveCount(0)
    await expect(page.getByText(/All lights off: sent/)).toHaveCount(0)
    await expect(master).toContainText('3 of 7 on')

    // Awake: the next tap works.
    await off.click()
    await expect(page.getByText(/All lights off: sent/)).toBeVisible()
  })

  test('a dimmed screen also swallows the first tap', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-08T15:00:00') })
    await openApp(page, '/devices', { kiosk: true })
    const master = page.getByRole('region', { name: 'All lights' })
    await page.clock.fastForward(95_000)
    await expect(page.locator('html')).toHaveAttribute('data-display', 'dimmed')
    await master.getByRole('button', { name: 'On', exact: true }).click({ force: true })
    await page.clock.runFor(1000)
    await expect(page.getByText(/All lights on: sent/)).toHaveCount(0)
  })
})
