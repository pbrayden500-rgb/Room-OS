import { expect, test } from '@playwright/test'
import { EXPECTED_MODE, MIN_TARGET, type ViewportName } from './viewports'
import { expectNoHorizontalOverflow, layoutMode, openApp } from './fixtures'

const SECTIONS = ['Home', 'Devices', 'Scenes', 'Routines', 'More']

test.describe('application shell', () => {
  test('detects the layout mode for this viewport', async ({ page }, info) => {
    await openApp(page)
    expect(await layoutMode(page)).toBe(EXPECTED_MODE[info.project.name as ViewportName])
  })

  test('shows the global simulation indicator', async ({ page }) => {
    await openApp(page)
    await expect(page.locator('.sim-badge').first()).toBeVisible()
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
    const mode = await layoutMode(page)
    const min = MIN_TARGET[mode] ?? 40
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
