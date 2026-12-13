/**
 * Room picture check (development and Pi diagnostics; not linked from the app).
 *
 *   room-verify.html?base=room-private/b13&refs=room-private/b13/reference&ceiling=1
 *   room-verify.html?base=room/synthetic&refs=<served references>&presets=all_off,dimmed
 *
 * Uses the app's AtlasRenderer and gain maths (not a copy), so it checks what the room view
 * draws. Results are also published on window.RESULTS for the automated tests.
 */
import { AtlasRenderer, loadBitmap } from '../room/lit/AtlasRenderer'
import { gainsFor, zoneLightFromPreset, type ZoneLight } from '../room/lit/gains'
import { loadLightingPackage, lutFile, VIEW_IDS, ZONE_IDS, type ZoneId } from '../room/lit/package'

interface Row {
  view: string
  size: number
  preset: string
  mean: number
  max: number
  px_over_3: number
  px_over_8: number
  pass: boolean
}

declare global {
  interface Window {
    RESULTS?: unknown
  }
}

const q = new URLSearchParams(location.search)
const base = q.get('base') ?? 'room/synthetic'
const refs = q.get('refs') ?? `${base}/reference`
const withCeiling = q.get('ceiling') === '1'
const out = document.getElementById('out')!

async function pixels(src: ImageBitmap | HTMLCanvasElement, size: number, over?: ImageBitmap) {
  const c = new OffscreenCanvas(size, size)
  const ctx = c.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true })!
  ctx.drawImage(src, 0, 0, size, size)
  if (over) ctx.drawImage(over, 0, 0, size, size)
  return ctx.getImageData(0, 0, size, size).data
}

async function run() {
  const load = await loadLightingPackage(base)
  if (load.status !== 'ready') throw new Error(`package ${load.status}: ${load.errors.join('; ')}`)
  const pkg = load.pkg
  const presets = (q.get('presets') ?? 'all_off,all_on_default,mixed_rgb,poster_showcase')
    .split(',')
    .filter((p) => pkg.presets[p])
  const canvas = document.createElement('canvas')
  const r = new AtlasRenderer(
    canvas,
    [pkg.layers.lut.log2_lo, pkg.layers.lut.log2_hi],
    pkg.background,
  )
  const lut = await loadBitmap(`${base}/${lutFile(pkg)}`)
  r.setLut(lut)
  const gl = canvas.getContext('webgl')!
  const rows: Row[] = []
  const perf: Record<string, { decodeMs: number; drawMs: number }> = {}
  for (const view of VIEW_IDS) {
    for (const size of pkg.layers.sizes) {
      if (4 * size > r.info.maxTextureSize) continue
      const key = `${view}/${size}`
      const t0 = performance.now()
      const bmp = await loadBitmap(`${base}/${key}/layers.png`)
      r.addAtlas(key, bmp)
      bmp.close()
      r.use(key, size)
      r.draw(gainsFor({}))
      gl.finish()
      const decodeMs = performance.now() - t0
      // draw cost: 30 frames with changing gains, as during a slider drag
      const t1 = performance.now()
      for (let i = 0; i < 30; i++) {
        const lights = Object.fromEntries(
          ZONE_IDS.map((z) => [z, { on: true, brightness: (i % 10) / 10, color: [1, 0.5, 0.2] }]),
        ) as Record<ZoneId, ZoneLight>
        r.draw(gainsFor(lights))
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
      }
      perf[key] = {
        decodeMs: Math.round(decodeMs),
        drawMs: +((performance.now() - t1) / 30).toFixed(2),
      }
      const ceiling =
        withCeiling && pkg.views[view]?.has_ceiling_overlay
          ? await loadBitmap(`${base}/${key}/ceiling.png`).catch(() => undefined)
          : undefined
      for (const preset of presets) {
        const zones = pkg.presets[preset]!.zones
        const lights = Object.fromEntries(
          ZONE_IDS.map((z) => [z, zoneLightFromPreset(zones[z]!)]),
        ) as Record<ZoneId, ZoneLight>
        r.draw(gainsFor(lights))
        const got = await pixels(canvas, size, ceiling)
        const ref = await pixels(await loadBitmap(`${refs}/${view}_${size}_${preset}.png`), size)
        let sum = 0
        let max = 0
        let over8 = 0
        let over3 = 0
        for (let i = 0; i < got.length; i += 4) {
          let m = 0
          for (let k = 0; k < 3; k++) {
            const d = Math.abs(got[i + k]! - ref[i + k]!)
            sum += d
            if (d > m) m = d
          }
          if (m > max) max = m
          if (m > 8) over8++
          if (m > 3) over3++
        }
        const n = got.length / 4
        const mean = sum / (n * 3)
        rows.push({
          view,
          size,
          preset,
          mean: +mean.toFixed(3),
          max,
          px_over_3: over3,
          px_over_8: over8,
          pass: mean < 1 && over8 / n <= 0.001,
        })
      }
      ceiling?.close()
    }
  }
  const all = rows.length > 0 && rows.every((x) => x.pass)
  out.innerHTML =
    `<p><b>${all ? 'ALL PASS' : 'FAILED'}</b> (${rows.length} images; GPU ${r.info.renderer}; ` +
    `max texture ${r.info.maxTextureSize})</p><table>` +
    rows
      .map(
        (x) =>
          `<tr><td>${x.view} ${x.size}</td><td>${x.preset}</td><td>mean ${x.mean}</td>` +
          `<td>max ${x.max}</td><td>&gt;8: ${x.px_over_8} px</td><td>${x.pass ? 'PASS' : 'FAIL'}</td></tr>`,
      )
      .join('') +
    `</table><pre>${JSON.stringify(perf, null, 1)}</pre>`
  window.RESULTS = { all, rows, perf, gpu: r.info, synthetic: Boolean(pkg.synthetic) }
  r.dispose()
}

run().catch((e: unknown) => {
  out.textContent = `ERROR: ${String(e)}`
  window.RESULTS = { error: String(e) }
})
