import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../../design/previews/prototype')

/** Fixed evening time so the gallery is repeatable (and never in the night-dimming window). */
const AT = new Date('2026-12-08T19:42:00-05:00')

type Device = 'panel' | 'compact' | 'phone' | 'phone-landscape' | 'tablet' | 'desktop'

const DEVICES: Record<
  Device,
  { label: string; viewport: { width: number; height: number }; scale: number; mobile: boolean }
> = {
  panel: {
    label: 'Touchscreen 1280 × 720 (kiosk scale 1.25)',
    viewport: { width: 1024, height: 576 },
    scale: 1.25,
    mobile: false,
  },
  compact: {
    label: 'Touchscreen fallback 1280 × 720 at scale 1.5 (853 × 480)',
    viewport: { width: 853, height: 480 },
    scale: 1.5,
    mobile: false,
  },
  phone: {
    label: 'iPhone portrait (390 × 844)',
    viewport: { width: 390, height: 844 },
    scale: 2,
    mobile: true,
  },
  'phone-landscape': {
    label: 'iPhone landscape (844 × 390)',
    viewport: { width: 844, height: 390 },
    scale: 2,
    mobile: true,
  },
  tablet: {
    label: 'Tablet portrait (820 × 1180)',
    viewport: { width: 820, height: 1180 },
    scale: 1,
    mobile: true,
  },
  desktop: {
    label: 'Desktop (1440 × 900)',
    viewport: { width: 1440, height: 900 },
    scale: 1,
    mobile: false,
  },
}

interface Shot {
  file: string
  device: Device
  route: string
  caption: string
  kiosk?: boolean
  query?: string
  setup?: boolean
  act?: (page: Page) => Promise<void>
}

const openSheet = (id: string) => async (page: Page) => {
  await page.locator(`.device-card[data-device="${id}"] .device-card__main`).click()
  await expect(page.getByRole('dialog')).toBeVisible()
}

