import { expect, test, type Page } from '@playwright/test'
import pkg from '../public/room/synthetic/dashboard.json' with { type: 'json' }
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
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

  test('the room on Home matches the all-off reference pixel for pixel', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'One layout is enough for the pixel check')
    await page.route('**/verify-refs/*.png', (route) => {
      const name = new URL(route.request().url()).pathname.split('/').pop()!
      route.fulfill({
        body: readFileSync(join(import.meta.dirname, 'fixtures', 'synthetic-reference', name)),
        contentType: 'image/png',
      })
    })
    await openApp(page, '/')
    await drawn(page)
    // L07 starts unknown, so it adds no light: with everything else off the picture is all_off.
    await page
      .getByRole('group', { name: 'All lights' })
      .getByRole('button', { name: 'Off', exact: true })
      .click()
    await expect(page.locator('.lc-row .switch[aria-checked="true"]')).toHaveCount(0)
    await page.waitForTimeout(800) // the transition settles
    const size = Number(await page.locator('.lit-room__frame').getAttribute('data-size'))
    const diff = await page.evaluate(async (size) => {
      const c = document.querySelector<HTMLCanvasElement>('canvas.lit-room__canvas')!
      const ref = await createImageBitmap(
        await (await fetch(`/verify-refs/main_iso_${size}_all_off.png`)).blob(),
        { colorSpaceConversion: 'none', premultiplyAlpha: 'none' },
      )
      const read = (src: CanvasImageSource) => {
        const o = new OffscreenCanvas(size, size)
        const x = o.getContext('2d', { willReadFrequently: true })!
        x.drawImage(src, 0, 0, size, size)
        return x.getImageData(0, 0, size, size).data
      }
      const a = read(c)
      const b = read(ref)
      let sum = 0
      let over8 = 0
      for (let i = 0; i < a.length; i += 4) {
        let m = 0
        for (let k = 0; k < 3; k++) {
          const d = Math.abs(a[i + k]! - b[i + k]!)
          sum += d
          m = Math.max(m, d)
        }
        if (m > 8) over8++
      }
      const n = a.length / 4
      return { mean: sum / (n * 3), over8: over8 / n }
    }, size)
    expect(diff.mean).toBeLessThan(1)
    expect(diff.over8).toBeLessThanOrEqual(0.001)
  })

  test("Home's room is a picture only: tapping it does nothing", async ({ page }) => {
    await openApp(page, '/')
    await drawn(page)
    const frame = page.locator('.lit-room__frame')
    await expect(frame).toHaveAttribute('role', 'img')
    // Nothing inside the picture can be tapped or focused, and there is no list toggle.
    await expect(frame.locator('button, [tabindex]')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Show list of lights' })).toHaveCount(0)
    const [mx, my] = main.L02!.marker!.anchor_norm as [number, number]
    await tapAt(page, mx, my)
    const [hx, hy] = pkg.views.main_iso.zones.L06.hotspot_norm as [number, number]
    await tapAt(page, hx, hy)
    await page.locator('.lit-group__light[data-zone="L09"]').click({ force: true })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // The labels are still there, and the list beside it opens the lights.
    await expect(page.locator('.lit-mark text', { hasText: 'L02' })).toHaveCount(1)
    await page.getByRole('button', { name: /^Suspended desk light.*More controls$/ }).click()
    await expect(page.getByRole('dialog', { name: 'Suspended desk light' })).toBeVisible()
  })

  test('in the scene editor a status marker or the hit mask picks the light', async ({ page }) => {
    await openApp(page, '/scenes/new')
    await drawn(page)
    const [x, y] = main.L02!.marker!.anchor_norm as [number, number]
    await tapAt(page, x, y)
    await expect(page.locator('.se-row.is-selected')).toContainText('Suspended desk light')
    const [hx, hy] = pkg.views.main_iso.zones.L06.hotspot_norm as [number, number]
    await tapAt(page, hx, hy)
    await expect(page.locator('.se-row.is-selected')).toContainText('Under-bed LED strip')
  })

  test('in the scene editor every light in view can be reached from the keyboard', async ({
    page,
  }) => {
    await openApp(page, '/scenes/new')
    await drawn(page)
    const zones = await page
      .locator('.lit-hotspot')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-zone')))
    // A small preview drops a target that sits too close to another (L05 beside L06); the
    // editor's list beside it still reaches every light.
    expect(zones.every((z) => ['L01', 'L02', 'L03', 'L04', 'L05', 'L06'].includes(z!))).toBe(true)
    expect(zones).toEqual(expect.arrayContaining(['L01', 'L02', 'L03', 'L04', 'L06']))
    await page.locator('.lit-hotspot[data-zone="L06"]').focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('.se-row.is-selected')).toContainText('Under-bed LED strip')
  })

  test('the main view groups the poster lights left to right and has no poster markers', async ({
    page,
  }) => {
    await openApp(page, '/')
    await drawn(page)
    const ids = await page
      .locator('.lit-group .lit-group__light')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-zone')))
    expect(ids).toEqual(['L09', 'L08', 'L07'])
    await expect(page.locator('.lit-mark text', { hasText: /L0[789]/ })).toHaveCount(0)
  })

  test('the poster view shows L09, L08, L07 from left to right and keeps the state', async ({
    page,
  }) => {
    await openApp(page, '/')
    await drawn(page)
    await page.getByRole('button', { name: 'Posters', exact: true }).click()
    await expect(page.locator('.lit-room')).toHaveAttribute('data-view-id', 'poster_wall')
    await drawn(page)
    const xs: Record<string, number> = {}
    for (const z of ['L09', 'L08', 'L07']) {
      xs[z] = (await page.locator(`.lit-tag[data-zone="${z}"]`).boundingBox())!.x
    }
    expect(xs.L09).toBeLessThan(xs.L08!)
    expect(xs.L08).toBeLessThan(xs.L07!)
    // Switch the middle poster off in the list; the picture shows the same state.
    await page.locator('.lc-row[data-device="L08"]').getByRole('switch').click()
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

  test('draws only while something changes and never re-decodes for a slider', async ({ page }) => {
    await openApp(page, '/')
    await drawn(page)
    const room = page.locator('.lit-room')
    await page.waitForTimeout(600) // let the first transition finish
    const idle = Number(await room.getAttribute('data-draws'))
    await page.waitForTimeout(1500)
    expect(Number(await room.getAttribute('data-draws'))).toBe(idle) // no idle redraw
    const decodes = await room.getAttribute('data-decodes')
    const layers: string[] = []
    page.on('request', (r) => {
      if (/layers\.png/.test(r.url())) layers.push(r.url())
    })
    const slider = page.getByRole('slider', { name: 'Under-bed LED strip brightness' })
    await slider.focus()
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft')
    await expect
      .poll(async () => Number(await room.getAttribute('data-draws')))
      .toBeGreaterThan(idle)
    expect(await room.getAttribute('data-decodes')).toBe(decodes)
    expect(layers).toEqual([])
  })

  test('never keeps both views at the largest size on the GPU', async ({ page }) => {
    await openApp(page, '/')
    await drawn(page)
    const room = page.locator('.lit-room')
    const size = await page.locator('.lit-room__frame').getAttribute('data-size')
    await page.getByRole('button', { name: 'Posters', exact: true }).click()
    await drawn(page)
    await page.getByRole('button', { name: 'Room', exact: true }).click()
    await drawn(page)
    const resident = async () =>
      ((await room.getAttribute('data-atlases')) ?? '').split(' ').filter(Boolean)
    // The Room atlas comes back asynchronously after the switch; wait for it.
    await expect.poll(resident).toContain(`main_iso/${size}`)
    const largest = Math.max(...pkg.layers.sizes)
    const atLargest = (await resident()).filter((a) => a.endsWith(`/${largest}`))
    expect(atLargest.length).toBeLessThanOrEqual(1)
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
