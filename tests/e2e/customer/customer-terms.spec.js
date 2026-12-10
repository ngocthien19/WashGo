import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const baseline = JSON.parse(readFileSync(new URL('../../../src/i18n/locales/vi.json', import.meta.url), 'utf8')).customer.policyBaseline

async function setup(page, dark = false, missing = false, useBaseline = false) {
  const user = { id: 'terms-customer', fullName: 'Terms Customer', role: 'Customer' }
  await page.addInitScript(({ user, dark }) => {
    if (!localStorage.getItem('persist:root')) {
      localStorage.setItem('persist:root', JSON.stringify({
        auth: JSON.stringify({ user, accessToken: 'test', refreshToken: 'test', expiresAt: '2099-01-01T00:00:00Z' }),
        preferences: JSON.stringify({ language: 'en' }), theme: JSON.stringify({ mode: dark ? 'dark' : 'light' }),
        _persist: JSON.stringify({ version: 1, rehydrated: true })
      }))
    }
  }, { user, dark })
  const state = { accepted: false, version: 'v1', writes: [], missing }
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, '')
    if (path === '/policy/customer' || path === '/policy/customer/acknowledge') {
      if (state.missing) {
        return route.fulfill({ status: 404, json: { succeeded: false, message: 'No active terms are available.' } })
      }
      if (route.request().method() === 'POST') {
        state.writes.push(route.request().postDataJSON())
        state.accepted = true
      }
      return route.fulfill({ json: { succeeded: true, data: { terms: { version: state.version, title: 'Terms of service', content: 'Server policy content', ...(useBaseline ? baseline : {}), effectiveFrom: '2026-11-01T00:00:00Z' }, rules: { depositWindowMinutes: 45 }, accepted: state.accepted, acceptedAt: state.accepted ? '2026-11-07T14:14:00Z' : null, requiresAcceptance: !state.accepted, acceptedVersion: state.accepted ? state.version : null } } })
    }
    if (path === '/notification/filter') {
      return route.fulfill({ json: { succeeded: true, data: { items: [], total: 0, page: 1, take: 12, unreadTotal: 0, counts: [] } } })
    }
    if (path === '/auth/me') {
      return route.fulfill({ json: { succeeded: true, data: user } })
    }
    if (path === '/auth/logout') {
      return route.fulfill({ json: { succeeded: true, data: true } })
    }
    if (path === '/auth/login') {
      return route.fulfill({ json: { succeeded: true, data: { user, accessToken: 'test', refreshToken: 'test', expiresAt: '2099-01-01T00:00:00Z' } } })
    }
    if (path === '/notification/unread-count') {
      return route.fulfill({ json: { succeeded: true, data: 0 } })
    }
    if (path === '/notification') {
      return route.fulfill({ json: { succeeded: true, list: [], total: 0, currentPage: 1, totalPages: 0 } })
    }
    return route.fulfill({ status: 404, json: { succeeded: false } })
  })
  await page.goto('/notifications')
  return state
}

test('server acceptance survives reload; required terms cannot be dismissed and a new version opens again', async ({ page }) => {
  const state = await setup(page)
  const dialog = page.getByRole('dialog', { name: 'Terms of service', exact: true })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('Server policy content')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await page.mouse.click(2, 2)
  await expect(dialog).toBeVisible()
  expect(state.writes).toEqual([])
  await page.reload()
  await expect(dialog).toBeVisible()
  const agree = dialog.getByRole('button', { name: 'I agree to the terms' })
  await expect(agree).toBeDisabled()
  await dialog.getByRole('checkbox').check()
  await expect(agree).toBeEnabled()
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0)
  const checkboxBox = await dialog.getByRole('checkbox').boundingBox(), agreeBox = await agree.boundingBox()
  expect(Math.abs(checkboxBox.y + checkboxBox.height / 2 - agreeBox.y - agreeBox.height / 2)).toBeLessThan(20)
  await agree.click()
  await expect(dialog).toHaveCount(0)
  expect(state.writes).toEqual([{ version: 'v1' }])
  await page.reload()
  await expect(page.getByRole('heading', { name: 'All notifications', exact: true }).first()).toBeVisible()
  await expect(dialog).toHaveCount(0)
  await page.locator('footer').getByRole('button', { name: 'Terms of service', exact: true }).click()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'I agree to the terms' })).toHaveCount(0)
  const accepted = dialog.getByText(/^Accepted at /)
  const close = dialog.getByRole('button', { name: 'Close', exact: true }).last()
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 812 })
    await expect(accepted).toBeInViewport()
    const acceptedBox = await accepted.boundingBox(), closeBox = await close.boundingBox()
    expect(acceptedBox.x + acceptedBox.width).toBeLessThanOrEqual(closeBox.x)
    expect(Math.abs(acceptedBox.y + acceptedBox.height / 2 - closeBox.y - closeBox.height / 2)).toBeLessThan(2)
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  }
  await page.keyboard.press('Escape')
  state.version = 'v2'; state.accepted = false
  await page.reload()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('Version v2')).toHaveCount(0)
  await expect(dialog.getByRole('checkbox')).not.toBeChecked()
  await expect(dialog.getByRole('button', { name: 'I agree to the terms' })).toBeDisabled()
})
test('English baseline terms translate title and all sections while preserving consent on mobile dark', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const state = await setup(page, true, false, true)
  const dialog = page.getByRole('dialog', { name: 'WashGo terms of service', exact: true })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('heading', { name: /Booking and drop-off/ })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: /Personal data/ })).toBeAttached()
  await expect(dialog).not.toContainText('Đặt đơn và gửi đồ')
  await expect(dialog).toContainText('Deposit window: 45 minutes.')
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'I agree to the terms' }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.writes).toEqual([{ version: 'v1' }])
})

test('mobile dark terms show server policy without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await setup(page, true)
  const dialog = page.getByRole('dialog', { name: 'Terms of service', exact: true })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'I agree to the terms' })).toBeInViewport()
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
})

test('missing policy can be closed and retried without accepting nonexistent terms', async ({ page }) => {
  const state = await setup(page, false, true)
  const footer = page.locator('footer').getByRole('button', { name: 'Terms of service', exact: true })
  await footer.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close', exact: true }).last().click()
  await expect(dialog).toHaveCount(0)
  await footer.click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await footer.click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  state.missing = false
  await dialog.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(dialog.getByText('Server policy content')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'I agree to the terms' })).toBeDisabled()
  expect(state.writes).toHaveLength(0)
})