const unlock = async (page: Page) => {
  await page.getByRole('button', { name: 'Unlock', exact: true }).click()
  for (const d of '1234') await page.getByRole('button', { name: d, exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Unlock' }).click()
  await expect(page.getByRole('heading', { name: 'Display and sleep' })).toBeVisible()
}

const SHOTS: Shot[] = [
  {
    file: 'panel-01-home.png',
    device: 'panel',
    route: '/',
    kiosk: true,
    caption:
      'Home: greeting, four scenes, the climate widget, master power and the placeholder room with hotspots',
  },
  {
    file: 'panel-02-devices.png',
    device: 'panel',
    route: '/devices',
    kiosk: true,
    caption:
      'Devices: all seven simulated lights with transport, confidence and SIM tags; groups and master power',
  },
  {
    file: 'panel-03-device-sheet.png',
    device: 'panel',
    route: '/devices',
    kiosk: true,
    act: openSheet('L-03'),
    caption: 'Device sheet for the BLE strip: controls built from its capabilities',
  },
  {
    file: 'panel-04-device-sheet-ir.png',
    device: 'panel',
    route: '/devices',
    kiosk: true,
    act: openSheet('L-01'),
    caption:
      'Device sheet for a one-way IR light: assumed state, stepped brightness and preset colours',
  },
  {
    file: 'panel-05-scenes.png',
    device: 'panel',
    route: '/scenes',
    kiosk: true,
    caption: 'Scenes: run at once with Undo, favourites, edit and capture',
  },
  {
    file: 'panel-06-scene-editor.png',
    device: 'panel',
    route: '/scenes/scene-study',
    kiosk: true,
    caption: 'Scene editor: per-light settings and a no-send room preview',
  },
  {
    file: 'panel-07-routines.png',
    device: 'panel',
    route: '/routines',
    kiosk: true,
    caption: 'Routines: next run, status, test run and pause',
  },
  {
    file: 'panel-08-routine-editor.png',
    device: 'panel',
    route: '/routines/routine-wake',
    kiosk: true,
    caption: 'Routine editor: when, only if, then, options',
  },
  {
    file: 'panel-09-climate.png',
    device: 'panel',
    route: '/climate',
    kiosk: true,
    caption: 'Climate: simulated temperature and humidity, comfort ranges and 24 h history',
  },
  {
    file: 'panel-10-assistant.png',
    device: 'panel',
    route: '/assistant',
    kiosk: true,
    act: async (page) => {
      await page.getByRole('button', { name: 'Turn off all lights' }).click()
      await expect(page.getByRole('log').getByText(/off/i).first()).toBeVisible()
      await page.waitForTimeout(600)
    },
    caption: 'Assistant (simulated, rule-based): validated actions only, with a result list',
  },
  {
    file: 'panel-11-music.png',
    device: 'panel',
    route: '/music',
    kiosk: true,
    caption: 'Music sync (simulated): per-light support and modes',
  },
  {
    file: 'panel-12-customize.png',
    device: 'panel',
    route: '/customize',
    kiosk: true,
    caption: 'Customize: accent, motion, text size, contrast, Home layout and units',
  },
  {
    file: 'panel-13-more.png',
    device: 'panel',
    route: '/more',
    kiosk: true,
    caption:
      'More: connection, Customize, Settings, Diagnostics; the room editor waits for the Blender model',
  },
  {
    file: 'panel-14-settings-locked.png',
    device: 'panel',
    route: '/settings',
    kiosk: true,
    caption: 'Settings locked behind the owner PIN',
  },
  {
    file: 'panel-15-pin.png',
    device: 'panel',
    route: '/settings',
    kiosk: true,
    act: async (page) => {
      await page.getByRole('button', { name: 'Unlock', exact: true }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      for (const d of '12') await page.getByRole('button', { name: d, exact: true }).click()
    },
    caption: 'Owner PIN pad (demo PIN 1234 in the simulation)',
  },
  {
    file: 'panel-16-settings.png',
    device: 'panel',
    route: '/settings',
    kiosk: true,
    act: unlock,
    caption:
      'Settings after unlocking: display and sleep, room and time, PIN, updates, backup, system',
  },
  {
    file: 'panel-17-diagnostics.png',
    device: 'panel',
    route: '/diagnostics',
    kiosk: true,
    caption: 'Diagnostics with labelled simulator controls',
  },
  {
    file: 'panel-18-setup.png',
    device: 'panel',
    route: '/',
    kiosk: true,
    setup: true,
    caption: 'First-run setup: welcome',
  },
  {
    file: 'panel-19-link-lost.png',
    device: 'panel',
    route: '/diagnostics',
    kiosk: true,
    act: async (page) => {
      await page.getByRole('switch', { name: 'Link to ROOM OS' }).click()
      await page.evaluate(() => (window.location.hash = '/'))
      await expect(page.locator('.link-banner')).toBeVisible()
      await page.waitForTimeout(3600)
    },
    caption: 'Link to ROOM OS lost: last known state, requests refused, Try again',
  },
  {
    file: 'panel-20-fault.png',
    device: 'panel',
    route: '/diagnostics',
    kiosk: true,
    act: async (page) => {
      await page.getByRole('switch', { name: 'RF bridge (provisional) online' }).click()
      await page.evaluate(() => (window.location.hash = '/devices'))
      await page.waitForTimeout(800)
    },
    caption: 'Simulated RF bridge outage: four ceiling lights offline, partial master power',
  },
  {
    file: 'panel-21-ambient.png',
    device: 'panel',
    route: '/',
    kiosk: true,
    act: async (page) => {
      await page.clock.fastForward(125_000)
      await expect(page.locator('html')).toHaveAttribute('data-display', 'ambient')
      await page.waitForTimeout(1200)
    },
    caption: 'Screen sleep: ambient clock after two minutes idle (the next touch only wakes)',
  },
  {
    file: 'compact-01-home.png',
    device: 'compact',
    route: '/',
    kiosk: true,
    caption: 'Home at the compact fallback scale',
  },
  {
    file: 'compact-02-devices.png',
    device: 'compact',
    route: '/devices',
    kiosk: true,
    caption: 'Devices at the compact fallback scale',
  },
  { file: 'phone-01-home.png', device: 'phone', route: '/', caption: 'Home on an iPhone' },
  {
    file: 'phone-02-devices.png',
    device: 'phone',
    route: '/devices',
    caption: 'Devices on an iPhone',
  },
  {
    file: 'phone-03-device-sheet.png',
    device: 'phone',
    route: '/devices',
    act: openSheet('L-03'),
    caption: 'Device sheet on an iPhone',
  },
  {
    file: 'phone-04-scenes.png',
    device: 'phone',
    route: '/scenes',
    caption: 'Scenes on an iPhone',
  },
  {
    file: 'phone-05-routines.png',
    device: 'phone',
    route: '/routines',
    caption: 'Routines on an iPhone',
  },
  {
    file: 'phone-06-climate.png',
    device: 'phone',
    route: '/climate',
    caption: 'Climate on an iPhone',
  },
  { file: 'phone-07-more.png', device: 'phone', route: '/more', caption: 'More on an iPhone' },
  {
    file: 'phone-landscape-01-home.png',
    device: 'phone-landscape',
    route: '/',
    caption: 'Home on an iPhone in landscape',
  },
  {
    file: 'tablet-01-home.png',
    device: 'tablet',
    route: '/',
    caption: 'Home on a tablet in portrait',
  },
  {
    file: 'desktop-01-home.png',
    device: 'desktop',
    route: '/',
    caption: 'Home on a desktop browser',
  },
  {
    file: 'desktop-02-devices.png',
    device: 'desktop',
    route: '/devices',
    caption: 'Devices on a desktop browser',
  },
  {
    file: 'desktop-03-routine-editor.png',
    device: 'desktop',
    route: '/routines/routine-wake',
    caption: 'Routine editor on a desktop browser',
  },
]

test.describe.configure({ mode: 'serial' })

for (const shot of SHOTS) {
  const d = DEVICES[shot.device]
  test.describe(shot.file, () => {
    test.use({
      viewport: d.viewport,
      deviceScaleFactor: d.scale,
      isMobile: d.mobile,
      hasTouch: shot.device !== 'desktop',
    })
    test(shot.caption, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.clock.install({ time: AT })
      const q = new URLSearchParams({ seed: '7' })
      if (!shot.setup) q.set('setup', 'skip')
      if (shot.kiosk) q.set('kiosk', '1')
      await page.goto(`/?${q.toString()}#${shot.route}`)
      await expect(page.locator('html')).toHaveAttribute('data-mode', /panel|phone|tablet|desktop/)
      await page.waitForTimeout(900)
      if (shot.act) await shot.act(page)
      mkdirSync(OUT, { recursive: true })
      await page.screenshot({ path: join(OUT, shot.file) })
    })
  })
}

test.afterAll(() => {
  const groups = new Map<Device, Shot[]>()
  for (const s of SHOTS) groups.set(s.device, [...(groups.get(s.device) ?? []), s])
  const lines = [
    '# ROOM OS — Phase 4 prototype screenshots',
    '',
    'Captured from the working prototype by `npm run screenshots` (in `frontend/`). Every image shows **placeholder artwork and simulated devices**: nothing here is the real bedroom, real hardware or a measurement on the Raspberry Pi. The time is fixed at 19:42 so the set is repeatable.',
    '',
    'These are still pictures. The interactive prototype is reviewed through the private preview or the local development server (`frontend/README.md`).',
    '',
  ]
  for (const [device, shots] of groups) {
    lines.push(`## ${DEVICES[device].label}`, '')
    for (const s of shots) lines.push(`### ${s.caption}`, '', `![${s.caption}](${s.file})`, '')
  }
  writeFileSync(join(OUT, 'README.md'), lines.join('\n'))
})
