import { expect, test, type Page } from '@playwright/test'
import { MIN_TARGET } from './viewports'
import { layoutMode, openApp } from './fixtures'
import manifest from '../src/room/placeholder-room.json' with { type: 'json' }

const front = manifest.viewpoints.find((v) => v.id === 'front')!
const bedSpot = front.hotspots.find((h) => h.deviceId === 'L06')!

/** Every single (unclustered, unpinned) hotspot: its centre and its manifest position. */
async function alignment(page: Page) {
  const stage = (await page.locator('.room-view__stage').boundingBox())!
  const spots = page.locator('.hotspot[data-device]:not(.is-pinned)')
  const n = await spots.count()
  expect(n).toBeGreaterThan(0)
  const out: Array<{ id: string; dx: number; dy: number }> = []
  for (let i = 0; i < n; i++) {
    const el = spots.nth(i)
    const id = (await el.getAttribute('data-device'))!
    const b = (await el.boundingBox())!
    const h = front.hotspots.find((x) => x.deviceId === id)!
    out.push({
      id,
      dx: Math.abs(b.x + b.width / 2 - (stage.x + h.x * stage.width)),
      dy: Math.abs(b.y + b.height / 2 - (stage.y + h.y * stage.height)),
    })
  }
  return out
}

/** A device with its own hotspot and a known on/off state. */
async function singleKnownDevice(page: Page): Promise<string> {
  const spots = page.locator('.hotspot[data-device]')
  for (let i = 0; i < (await spots.count()); i++) {
    const label = (await spots.nth(i).getAttribute('aria-label')) ?? ''
    if (/, (on|off)\b/.test(label)) return (await spots.nth(i).getAttribute('data-device'))!
  }
  throw new Error('no single hotspot with a known state')
}

/** "on" or "off", read from the hotspot's accessible name. */
async function shownPower(page: Page, id: string): Promise<string> {
  const label = (await page.locator(`.hotspot[data-device="${id}"]`).getAttribute('aria-label'))!
  return /, on\b/.test(label) ? 'on' : 'off'
}

/** These tests cover the CSS-layer room (a manifest without a lighting package). */
const PLACEHOLDER = { query: 'room=placeholder' }

