import { expect, type Page } from '@playwright/test'

/** Opens the app at a route with first-run setup skipped and a fixed simulator seed. */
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

/** Asserts the page has no horizontal overflow (nothing widens the viewport). */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const el = document.scrollingElement ?? document.documentElement
    return el.scrollWidth - window.innerWidth
  })
  expect(overflow).toBeLessThanOrEqual(1)
}
