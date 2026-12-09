import { expect, test } from '@playwright/test'
import { EXPECTED_MODE, type ViewportName } from './viewports'
import { expectNoHorizontalOverflow, layoutMode, minTarget, openApp } from './fixtures'

const SECTIONS = ['Home', 'Devices', 'Scenes', 'Routines', 'Settings']

test.describe('application shell', () => {
  test('detects the layout mode for this viewport', async ({ page }, info) => {
    await openApp(page)
    expect(await layoutMode(page)).toBe(EXPECTED_MODE[info.project.name as ViewportName])
  })

  test('shows the global simulation indicator', async ({ page }) => {
    await openApp(page)
    await expect(page.locator('.sim-badge').first()).toBeVisible()
  })

  test('opens on Home with no setup, PIN or sign-in screen', async ({ page }) => {
    await page.goto('/?seed=7#/')
    await expect(page.locator('.lc-row').first()).toBeVisible()
    await expect(page.getByText(/Welcome to ROOM OS|Owner PIN|Sign in/)).toHaveCount(0)
  })

  test('navigates between the main sections', async ({ page }) => {
    await openApp(page)
    const nav = page.getByRole('navigation', { name: 'Main' })
    for (const name of SECTIONS) {
      await nav.getByRole('link', { name }).click()
      await expect(nav.getByRole('link', { name })).toHaveAttribute('aria-current', 'page')
      await expectNoHorizontalOverflow(page)
    }
  })

  test('the panel, tablet and desktop use one horizontal top bar with climate', async ({
    page,
  }) => {
    await openApp(page)
    const mode = await layoutMode(page)
    test.skip(mode === 'phone', 'Phones keep the tab bar or the side rail')
    const bar = page.locator('.topbar')
    await expect(bar.getByRole('navigation', { name: 'Main' })).toBeVisible()
    await expect(page.locator('.rail')).toHaveCount(0)
    if (mode === 'panel' && (await page.locator('html').getAttribute('data-compact')) !== 'true') {
      // The standard 1280 × 720 touchscreen keeps both the icon and the word on every tab.
      const items = bar.locator('.nav-item')
      for (let i = 0; i < (await items.count()); i++) {
        await expect(items.nth(i).locator('svg')).toBeVisible()
        await expect(items.nth(i).locator('.nav-item__label')).toBeVisible()
      }
    }
    // Screen-reader-only words sit between the visible values; browsers may add spaces there.
    const climate = bar.getByRole('link', { name: /^Climate:\s+\S+ °F\s*,\s*humidity\s+\d+ %/ })
    await expect(climate).toBeVisible()
    await climate.click()
    await expect(page).toHaveURL(/#\/climate$/)
  })

  test('removed features have no screens: their old addresses show page not found', async ({
    page,
  }) => {
    for (const path of ['/assistant', '/music']) {
      await openApp(page, path)
      await expect(page.getByText('This page does not exist')).toBeVisible()
    }
  })

  test('navigation targets meet the minimum touch size for the mode', async ({ page }) => {
    await openApp(page)
    const min = await minTarget(page)
    const links = page.getByRole('navigation', { name: 'Main' }).getByRole('link')
    const count = await links.count()
    expect(count).toBeGreaterThanOrEqual(5)
    for (let i = 0; i < count; i++) {
      const box = await links.nth(i).boundingBox()
      expect(box, `nav link ${i}`).not.toBeNull()
      expect(Math.round(box!.height)).toBeGreaterThanOrEqual(min)
      expect(Math.round(box!.width)).toBeGreaterThanOrEqual(min)
    }
  })
})
