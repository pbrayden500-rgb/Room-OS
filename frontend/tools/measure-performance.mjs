/**
 * Development-machine performance measurements for the Phase 4 prototype (`npm run perf`).
 *
 * Needs a production build served on http://localhost:4173 (`npm run build && npx vite
 * preview --port 4173`). Uses headless Chromium. These are NOT Raspberry Pi measurements:
 * the 4x CPU-throttled runs are only a rough stress hint, not a Pi simulation. The Pi
 * figures are measured in Phase 6 (PERFORMANCE_BUDGET.md §12).
 */
import { chromium } from '@playwright/test'
import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { cpus, totalmem, platform, release } from 'node:os'
import { join } from 'node:path'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const DIST = 'dist'
const VIEWPORT = { width: 1024, height: 576 }

const kb = (n) => Math.round((n / 1024) * 10) / 10
const median = (a) => {
  const s = [...a].sort((x, y) => x - y)
  return s.length ? s[Math.floor((s.length - 1) / 2)] : NaN
}
const pct = (a, p) => {
  const s = [...a].sort((x, y) => x - y)
  return s.length ? s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)] : NaN
}
const r1 = (n) => Math.round(n * 10) / 10

// ---- 1. Static sizes ------------------------------------------------------------
function staticSizes() {
  const html = readFileSync(join(DIST, 'index.html'), 'utf8')
  const initial = [...html.matchAll(/(?:src|href)="(?:\.\/|\/)?(assets\/[^"]+\.(?:js|css))"/g)].map(
    (m) => m[1],
  )
  const size = (f) => {
    const buf = readFileSync(join(DIST, f))
    return { raw: buf.length, gzip: gzipSync(buf, { level: 9 }).length }
  }
  const sum = (files) =>
    files.reduce(
      (a, f) => {
        const s = size(f)
        return { raw: a.raw + s.raw, gzip: a.gzip + s.gzip }
      },
      { raw: 0, gzip: 0 },
    )
  const assets = readdirSync(join(DIST, 'assets'))
  const lazy = assets.filter((f) => f.endsWith('.js') && !initial.includes(`assets/${f}`))
  const fonts = assets.filter((f) => f.endsWith('.woff2'))
  const roomDir = join(DIST, 'room', 'placeholder')
  const walk = (d) =>
    readdirSync(d).flatMap((f) => {
      const p = join(d, f)
      return statSync(p).isDirectory() ? walk(p) : [p]
    })
  const room = walk(roomDir).filter((p) => p.endsWith('.webp'))
  return {
    initialJs: sum(initial.filter((f) => f.endsWith('.js'))),
    initialCss: sum(initial.filter((f) => f.endsWith('.css'))),
    lazyJs: sum(lazy.map((f) => `assets/${f}`)),
    lazyCount: lazy.length,
    largestLazy: Math.max(...lazy.map((f) => size(`assets/${f}`).gzip)),
    fonts: fonts.reduce((a, f) => a + statSync(join(DIST, 'assets', f)).size, 0),
    roomArt: room.reduce((a, p) => a + statSync(p).size, 0),
    roomFiles: room.length,
  }
}

