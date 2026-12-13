import { expect, test } from '@playwright/test'
import { layoutMode, minTarget, openApp } from './fixtures'

test.describe('home and scenes', () => {
  test('Home fits the panel: the room stays put and only the light list scrolls', async ({
    page,
  }) => {
    await openApp(page, '/')
    test.skip((await layoutMode(page)) !== 'panel', 'The no-scroll rule applies to the panel')
    await expect(page.locator('.lc-row')).toHaveCount(9)
    const fit = await page.evaluate(() => {
      const grid = document.querySelector('.home__grid')!
      const toolbar = document.querySelector('.room-view__toolbar')!.getBoundingClientRect()
      const master = document.querySelector('.home__side')!.firstElementChild!
      const main = document.querySelector('main')!
      return {
        overflow: grid.scrollHeight - grid.clientHeight,
        mainOverflow: main.scrollHeight - main.clientHeight,
        maxBottom: Math.max(...[...grid.children].map((c) => c.getBoundingClientRect().bottom)),
        toolbarBottom: toolbar.bottom,
        masterBottom: master.getBoundingClientRect().bottom,
        vh: window.innerHeight,
        page: (document.scrollingElement ?? document.documentElement).scrollHeight,
      }
    })
    expect(fit.overflow).toBeLessThanOrEqual(1)
    expect(fit.mainOverflow).toBeLessThanOrEqual(1) // hidden rows never stretch the screen
    expect(fit.maxBottom).toBeLessThanOrEqual(fit.vh)
    expect(fit.toolbarBottom).toBeLessThanOrEqual(fit.vh)
    expect(fit.masterBottom).toBeLessThanOrEqual(fit.vh)
    expect(fit.page).toBeLessThanOrEqual(fit.vh)
    // Nine lights: the list scrolls on its own; the room and master power do not move.
    const room = (await page.locator('.home__room').boundingBox())!
    const list = page.locator('.lc__list')
    await list.evaluate((l) => (l.scrollTop = l.scrollHeight))
    const last = page.locator('.lc-row').last()
    await expect(last).toBeInViewport()
    expect((await page.locator('.home__room').boundingBox())!.y).toBe(room.y)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })

  test('Home shows the room, master power and the lights; scenes live on Scenes', async ({
    page,
  }) => {
    await openApp(page, '/')
    await expect(page.getByRole('region', { name: 'Room view' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'All lights' })).toBeVisible()
    await expect(page.locator('.lc-row')).toHaveCount(9)
    await expect(page.getByRole('button', { name: /^Run / })).toHaveCount(0)
    await expect(page.getByText(/Next routine|Latest activity/)).toHaveCount(0)
    // The assistant and music sync were removed (2026-12-08).
    await expect(page.getByRole('button', { name: /assistant|Ask/i })).toHaveCount(0)
  })

  test('a scene runs at once, shows as active, and can be undone', async ({ page }) => {
    await openApp(page, '/scenes')
    const tile = page.locator('.scene-tile[data-scene="scene-morning"]')
    await tile.getByRole('button', { name: /^Run Morning/ }).click()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(page.getByText('Morning: sent to 4')).toBeVisible()
    await expect(tile).toHaveClass(/is-active/, { timeout: 8000 })
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(tile).not.toHaveClass(/is-active/, { timeout: 8000 })
  })

  test('tile buttons are large enough to touch', async ({ page }) => {
    await openApp(page, '/scenes')
    const min = await minTarget(page)
    for (const b of await page.locator('.scene-tile__action, .scene-capture').all()) {
      const r = (await b.boundingBox())!
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(min - 0.5)
    }
  })

  test('capture the room as a scene, then edit and delete it', async ({ page }) => {
    await openApp(page, '/scenes')
    await page.getByRole('button', { name: 'Capture current room' }).click()
    await expect(page.getByText(/Not captured .*Right poster light/)).toBeVisible()
    await page.getByLabel('Name').fill('Reading')
    await page.getByRole('button', { name: 'Save scene' }).click()
    await expect(page).toHaveURL(/#\/scenes$/)
    const tile = page.locator('.scene-tile', { hasText: 'Reading' })
    await expect(tile).toBeVisible()

    await tile.getByRole('button', { name: 'Edit Reading' }).click()
    await page.getByRole('button', { name: 'Delete' }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toContainText('Delete the scene “Reading”?')
    await confirm.getByRole('button', { name: 'Delete scene' }).click()
    await expect(page).toHaveURL(/#\/scenes$/)
    await expect(page.locator('.scene-tile', { hasText: 'Reading' })).toHaveCount(0)
  })

  test('leaving the editor with unsaved changes asks first', async ({ page }) => {
    await openApp(page, '/scenes/scene-study')
    await page.getByLabel('Name').fill('Study late')
    await page.getByRole('link', { name: 'Home' }).first().click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toContainText('Discard changes to this scene?')
    await confirm.getByRole('button', { name: 'Keep editing' }).click()
    await expect(page).toHaveURL(/#\/scenes\/scene-study$/)
    await expect(page.getByLabel('Name')).toHaveValue('Study late')
  })
})
