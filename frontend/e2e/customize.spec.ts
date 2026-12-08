import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, layoutMode, openApp } from './fixtures'
import { MIN_TARGET } from './viewports'

test.describe('customize', () => {
  test('choices apply at once and survive a reload', async ({ page }) => {
    await openApp(page, '/customize')
    await page.getByRole('radio', { name: 'Copper' }).click()
    await page.getByRole('switch', { name: 'High-contrast outlines' }).click()
    await page
      .getByRole('group', { name: 'Home widget' })
      .getByRole('button', { name: 'Climate' })
      .click()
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

  test('Home shows the chosen scenes in the chosen order', async ({ page }) => {
    await openApp(page, '/customize')
    await page.getByRole('switch', { name: 'Choose Home scenes myself' }).click()
    const items = page.getByRole('list', { name: 'Scenes on Home' }).getByRole('listitem')
    const second = ((await items.nth(1).textContent()) ?? '').replace(/^\d+\.\s*/, '').trim()
    await page.getByRole('button', { name: `Move ${second} up` }).click()
    await expect(items.first()).toContainText(second)

    await page.goto(page.url().replace(/#.*$/, '#/'))
    await expect(page.locator('.home-scenes .scene-tile').first()).toContainText(second)
  })

  test('controls are large enough to touch and nothing overflows', async ({ page }) => {
    await openApp(page, '/customize')
    const min = MIN_TARGET[await layoutMode(page)]!
    for (const b of await page
      .locator('.cu-accent, .form-row .switch, .form-choice .segmented__item, .customize .chip')
      .all()) {
      const r = (await b.boundingBox())!
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(min - 0.5)
    }
    await expectNoHorizontalOverflow(page)
  })
})
