import { test, expect } from '@playwright/test'

for (const role of ['Customer', 'Admin', 'Merchant', 'Shipper']) {
  test(`${role} can read the full account name without opening the menu`, async ({ page }) => {
    const user = { id: 'tooltip-user', role, fullName: 'WashGo account with a very long display name for readable overflow', email: 'tooltip@example.test' }
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.addInitScript(user => localStorage.setItem('persist:root', JSON.stringify({
      auth: JSON.stringify({ user, accessToken: 'fixture-token', refreshToken: 'fixture-refresh', expiresAt: '2099-01-01T00:00:00Z' }),
      preferences: JSON.stringify({ language: 'en' }), theme: JSON.stringify({ mode: 'light' }),
      _persist: JSON.stringify({ version: 1, rehydrated: true })
    })), user)
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname.replace(/^\/api/, '')
      const ok = data => route.fulfill({ json: { succeeded: true, data } })
      if (path === '/auth/me') {
        return ok(user)
      }
      if (path === '/policy/customer') {
        return ok({ terms: { version: 'v1', content: 'Fixture terms' }, rules: {}, accepted: true, requiresAcceptance: false })
      }
      if (path === '/notification/unread-count') {
        return ok(0)
      }
      if (path === '/notification/filter') {
        return ok({ items: [], total: 0, page: 1, take: 10, counts: [], unreadTotal: 0 })
      }
      return route.fulfill({ status: 404, json: { succeeded: false } })
    })
    await page.goto(role === 'Customer' ? '/notifications' : `/${role.toLowerCase()}/notifications`)
    const account = page.getByRole('button', { name: 'Open account menu', exact: true })
    await expect(account).toBeVisible({ timeout: 15000 })
    await account.hover()
    await expect(page.getByRole('tooltip')).toHaveText(user.fullName)
    await account.click()
    await expect(page.getByRole('menu')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(account).toBeFocused()
    await expect(page.getByRole('tooltip')).toHaveText(user.fullName)
  })
}