test.describe('room view', () => {
  test('shows the placeholder artwork with surface light layers and hotspots', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await openApp(page, '/', PLACEHOLDER)
    const view = page.getByRole('region', { name: 'Room view' })
    await expect(view).toBeVisible()
    await expect(view.locator('img.room-css__bg').first()).toHaveJSProperty('complete', true)
    expect(
      await view
        .locator('img.room-css__bg')
        .first()
        .evaluate((i: HTMLImageElement) => i.naturalWidth),
    ).toBe(1536)
    await expect(view.locator('.room-light')).toHaveCount(10)
    await expect(view.getByText('Placeholder art')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('hotspot touch targets meet the minimum size and stay inside the view', async ({ page }) => {
    await openApp(page, '/', PLACEHOLDER)
    const min = MIN_TARGET[await layoutMode(page)] ?? 40
    const canvas = (await page.locator('.room-view__canvas').boundingBox())!
    const spots = page.locator('.hotspot')
    const n = await spots.count()
    expect(n).toBeGreaterThan(0)
    for (let i = 0; i < n; i++) {
      const b = (await spots.nth(i).boundingBox())!
      expect(Math.round(b.width)).toBeGreaterThanOrEqual(Math.min(min, 44))
      expect(b.x + b.width / 2).toBeGreaterThanOrEqual(canvas.x)
      expect(b.x + b.width / 2).toBeLessThanOrEqual(canvas.x + canvas.width)
      expect(b.y + b.height / 2).toBeGreaterThanOrEqual(canvas.y)
      expect(b.y + b.height / 2).toBeLessThanOrEqual(canvas.y + canvas.height)
    }
  })

  test('hotspots stay aligned with the artwork when the window is resized', async ({ page }) => {
    await openApp(page, '/', PLACEHOLDER)
    for (const a of await alignment(page)) {
      expect(a.dx, a.id).toBeLessThanOrEqual(1.5)
      expect(a.dy, a.id).toBeLessThanOrEqual(1.5)
    }
    const vp = page.viewportSize()!
    await page.setViewportSize({
      width: Math.round(vp.width * 0.85),
      height: Math.round(vp.height * 0.9),
    })
    await page.waitForTimeout(200)
    for (const a of await alignment(page)) {
      expect(a.dx, a.id).toBeLessThanOrEqual(1.5)
      expect(a.dy, a.id).toBeLessThanOrEqual(1.5)
    }
  })

  test('tapping a hotspot selects the light and opens its controls', async ({ page }) => {
    await openApp(page, '/', PLACEHOLDER)
    const id = await singleKnownDevice(page)
    const spot = page.locator(`.hotspot[data-device="${id}"]`)
    const name = (await spot.getAttribute('aria-label'))!.split(',')[0]!
    await spot.click()
    await expect(spot).toHaveAttribute('aria-current', 'true')
    await expect(page.getByRole('dialog', { name })).toBeVisible()
  })

  test('long-press on a hotspot toggles the light; a short tap does not', async ({ page }) => {
    await openApp(page, '/', PLACEHOLDER)
    const id = await singleKnownDevice(page)
    const before = await shownPower(page, id)
    const after = before === 'on' ? 'off' : 'on'
    const b = (await page.locator(`.hotspot[data-device="${id}"]`).boundingBox())!
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(200)
    await page.mouse.up()
    expect(await shownPower(page, id)).toBe(before)
    // A short tap opens the light's sheet; close it before pressing again.
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(800)
    await page.mouse.up()
    await expect.poll(() => shownPower(page, id)).toBe(after)
  })

  test('crowded hotspots merge into a cluster with a picker', async ({ page }, info) => {
    test.skip(
      info.project.name === 'desktop',
      'The desktop room view is large enough for every hotspot',
    )
    await openApp(page, '/', PLACEHOLDER)
    const cluster = page.locator('.hotspot--cluster').first()
    await expect(cluster).toBeVisible()
    await cluster.click()
    const picker = page.getByRole('group', { name: 'Choose a light' })
    await expect(picker).toBeVisible()
    const first = picker.getByRole('button').first()
    await expect(first).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(picker).toBeHidden()
  })

  test('the list view is always available, and replaces the image if it fails', async ({
    page,
  }) => {
    await page.route('**/room/placeholder/*.webp', (r) => r.abort())
    await openApp(page, '/', PLACEHOLDER)
    await expect(page.getByText('The room image could not be loaded')).toBeVisible()
    await expect(
      page.getByRole('list', { name: 'Lights in this room' }).getByRole('listitem'),
    ).toHaveCount(9)
  })

  test('static quality draws the room on one canvas', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('roomos:prefs.v1', JSON.stringify({ roomQuality: 'static' }))
    })
    await openApp(page, '/', PLACEHOLDER)
    const canvas = page.locator('canvas.room-canvas')
    await expect(canvas).toBeVisible()
    await expect(canvas).toHaveAttribute('data-drawn', 'true')
    // The bed strip is on: its glow is brighter than the unlit wall beside it.
    const lum = await canvas.evaluate((c: HTMLCanvasElement, spot) => {
      const ctx = c.getContext('2d')!
      const px = (x: number, y: number) => {
        const d = ctx.getImageData(Math.round(x * c.width), Math.round(y * c.height), 1, 1).data
        return d[0]! + d[1]! + d[2]!
      }
      return { glow: px(spot.x, spot.y - 0.03), wall: px(spot.x, 0.25) }
    }, bedSpot)
    expect(lum.glow).toBeGreaterThan(lum.wall)
    await expect(page.locator('.room-light')).toHaveCount(0)
  })
})
