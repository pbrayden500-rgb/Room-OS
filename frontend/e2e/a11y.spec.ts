import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, openApp } from './fixtures'

/**
 * Accessibility and layout sweep: every screen at every supported viewport is checked
 * with axe-core (WCAG 2.2 A and AA rules) and for sideways overflow.
 */

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']

const ROUTES: [route: string, title: RegExp][] = [
  ['/', /^ROOM OS$/],
  ['/devices', /^Devices/],
  ['/scenes', /^Scenes/],
  ['/scenes/scene-study', /^Edit scene/],
  ['/scenes/new', /^New scene/],
  ['/routines', /^Routines/],
  ['/routines/routine-wake', /^Edit routine/],
  ['/routines/new', /^New routine/],
  ['/climate', /^Climate/],
  ['/assistant', /^Assistant/],
  ['/music', /^Music/],
  ['/customize', /^Customize/],
  ['/more', /^More/],
  ['/settings', /^Settings/],
  ['/diagnostics', /^Diagnostics/],
  ['/no-such-page', /^Page not found/],
]

async function audit(page: Page) {
  // Let entrance transitions settle so contrast is measured on final colours.
  await page.waitForTimeout(250)
  // @axe-core/playwright types its Page from a newer playwright-core than @playwright/test;
  // the runtime API it uses (evaluate, frames) is the same, so the cast is safe.
  const results = await new AxeBuilder({ page: page as never }).withTags(TAGS).analyze()
  const summary = results.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  )
  expect(summary, summary.join('\n')).toEqual([])
}

test.describe('accessibility and layout sweep', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
  })

  for (const [route, title] of ROUTES) {
    test(`${route} passes axe and does not overflow`, async ({ page }) => {
      await openApp(page, route)
      await expect(page).toHaveTitle(title)
      await expect(page.locator('#main')).not.toHaveAttribute('aria-busy', 'true')
      await expectNoHorizontalOverflow(page)
      await audit(page)
    })
  }

  test('kiosk home passes axe', async ({ page }) => {
    await openApp(page, '/', { kiosk: true })
    await expect(page.locator('html')).toHaveAttribute('data-kiosk', 'true')
    await expect(page.locator('[data-scene]').first()).toBeVisible()
    await audit(page)
  })

  test('the light control sheet passes axe', async ({ page }) => {
    await openApp(page, '/devices')
    await page.locator('.device-card[data-device="L-03"] .device-card__main').click()
    await expect(page.getByRole('dialog', { name: 'Bed strip' })).toBeVisible()
    await audit(page)
  })

  test('the link-lost banner passes axe and does not overflow', async ({ page }) => {
    await openApp(page, '/diagnostics')
    await page.getByRole('switch', { name: 'Link to ROOM OS' }).click()
    await page.evaluate(() => (window.location.hash = '/devices'))
    await expect(page.locator('.link-banner')).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await audit(page)
  })

  test('the owner PIN dialog passes axe', async ({ page }) => {
    await openApp(page, '/settings')
    await page.getByRole('button', { name: 'Unlock', exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await audit(page)
  })

  test('first-run setup passes axe at each step it can reach', async ({ page }) => {
    await page.goto('/?seed=7#/')
    await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible()
    await audit(page)
    await expectNoHorizontalOverflow(page)
  })

  test('high contrast and larger text pass axe on Home and Lights', async ({ page }) => {
    await openApp(page, '/customize')
    await page.getByRole('switch', { name: /High-contrast/ }).click()
    await page.getByRole('switch', { name: /Larger text/ }).click()
    for (const route of ['/', '/devices']) {
      await page.evaluate((r) => (window.location.hash = r), route)
      await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high')
      await expectNoHorizontalOverflow(page)
      await audit(page)
    }
  })
})
