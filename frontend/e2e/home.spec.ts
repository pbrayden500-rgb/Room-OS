import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, layoutMode, minTarget, openApp } from './fixtures'

test.describe('home light controls', () => {
  test('the room view is the largest element on the panel', async ({ page }) => {
    await openApp(page, '/')
    test.skip((await layoutMode(page)) !== 'panel', 'Panel proportions')
    const room = (await page.locator('.home__room').boundingBox())!
    const side = (await page.locator('.home__side').boundingBox())!
    const vp = page.viewportSize()!
    expect(room.width * room.height).toBeGreaterThan(0.55 * vp.width * vp.height)
    expect(room.width).toBeGreaterThan(side.width * 1.5)
  })

  test('a stepped ceiling light snaps to its levels when dragged', async ({ page }) => {
    await openApp(page, '/')
    const slider = page.getByRole('slider', { name: 'Middle ceiling light brightness' })
    await slider.scrollIntoViewIfNeeded()
    const box = (await slider.boundingBox())!
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + box.width * 0.2, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.47, y, { steps: 6 })
    await page.mouse.up()
    const now = Number(await slider.getAttribute('aria-valuenow'))
    expect(now % 10).toBe(0)
    expect(now).toBeGreaterThanOrEqual(50)
    expect(now).toBeLessThanOrEqual(60)
    await expect(slider).toHaveAttribute('aria-valuetext', `${now}%`, { timeout: 5000 })
  })

  test('the Bluetooth strip follows the finger and settles on the released value', async ({
    page,
  }) => {
    await openApp(page, '/')
    const slider = page.getByRole('slider', { name: 'Under-bed LED strip brightness' })
    await slider.scrollIntoViewIfNeeded()
    const box = (await slider.boundingBox())!
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + box.width * 0.1, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.9, y, { steps: 12 })
    await page.mouse.up()
    const now = Number(await slider.getAttribute('aria-valuenow'))
    expect(now).toBeGreaterThan(80)
    await expect(page.locator('.lc-row[data-device="L06"] .lc-row__note')).toHaveCount(0, {
      timeout: 5000,
    })
    await expect(slider).toHaveAttribute('aria-valuenow', String(now))
  })

  test('tapping a light in the room opens its controls', async ({ page }) => {
    await openApp(page, '/', { query: 'room=placeholder' })
    // On small rooms nearby lights merge into a cluster, so use the Under-bed LED strip's own hotspot
    // where it has one and otherwise any single-light hotspot.
    const own = page.locator('.hotspot[data-device="L06"]')
    const hotspot = (await own.count()) ? own : page.locator('.hotspot[data-device]').first()
    const id = (await hotspot.getAttribute('data-device'))!
    const name = (await page.locator(`.lc-row[data-device="${id}"] .lc-row__title`).textContent())!
    await hotspot.click()
    const sheet = page.getByRole('dialog', { name })
    await expect(sheet).toBeVisible()
    await expect(sheet.getByRole('slider', { name: 'Brightness' })).toBeVisible()
    if (id === 'L06') await expect(sheet.getByText(/^Colour$/)).toBeVisible()
  })

  test('light rows are large enough to touch and nothing overflows', async ({ page }) => {
    await openApp(page, '/')
    const min = await minTarget(page)
    for (const sel of ['.lc-row__name', '.lc-row .switch', '.lc-row .fill-slider']) {
      for (const el of await page.locator(sel).all()) {
        // A slider's element is its touch target: the full row height (the track is drawn inset).
        const r = (await el.boundingBox())!
        expect(r.height, sel).toBeGreaterThanOrEqual(min - 0.5)
      }
    }
    await expectNoHorizontalOverflow(page)
  })
})
