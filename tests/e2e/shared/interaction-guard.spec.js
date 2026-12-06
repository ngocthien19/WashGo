import { expect, test } from '@playwright/test'
import { setupNotifications } from '../helpers/notificationSession'

for (const role of ['Customer', 'Admin', 'Merchant', 'Shipper']) {
  test(`${role} waits for a submitted action and unlocks after failure and success`, async ({ page }) => {
    const state = await setupNotifications(page, { role })
    await page.route('https://accounts.google.com/**', route => route.abort())
    let settle, requests = 0
    await page.route('**/api/notification/read-all', async route => {
      requests++
      const status = await new Promise(resolve => {
        settle = resolve
      })
      if (status === 200) {
        state.items.forEach(item => {
          item.isRead = true
        })
      }
      await route.fulfill({ status, json: { succeeded: status === 200, data: status === 200 ? 1 : undefined } })
    })
    const root = role === 'Customer' ? '' : `/${role.toLowerCase()}`
    await page.goto(`${root}/notifications`)
    const read = page.getByRole('button', { name: 'Read all', exact: true })
    const overlay = page.locator('[data-interaction-overlay]')
    for (const status of [500, 200]) {
      await read.click()
      await expect(overlay).toBeVisible()
      expect(await page.locator('#root').evaluate(element => element.inert)).toBe(true)
      const before = page.url()
      // Native events from another control must also be rejected, not just covered.
      await page.locator('a[href="/login"], header a, aside a').first().evaluate(element => element.click())
      await page.keyboard.press('Tab')
      await page.mouse.wheel(0, 400)
      expect(page.url()).toBe(before)
      expect(await page.locator('#root').evaluate(element => element.contains(document.activeElement))).toBe(false)
      settle(status)
      await expect(overlay).toHaveCount(0)
      expect(await page.locator('#root').evaluate(element => element.inert)).toBe(false)
    }
    expect(requests).toBe(2)
  })
}

test('Google wait blocks email edits; cancel ignores late credentials and submitted login unlocks on failure', async ({ page }) => {
  let settle, requests = 0
  await page.addInitScript(() => localStorage.setItem('persist:root', JSON.stringify({
    preferences: JSON.stringify({ language: 'en' }), _persist: JSON.stringify({ version: 1, rehydrated: true })
  })))
  await page.route('**/api/**', route => route.fulfill({ status: 404, json: { succeeded: false } }))
  await page.route('https://accounts.google.com/gsi/client**', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.google = { accounts: { id: {
      initialize(options) { window.deliverCredential = () => options.callback({credential:'mock-token'}) },
      renderButton(container, options) {
        const button = document.createElement('button'); button.textContent = 'Google mock';
        button.onclick = options.click_listener; container.appendChild(button)
      }
    } } }`
  }))
  await page.route('**/api/auth/google', async route => {
    requests++
    await new Promise(resolve => {
      settle = resolve
    })
    await route.fulfill({ status: 400, json: { succeeded: false, message: 'auth.unableToCompleteTheRequest' } })
  })
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill('keep@example.test')
  await page.getByRole('button', { name: 'Google mock' }).click()
  const overlay = page.locator('[data-interaction-overlay]')
  await expect(overlay).toBeVisible()
  await page.keyboard.type('should-not-type')
  await expect(page.locator('#email')).toHaveValue('keep@example.test')
  await overlay.getByRole('button', { name: 'Cancel Google sign-in' }).click()
  await page.evaluate(() => window.deliverCredential())
  expect(requests).toBe(0)
  await expect(overlay).toHaveCount(0)
  await page.getByRole('button', { name: 'Google mock' }).click()
  await page.evaluate(() => {
    window.deliverCredential()
  })
  await expect.poll(() => requests).toBe(1)
  await expect(overlay.getByRole('button')).toHaveCount(0)
  settle()
  await expect(overlay).toHaveCount(0)
  await expect(page.getByLabel('Email', { exact: true })).toBeEditable()
  await expect(page.getByRole('alert')).toBeVisible()
})

test('language changes preserve the login form, scroll and document without navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 })
  await page.route('https://accounts.google.com/**', route => route.abort())
  await page.route('**/api/**', route => route.fulfill({ status: 404, json: { succeeded: false } }))
  await page.goto('/login')
  await page.locator('#email').fill('keep@example.test')
  await page.locator('#password').fill('KeepMyPassword123!')
  const panel = page.getByTestId('auth-form-panel')
  await panel.evaluate(element => {
    element.scrollTop = 100
  })
  await page.evaluate(() => {
    window.originalEmail = document.getElementById('email')
  })
  let navigations = 0
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame()) {
      navigations++
    }
  })
  await page.getByRole('button', { name: 'Đổi ngôn ngữ', exact: true }).click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible()
  await expect(page.locator('#email')).toHaveValue('keep@example.test')
  await expect(page.locator('#password')).toHaveValue('KeepMyPassword123!')
  expect(await page.evaluate(() => window.originalEmail === document.getElementById('email'))).toBe(true)
  expect(await panel.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
  expect(navigations).toBe(0)
})
