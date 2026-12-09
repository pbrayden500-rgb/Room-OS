import { expect, type Page } from '@playwright/test'
import { MIN_TARGET } from './viewports'

/** Opens the app at a route with a fixed simulator seed. */
export async function openApp(
  page: Page,
  route = '/',
  opts: { kiosk?: boolean; query?: string } = {},
) {
  const params = new URLSearchParams({ setup: 'skip', seed: '7' })
  if (opts.kiosk) params.set('kiosk', '1')
  if (opts.query) for (const [k, v] of new URLSearchParams(opts.query)) params.set(k, v)
  await page.goto(`/?${params.toString()}#${route}`)
  await expect(page.locator('html')).toHaveAttribute('data-mode', /panel|phone|tablet|desktop/)
}

export async function layoutMode(page: Page): Promise<string> {
  return (await page.locator('html').getAttribute('data-mode')) ?? ''
}

/**
 * The smallest touch target for this layout, in CSS px: 9 mm on the panel (60 px at a
 * device scale of 1.25, 50 px on the compact panel at 1.5), the platform minimum elsewhere.
 */
export async function minTarget(page: Page): Promise<number> {
  const mode = await layoutMode(page)
  const compact = (await page.locator('html').getAttribute('data-compact')) === 'true'
  if (mode === 'panel' && compact) return 50
  return MIN_TARGET[mode] ?? 40
}

/** Asserts the page has no horizontal overflow (nothing widens the viewport). */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const el = document.scrollingElement ?? document.documentElement
    return el.scrollWidth - window.innerWidth
  })
  expect(overflow).toBeLessThanOrEqual(1)
}
