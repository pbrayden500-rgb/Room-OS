import { expect, test } from '@playwright/test'
import { layoutMode, openApp } from './fixtures'
import { MIN_TARGET } from './viewports'

test.describe('assistant (simulated)', () => {
  test('a suggestion runs at once and says what was sent', async ({ page }) => {
    await openApp(page, '/assistant')
    await expect(page.getByText('Simulated · rule-based')).toBeVisible()
    await page.getByRole('button', { name: 'Turn off all lights' }).click()
    await expect(page.getByText(/^All lights off: sent to \d+/)).toBeVisible()
    await expect(page.locator('.chat-bubble--assistant').last()).toContainText('Simulated')
  })

  test('several named lights wait for Run', async ({ page }) => {
    await openApp(page, '/assistant')
    await page.getByLabel('Message the assistant').fill('Turn the ceiling lights on')
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByText('Waiting for Run')).toBeVisible()
    await page.getByRole('button', { name: 'Run', exact: true }).click()
    await expect(page.getByText('Central ceiling 1: sent.')).toBeVisible()
  })

  test('a routine request opens a draft in the editor', async ({ page }) => {
    await openApp(page, '/assistant')
    await page.getByRole('button', { name: 'Create a nighttime routine' }).click()
    await page.getByRole('button', { name: 'Review draft' }).click()
    await expect(page).toHaveURL(/#\/routines\/new$/)
    await expect(page.getByLabel('Name')).toHaveValue('Nighttime')
  })

  test('composer and suggestions are large enough to touch', async ({ page }) => {
    await openApp(page, '/assistant')
    const min = MIN_TARGET[await layoutMode(page)]!
    for (const b of await page.locator('.assistant__suggestions .chip, .assistant__send').all()) {
      const r = (await b.boundingBox())!
      expect(r.height).toBeGreaterThanOrEqual(min - 0.5)
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
