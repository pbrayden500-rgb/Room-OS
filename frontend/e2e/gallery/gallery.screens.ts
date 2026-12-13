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
  act?: (page: Page) => Promise<void>
}

const openSheet = (id: string) => async (page: Page) => {
  await page.locator(`.device-card[data-device="${id}"] .device-card__main`).click()
  await expect(page.getByRole('dialog')).toBeVisible()
}

/** Opens a light's controls from its name on Home. */
const openFromHome = (name: string) => async (page: Page) => {
  await page.getByRole('button', { name: new RegExp(`^${name}.*More controls$`) }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.waitForTimeout(400)
}

/** Opens a light's controls by tapping it in the room view. */
const tapInRoom = (id: string) => async (page: Page) => {
  await page.locator(`.hotspot[data-device="${id}"]`).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.waitForTimeout(400)
}

const SHOTS: Shot[] = [
  {
    file: 'panel-01-home.png',
    device: 'panel',
    route: '/',
    kiosk: true,
    caption:
      'Home: the room view dominates; master power and one row per light (brightness slider with its percentage, power switch); temperature and humidity in the top bar',
  },
  {
    file: 'panel-02-home-light-rf.png',
    device: 'panel',
    route: '/',
    kiosk: true,
    act: openFromHome('Suspended desk light'),
    caption:
      'Tapping a light opens its full controls: an RF ceiling light with a stepped brightness slider (10 levels, assumed state) and white presets',
  },
  {
    file: 'panel-03-home-light-ble.png',
    device: 'panel',
    route: '/',
    kiosk: true,
    act: tapInRoom('L06'),
    caption:
      'Tapping the bed strip in the room opens its controls: continuous brightness, colour and white (confirmed state)',
  },
  {
    file: 'panel-04-devices.png',
    device: 'panel',
    route: '/devices',
    kiosk: true,
    caption:
      'Devices: all seven simulated lights with transport, confidence and SIM tags; groups and master power',
  },
  {
    file: 'panel-05-device-sheet-ir.png',
    device: 'panel',
    route: '/devices',
    kiosk: true,
    act: openSheet('L05'),
    caption:
      'A one-way IR light: assumed state, five-level brightness slider and the remote’s preset colours',
  },
  {
    file: 'panel-06-scenes.png',
    device: 'panel',
    route: '/scenes',
    kiosk: true,
    caption:
      'Scenes (now only here, not on Home): run at once with Undo, favourites, edit and capture',
  },
  {
    file: 'panel-07-scene-editor.png',
    device: 'panel',
    route: '/scenes/scene-study',
    kiosk: true,
    caption: 'Scene editor: per-light settings and a no-send room preview',
  },
  {
    file: 'panel-08-routines.png',
    device: 'panel',
    route: '/routines',
    kiosk: true,
    caption: 'Routines: next run, status, test run and pause',
  },
  {
    file: 'panel-09-routine-editor.png',
    device: 'panel',
    route: '/routines/routine-wake',
    kiosk: true,
    caption: 'Routine editor: when, only if, then, options',
  },
  {
    file: 'panel-10-climate.png',
    device: 'panel',
    route: '/climate',
    kiosk: true,
    caption: 'Climate: simulated temperature and humidity, comfort ranges and 24 h history',
  },
  {
    file: 'panel-11-settings.png',
    device: 'panel',
    route: '/settings',
    kiosk: true,
    caption: 'Settings › General (no PIN): display and sleep, room and time, units, about',
  },
  {
    file: 'panel-12-settings-appearance.png',
    device: 'panel',
    route: '/settings?tab=appearance',
    kiosk: true,
    caption: 'Settings › Appearance: accent, motion, text size, contrast and room view',
  },
  {
    file: 'panel-13-settings-diagnostics.png',
    device: 'panel',
    route: '/settings?tab=diagnostics',
    kiosk: true,
    caption:
      'Settings › Diagnostics: system, hubs, lights, activity and labelled simulator controls',
  },
  {
    file: 'panel-14-fault.png',
    device: 'panel',
    route: '/settings?tab=diagnostics',
    kiosk: true,
    act: async (page) => {
      await page.getByRole('switch', { name: 'RF bridge (provisional) online' }).click()
      await page.evaluate(() => (window.location.hash = '/'))
      await page.waitForTimeout(800)
    },
    caption:
      'Simulated RF bridge outage on Home: the four ceiling lights say Offline and their sliders are disabled',
  },
  {
    file: 'panel-15-link-lost.png',
    device: 'panel',
    route: '/settings?tab=diagnostics',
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
    file: 'panel-16-ambient.png',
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
    caption: 'Home at the compact fallback scale (icon-only navigation, 50 px = 9 mm rows)',
  },
  {
    file: 'compact-02-devices.png',
    device: 'compact',
    route: '/devices',
    kiosk: true,
    caption: 'Devices at the compact fallback scale',
  },
  {
    file: 'phone-01-home.png',
    device: 'phone',
    route: '/',
    caption: 'Home on an iPhone: room, climate, master power and light rows',
  },
  {
    file: 'phone-02-home-light.png',
    device: 'phone',
    route: '/',
    act: openFromHome('Under-bed LED strip'),
    caption: 'Light controls on an iPhone',
  },
  {
    file: 'phone-03-devices.png',
    device: 'phone',
    route: '/devices',
    caption: 'Devices on an iPhone',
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
    caption: 'Climate on an iPhone (from the climate chip on Home)',
  },
  {
    file: 'phone-07-settings.png',
    device: 'phone',
    route: '/settings',
    caption: 'Settings on an iPhone',
  },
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
    '# ROOM OS — prototype screenshots (UI refinement)',
    '',
    'Captured from the working prototype by `npm run screenshots` (in `frontend/`). Every image shows **placeholder artwork and simulated devices**: nothing here is the real bedroom, real hardware or a measurement on the Raspberry Pi. The time is fixed at 19:42 so the set is repeatable. Touchscreen images are at the kiosk scale (1280 × 720 physical pixels for the main set).',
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
