import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, layoutMode, openApp } from './fixtures'
import { MIN_TARGET } from './viewports'

async function unlock(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Unlock' }).click()
  const pad = page.getByRole('group', { name: 'Number pad' })
  for (const d of '1234') await pad.getByRole('button', { name: d, exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Unlock' }).click()
  await expect(page.getByRole('heading', { name: 'Display and sleep' })).toBeVisible()
}

test.describe('settings and more', () => {
  test('More leads to every section', async ({ page }) => {
    await openApp(page, '/more')
    await expect(page.getByText('Connected to the simulator')).toBeVisible()
    await page.getByRole('link', { name: /^Settings/ }).click()
    await expect(page.getByText('Settings are locked')).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('the owner PIN unlocks settings and a change is kept', async ({ page }) => {
    await openApp(page, '/settings')
    await unlock(page)
    await page
      .getByRole('group', { name: 'Sleep after on wall power' })
      .getByRole('button', { name: '5 min' })
      .click()
    await page.reload()
    await unlock(page)
    await expect(
      page.getByRole('group', { name: 'Sleep after on wall power' }).getByRole('button', {
        name: '5 min',
      }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  test('PIN keys and settings controls are large enough; nothing overflows', async ({ page }) => {
    await openApp(page, '/settings')
    const min = MIN_TARGET[await layoutMode(page)]!
    await page.getByRole('button', { name: 'Unlock' }).click()
    for (const b of await page.locator('.pin__key').all()) {
      const r = (await b.boundingBox())!
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(min - 0.5)
    }
    const pad = page.getByRole('group', { name: 'Number pad' })
    for (const d of '1234') await pad.getByRole('button', { name: d, exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Unlock' }).click()
    for (const b of await page
      .locator('.settings .switch, .settings .chip, .settings .form-choice .segmented__item')
      .all()) {
      const r = (await b.boundingBox())!
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(min - 0.5)
    }
    await expectNoHorizontalOverflow(page)
  })
})
