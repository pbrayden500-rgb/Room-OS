import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, openApp } from './fixtures'

test('losing the link to ROOM OS shows the last known state and blocks sending', async ({
  page,
}) => {
  await openApp(page, '/settings?tab=diagnostics')
  const linkSwitch = page.getByRole('switch', { name: 'Link to ROOM OS' })
  await linkSwitch.click()
  // (Error toasts are alerts too, so match the banner by its explanation.)
  const banner = page.getByRole('alert').filter({ hasText: 'Showing the last known state' })
  await expect(banner).toBeVisible()
  await expect(banner).toContainText('Not connected to ROOM OS')
  await expectNoHorizontalOverflow(page)

  // A command fails at once with a clear reason; the card keeps its last known state.
  await page.evaluate(() => (window.location.hash = '/devices'))
  const card = page.locator('.device-card[data-device="L06"]')
  const before = await card.locator('.device-card__state').textContent()
  await card.getByRole('switch', { name: 'Under-bed LED strip power' }).click()
  await expect(page.getByText('Not connected to ROOM OS, so nothing was sent.')).toBeVisible()
  await expect(card.locator('.device-card__state')).toHaveText(before!)

  // Try again fails while the link is down.
  await banner.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText(/Still not connected/)).toBeVisible()

  // Restore the link: the banner goes and everything reloads.
  await page.evaluate(() => (window.location.hash = '/settings?tab=diagnostics'))
  await linkSwitch.click()
  await expect(banner).toBeHidden()
  await expect(
    page.getByText('Connected to ROOM OS again. Everything is up to date.'),
  ).toBeVisible()
})

test('an unknown address shows a page-not-found screen with a way home', async ({ page }) => {
  await openApp(page, '/no-such-page')
  await expect(page.getByText('This page does not exist')).toBeVisible()
  await page.getByRole('link', { name: 'Go to Home' }).click()
  await expect(page).toHaveTitle('ROOM OS')
})
