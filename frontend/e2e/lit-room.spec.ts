import { expect, test, type Page } from '@playwright/test'
import pkg from '../public/room/synthetic/dashboard.json' with { type: 'json' }
import { openApp } from './fixtures'

/**
 * The bedroom lighting package (here the synthetic test package, never the owner's artwork):
 * WebGL compositing, the Room and Posters views, markers, hit areas and the poster group,
 * all driven by the one RoomApi state. Visual accuracy against the shader is in
 * room-verify.spec.ts; the real-artwork comparison runs only on the owner's machine.
 */

const main = pkg.views.main_iso.zones as Record<string, { marker?: { anchor_norm: number[] } }>

/** Mean luminance of the room canvas (the drawing buffer is preserved). */
async function canvasMean(page: Page): Promise<number> {
  return page.locator('canvas.lit-room__canvas').evaluate((c: HTMLCanvasElement) => {
    const g = document.createElement('canvas')
    g.width = c.width
    g.height = c.height
    const x = g.getContext('2d')!
    x.drawImage(c, 0, 0)
    const d = x.getImageData(0, 0, g.width, g.height).data
    let s = 0
    for (let i = 0; i < d.length; i += 4) s += d[i]! + d[i + 1]! + d[i + 2]!
    return s / (d.length / 4) / 3
  })
}

async function drawn(page: Page) {
  const room = page.locator('.lit-room')
  await expect(room).toHaveAttribute('data-render', 'webgl')
  await expect(page.locator('canvas.lit-room__canvas')).toHaveCSS('opacity', '1')
}

/** Taps the room at a normalized point of the square artwork. */
async function tapAt(page: Page, x: number, y: number) {
  const b = (await page.locator('.lit-room__frame').boundingBox())!
  await page.mouse.click(b.x + x * b.width, b.y + y * b.height)
}

test.describe('lit bedroom room view', () => {
  test('draws the package with WebGL and changes with the lights', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await openApp(page, '/')
    await drawn(page)
    const master = page.getByRole('group', { name: 'All lights' })
    await master.getByRole('button', { name: 'Off', exact: true }).click()
    await expect.poll(() => canvasMean(page), { timeout: 5000 }).toBeLessThan(60)
    const off = await canvasMean(page)
    await master.getByRole('button', { name: 'On', exact: true }).click()
    await expect.poll(() => canvasMean(page), { timeout: 5000 }).toBeGreaterThan(off + 5)
    expect(errors).toEqual([])
  })

  test('a status marker opens the light it shows', async ({ page }) => {
    await openApp(page, '/')
    await drawn(page)
    const [x, y] = main.L02!.marker!.anchor_norm as [number, number]
    await tapAt(page, x, y)
    const sheet = page.getByRole('dialog', { name: 'Suspended desk light' })
    await expect(sheet).toBeVisible()
    await expect(sheet.getByRole('slider', { name: 'Brightness' })).toBeVisible()
  })

  test('the hit mask selects the under-bed strip', async ({ page }) => {
    await openApp(page, '/')
    await drawn(page)
    const [x, y] = pkg.views.main_iso.zones.L06.hotspot_norm as [number, number]
    await tapAt(page, x, y)
    await expect(page.getByRole('dialog', { name: 'Under-bed LED strip' })).toBeVisible()
  })

  test('every light in view can be reached from the keyboard', async ({ page }) => {
    await openApp(page, '/')
    await drawn(page)
    const zones = await page
      .locator('.lit-hotspot')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-zone')))
    expect(zones.sort()).toEqual(['L01', 'L02', 'L03', 'L04', 'L05', 'L06'])
    await page.locator('.lit-hotspot[data-zone="L05"]').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Monitor LED bars' })).toBeVisible()
  })

  test('the main view groups the poster lights left to right and has no poster markers', async ({
    page,
  }) => {
    await openApp(page, '/')
    await drawn(page)
    const group = page.getByRole('group', { name: /^Poster wall/ })
    const ids = await group
      .locator('.lit-group__light')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-zone')))
    expect(ids).toEqual(['L09', 'L08', 'L07'])
    await expect(page.locator('.lit-mark text', { hasText: /L0[789]/ })).toHaveCount(0)
    await group.getByRole('button', { name: /^L09 Left/ }).click()
    await expect(page.getByRole('dialog', { name: 'Left poster light' })).toBeVisible()
  })

  test('the poster view shows L09, L08, L07 from left to right and keeps the state', async ({
    page,
  }) => {
    await openApp(page, '/')
    await drawn(page)
    await page.getByRole('button', { name: /^Poster wall/ }).click()
    await expect(page.locator('.lit-room')).toHaveAttribute('data-view-id', 'poster_wall')
    await drawn(page)
    const xs: Record<string, number> = {}
    for (const z of ['L09', 'L08', 'L07']) {
      xs[z] = (await page.locator(`.lit-tag[data-zone="${z}"]`).boundingBox())!.x
    }
    expect(xs.L09).toBeLessThan(xs.L08!)
    expect(xs.L08).toBeLessThan(xs.L07!)
    // Switch the middle poster off here; the room view shows the same state.
    await page.locator('.lit-tag[data-zone="L08"]').click()
    const sheet = page.getByRole('dialog', { name: 'Middle poster light' })
    await sheet.getByRole('switch').click()
    await sheet.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(page.locator('.lit-tag[data-zone="L08"]')).toHaveClass(/lit-tag--off/)
    await page.getByRole('button', { name: 'Room', exact: true }).click()
    await expect(page.locator('.lit-group__light[data-zone="L08"]')).toHaveClass(
      /lit-group__light--off/,
    )
  })

  test('unknown lights are marked and add no light', async ({ page }) => {
    await openApp(page, '/')
    await drawn(page)
    // L07 starts unknown in the simulator (a toggle remote with no known state).
    await expect(page.locator('.lit-group__light[data-zone="L07"]')).toHaveClass(
      /lit-group__light--unknown/,
    )
    await expect(page.locator('.lc-row[data-device="L07"]')).toContainText('Unknown')
  })

  test('scenes drive the picture through the same state', async ({ page }) => {
    await openApp(page, '/scenes')
    await page.getByRole('button', { name: /^Run Movie night/ }).click()
    await page.getByRole('link', { name: 'Home' }).first().click()
    await drawn(page)
    await expect(page.locator('.lit-group__light[data-zone="L09"]')).toHaveClass(
      /lit-group__light--off/,
    )
    await expect(page.locator('.lc-row[data-device="L05"] .switch')).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  test('without the package the list stays and says why', async ({ page }) => {
    await page.route('**/room/synthetic/dashboard.json', (r) => r.fulfill({ status: 404 }))
    await openApp(page, '/')
    await expect(
      page.getByText('The room artwork is not installed on this device. Showing the list instead.'),
    ).toBeVisible()
    await expect(
      page.getByRole('list', { name: 'Lights in this room' }).getByRole('listitem'),
    ).toHaveCount(9)
  })

  test('without WebGL a static picture shows and says it is not lit', async ({ page }) => {
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null
        return (orig as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest)
      } as typeof orig
    })
    await openApp(page, '/')
    await expect(page.locator('.lit-room')).toHaveAttribute('data-render', 'static')
    await expect(page.getByText(/Static picture: lighting is not shown/)).toBeVisible()
    await expect(page.locator('img.lit-room__static')).toHaveJSProperty('complete', true)
    // The controls still work.
    await page.locator('.lc-row[data-device="L02"] .switch').click()
    await expect(page.locator('.lc-row[data-device="L02"] .switch')).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })
})
