import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Visual accuracy of the room compositor, with the app's own renderer and gain maths
 * (room-verify.html). Here against the synthetic package and its committed shader-twin
 * references (tools/room-package/make_synthetic_package.py); the same page compares the
 * owner's private package with the Blender references on the owner's machine only.
 * Tolerance (as for the Dashboard, 2026-12-12): mean < 1/255 and ≤ 0.1 % of pixels > 8/255.
 */
const REFS = join(import.meta.dirname, 'fixtures', 'synthetic-reference')

type Win = Window & { RESULTS?: unknown }

interface Row {
  view: string
  size: number
  preset: string
  mean: number
  px_over_8: number
  pass: boolean
}

test('the compositor matches the synthetic references in both views at every size', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'One run is enough; the GPU is the same')
  await page.route('**/verify-refs/*.png', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!
    route.fulfill({ body: readFileSync(join(REFS, name)), contentType: 'image/png' })
  })
  await page.goto(
    '/room-verify.html?base=room/synthetic&refs=verify-refs&presets=all_off,all_on_default,mixed_rgb,dimmed',
  )
  await page.waitForFunction(() => (window as Win).RESULTS !== undefined, null, {
    timeout: 60_000,
  })
  const results = (await page.evaluate(() => (window as Win).RESULTS)) as {
    rows: Row[]
    all: boolean
  }
  expect(results.rows).toHaveLength(16)
  for (const r of results.rows) {
    expect.soft(r.mean, `${r.view} ${r.size} ${r.preset}`).toBeLessThan(1)
    expect.soft(r.pass, `${r.view} ${r.size} ${r.preset}`).toBe(true)
  }
  expect(results.all).toBe(true)
})