// ---- 2. Load, idle, touch, transitions, memory -------------------------------------
async function run(browser, throttle) {
  const context = await browser.newContext({ viewport: VIEWPORT, hasTouch: true })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Performance.enable')
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
  await page.addInitScript(() => {
    window.__long = []
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__long.push(e.duration)
    }).observe({ type: 'longtask', buffered: true })
  })

  const t0 = Date.now()
  await page.goto(`${BASE}/?setup=skip&seed=7#/`)
  await page.locator('.hotspot').first().waitFor()
  const wallToHotspots = Date.now() - t0
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0]
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]
    return {
      domContentLoaded: n.domContentLoadedEventEnd,
      load: n.loadEventEnd,
      fcp: fcp ? fcp.startTime : NaN,
      longTasks: window.__long.length,
      longTaskMs: window.__long.reduce((a, b) => a + b, 0),
    }
  })

  // Idle on Home: main-thread busy time and layout/style work over 10 s.
  await page.waitForTimeout(2000)
  const metrics = async () =>
    Object.fromEntries(
      (await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]),
    )
  const a = await metrics()
  await page.waitForTimeout(10_000)
  const b = await metrics()
  const idle = {
    busyPercent: r1(((b.TaskDuration - a.TaskDuration) / 10) * 100),
    layouts: b.LayoutCount - a.LayoutCount,
    styleRecalcs: b.RecalcStyleCount - a.RecalcStyleCount,
  }

  // Touch to visual acknowledgement: a light's switch on Devices, until the next frame.
  await page.evaluate(() => (window.location.hash = '/devices'))
  await page.locator('.device-card[data-device="L-03"]').waitFor()
  const touch = []
  for (let i = 0; i < 20; i++) {
    touch.push(
      await page.evaluate(
        () =>
          new Promise((resolve) => {
            const sw = document.querySelector('.device-card[data-device="L-03"] [role="switch"]')
            const before = sw.closest('.device-card').innerHTML
            const start = performance.now()
            const obs = new MutationObserver(() => {
              if (sw.closest('.device-card').innerHTML === before) return
              obs.disconnect()
              requestAnimationFrame(() => resolve(performance.now() - start))
            })
            obs.observe(sw.closest('.device-card'), {
              subtree: true,
              attributes: true,
              childList: true,
              characterData: true,
            })
            sw.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
            sw.click()
          }),
      ),
    )
    await page.waitForTimeout(1200)
  }

  // Scene change on Home: frame intervals for 1.5 s (overlay cross-fades).
  await page.evaluate(() => (window.location.hash = '/'))
  await page.locator('.hotspot').first().waitFor()
  await page.waitForTimeout(800)
  const frames = []
  for (const name of ['Gaming', 'Relax', 'Movie']) {
    const f = await page.evaluate(
      (sceneName) =>
        new Promise((resolve) => {
          const btn = [...document.querySelectorAll('.scene-tile__main')].find((b) =>
            b.textContent.includes(sceneName),
          )
          const out = []
          let last = performance.now()
          const end = last + 1500
          const tick = (t) => {
            out.push(t - last)
            last = t
            if (t < end) requestAnimationFrame(tick)
            else resolve(out.slice(1))
          }
          btn.click()
          requestAnimationFrame(tick)
        }),
      name,
    )
    frames.push(...f)
    await page.waitForTimeout(1500)
  }

  // Memory: JS heap after visiting every screen three times, after garbage collection.
  const routes = [
    '/devices',
    '/scenes',
    '/routines',
    '/climate',
    '/assistant',
    '/music',
    '/customize',
    '/more',
    '/settings',
    '/diagnostics',
    '/',
  ]
  const heap = async () => {
    await cdp.send('HeapProfiler.collectGarbage')
    return (await metrics()).JSHeapUsedSize
  }
  const heapStart = await heap()
  for (let i = 0; i < 3; i++)
    for (const r of routes) {
      await page.evaluate((h) => (window.location.hash = h), r)
      await page.waitForTimeout(400)
    }
  await page.waitForTimeout(1000)
  const heapEnd = await heap()

  await context.close()
  return {
    throttle,
    load: {
      fcp: r1(nav.fcp),
      domContentLoaded: r1(nav.domContentLoaded),
      load: r1(nav.load),
      wallToHotspots,
      longTasks: nav.longTasks,
      longTaskMs: r1(nav.longTaskMs),
    },
    idle,
    touch: { median: r1(median(touch)), p95: r1(pct(touch, 95)), max: r1(Math.max(...touch)) },
    frames: {
      count: frames.length,
      median: r1(median(frames)),
      p95: r1(pct(frames, 95)),
      max: r1(Math.max(...frames)),
      over50: frames.filter((x) => x > 50).length,
    },
    heapMB: { start: r1(heapStart / 1e6), afterThreeTours: r1(heapEnd / 1e6) },
  }
}

const browser = await chromium.launch()
const result = {
  measuredAt: new Date().toISOString(),
  machine: {
    cpu: cpus()[0]?.model,
    cores: cpus().length,
    memoryGB: r1(totalmem() / 1e9),
    os: `${platform()} ${release()}`,
    browser: `Chromium ${browser.version()} (headless, software rendering)`,
  },
  static: staticSizes(),
  runs: [await run(browser, 1), await run(browser, 4)],
}
await browser.close()

mkdirSync('test-results', { recursive: true })
writeFileSync('test-results/perf.json', JSON.stringify(result, null, 2))

const s = result.static
console.log('Development machine, not a Raspberry Pi:', JSON.stringify(result.machine))
console.log(
  `Initial JS ${kb(s.initialJs.raw)} KB (${kb(s.initialJs.gzip)} KB gzip) · CSS ${kb(s.initialCss.raw)} KB (${kb(s.initialCss.gzip)} KB gzip) · ${s.lazyCount} lazy chunks ${kb(s.lazyJs.gzip)} KB gzip (largest ${kb(s.largestLazy)} KB) · fonts ${kb(s.fonts)} KB · placeholder room art ${kb(s.roomArt)} KB in ${s.roomFiles} files`,
)
for (const r of result.runs) console.log(`CPU ${r.throttle}x:`, JSON.stringify(r))
