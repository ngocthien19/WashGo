import { test, expect } from '@playwright/test'

// Public fixtures used exclusively by the mocked authentication routes below.
const testCredentials = { current: 'TemporaryPass123', next: 'MyNewPassword123' }

async function setup(page, role, firstLogin = true, required = firstLogin) {
  const user = { id: `first-${role}`, fullName: 'Assigned account', email: 'assigned@example.test', role }
  const state = { passwords: [], businessReads: [], passwordError: true, required }
  await page.addInitScript(() => {
    if (!localStorage.getItem('persist:root')) {
      localStorage.setItem('persist:root', JSON.stringify({ preferences: JSON.stringify({ language: 'en' }), _persist: JSON.stringify({ version: 1, rehydrated: true }) }))
    }
  })
  await page.route('https://accounts.google.com/**', route => route.abort())
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace(/^\/api/, '')
    const ok = data => route.fulfill({ json: { succeeded: true, data } })
    if (path === '/auth/login') {
      return ok({ user: { ...user, firstLogin, requiresPasswordChange: state.required }, accessToken: 'access', refreshToken: 'refresh', expiresAt: '2099-01-01T00:00:00Z' })
    }
    if (path === '/auth/me') {
      return ok({ ...user, firstLogin: false, requiresPasswordChange: state.required })
    }
    if (path === '/auth/change-password') {
      state.passwords.push(request.postDataJSON())
      if (!state.passwordError) {
        state.required = false
      }
      return state.passwordError ? route.fulfill({ status: 400, json: { succeeded: false, message: 'Current password is incorrect.' } }) : ok(true)
    }
    if (!path.startsWith('/auth/')) {
      state.businessReads.push(path)
    }
    return route.fulfill({ status: 404, json: { succeeded: false } })
  })
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill(` ${testCredentials.current.slice(0, 9)} ${testCredentials.current.slice(9)} `)
  await page.locator('form').getByRole('button', { name: 'Sign in', exact: true }).click()
  return state
}

for (const role of ['Merchant', 'Shipper']) {
  test(`${role} must change the emailed password before mounting its workspace`, async ({ page }) => {
    const state = await setup(page, role)
    const dialog = page.getByRole('dialog', { name: 'Change your initial password', exact: true })
    await expect(dialog).toBeVisible()
    expect(state.businessReads).toEqual([])
    await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await page.mouse.click(2, 2)
    await expect(dialog).toBeVisible()
    await page.reload()
    await expect(dialog).toBeVisible()
    await page.goto(role === 'Merchant' ? '/merchant/orders' : '/shipper/profile')
    await expect(dialog).toBeVisible()
    expect(state.businessReads).toEqual([])
    await dialog.getByLabel('Current password', { exact: true }).fill(` ${testCredentials.current.slice(0, 9)} ${testCredentials.current.slice(9)} `)
    await dialog.getByLabel('New password', { exact: true }).fill(` ${testCredentials.next.slice(0, 5)} ${testCredentials.next.slice(5)} `)
    await expect(dialog.getByLabel('New password', { exact: true })).toHaveValue(testCredentials.next)
    await dialog.getByLabel('Confirm new password', { exact: true }).fill('Mismatch123')
    await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
    expect(state.passwords).toEqual([])
    await dialog.getByLabel('Confirm new password', { exact: true }).fill(` ${testCredentials.next.slice(0, 5)} ${testCredentials.next.slice(5)} `)
    await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
    await expect(dialog.getByRole('alert')).toBeVisible()
    expect(state.businessReads).toEqual([])
    state.passwordError = false
    await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    expect(state.passwords.at(-1)).toEqual({ currentPassword: testCredentials.current, newPassword: testCredentials.next, confirmNewPassword: testCredentials.next, revokeOtherSessions: true })
    await expect.poll(() => state.businessReads.length, { timeout: 15000 }).toBeGreaterThan(0)
    await expect.poll(() => page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem('persist:root')).auth).passwordChangePendingIds || [])).toEqual([])
    expect(await page.evaluate(() => localStorage.getItem('persist:root'))).not.toContain(testCredentials.next)
    await page.reload()
    await expect(dialog).toHaveCount(0)
  })
}

test('a returning Merchant can use the workspace without the initial-password modal', async ({ page }) => {
  const state = await setup(page, 'Merchant', false)
  await expect.poll(() => state.businessReads.length).toBeGreaterThan(0)
  await expect(page.getByRole('dialog', { name: 'Change your initial password', exact: true })).toHaveCount(0)
})


test('a returning Merchant with a server password requirement is gated even when firstLogin is false', async ({ page }) => {
  const state = await setup(page, 'Merchant', false, true)
  await expect(page.getByRole('dialog', { name: 'Change your initial password', exact: true })).toBeVisible()
  expect(state.businessReads).toEqual([])
  await page.reload()
  await expect(page.getByRole('dialog', { name: 'Change your initial password', exact: true })).toBeVisible()
  expect(state.businessReads).toEqual([])
})

test('an explicit false server flag does not gate an account solely because firstLogin is true', async ({ page }) => {
  const state = await setup(page, 'Merchant', true, false)
  await expect.poll(() => state.businessReads.length).toBeGreaterThan(0)
  await expect(page.getByRole('dialog', { name: 'Change your initial password', exact: true })).toHaveCount(0)
})
