import { expect, test } from '@playwright/test'
import { layoutMode, openApp } from './fixtures'
import { MIN_TARGET } from './viewports'

test.describe('home and scenes', () => {
  test('Home fits the panel without scrolling', async ({ page }) => {
    await openApp(page, '/')
    test.skip((await layoutMode(page)) !== 'panel', 'The no-scroll rule applies to the panel')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const fit = await page.evaluate(() => {
      const grid = document.querySelector('.home__grid')!
      const bottoms = [...grid.children].map((c) => c.getBoundingClientRect().bottom)
      const toolbar = document.querySelector('.room-view__toolbar')!.getBoundingClientRect()
      return {
        overflow: grid.scrollHeight - grid.clientHeight,
        maxBottom: Math.max(...bottoms, toolbar.bottom),
        vh: window.innerHeight,
        page: (document.scrollingElement ?? document.documentElement).scrollHeight,
      }
    })
    expect(fit.overflow).toBeLessThanOrEqual(1)
    expect(fit.maxBottom).toBeLessThanOrEqual(fit.vh)
    expect(fit.page).toBeLessThanOrEqual(fit.vh)
  })

  test('Home offers scenes, a widget and master power', async ({ page }) => {
    await openApp(page, '/')
    await expect(
      page.getByRole('region', { name: 'Scenes' }).getByRole('button', { name: /^Run / }),
    ).toHaveCount(4)
    await expect(page.getByRole('button', { name: /Next routine/ })).toBeVisible()
    await expect(page.getByRole('group', { name: 'All lights' })).toBeVisible()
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
    const min = MIN_TARGET[await layoutMode(page)]!
    for (const b of await page.locator('.scene-tile__action, .scene-capture').all()) {
      const r = (await b.boundingBox())!
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(min - 0.5)
    }
  })

  test('capture the room as a scene, then edit and delete it', async ({ page }) => {
    await openApp(page, '/scenes')
    await page.getByRole('button', { name: 'Capture current room' }).click()
    await expect(page.getByText(/Not captured .*Accent B/)).toBeVisible()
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
