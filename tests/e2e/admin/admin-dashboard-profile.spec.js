import { test, expect } from '@playwright/test'
import { setupAdmin as setup } from '../helpers/adminSession'

test('real order codes replace masked references for orders incidents and refunds across audit surfaces', async ({ page }) => {
  const state = await setup(page, { dark: true })
  const sources = [
    ['Order', '/wash-order', '22222222-2222-4222-8222-222222222222', 'WG2611281001'],
    ['Incident', '/incident', '33333333-3333-4333-8333-333333333333', 'WG2611281002'],
    ['RefundRequest', '/payment/refund-requests', '44444444-4444-4444-8444-444444444444', 'WG2611281003']
  ]
  for (const [, path, id, orderCode] of sources) {
    await page.route(`**/api${path}/${id}`, route => route.fulfill({ json: { succeeded: true, data: { id, orderCode } } }))
  }
  state.activities = sources.map(([resourceType, , resourceId], index) => ({ ...state.activity, id: `55555555-5555-4555-8555-${String(index).padStart(12, '0')}`, module: 'Order', action: 'CancelExpiredDeposit', resourceType, resourceId, resourceCode: 'WG[number]', reason: 'Phone [number]' }))
  await page.goto('/admin/profile')
  const activity = page.getByRole('heading', { name: 'Recent activity', exact: true }).locator('../..')
  for (const [, , , code] of sources) {
    await expect(activity.getByText(code, { exact: true })).toBeVisible()
  }
  await expect(activity).not.toContainText('WG[number]')
  await activity.getByRole('button', { name: 'Activity details', exact: true }).first().click()
  await expect(page.getByRole('dialog')).toContainText(sources[0][3])
  await expect(page.getByRole('dialog')).toContainText('Phone [number]')
  await page.keyboard.press('Escape')
  await page.goto('/admin/settings?tab=audit')
  const table = page.getByRole('table', { name: 'Activity log', exact: true })
  for (const [, , , code] of sources) {
    await expect(table.getByText(code, { exact: true })).toBeVisible()
  }
  await table.getByRole('button', { name: 'Activity details', exact: true }).first().click()
  await expect(page.getByRole('dialog')).toContainText(sources[0][3])
  await expect(page.getByRole('dialog')).not.toContainText('WG[number]')
})

test('review order codes resolve in personal and system audit and compact pagination stays on one line', async ({ page }) => {
  const state = await setup(page, { dark: true })
  const reviewId = '22222222-2222-4222-8222-222222222222'
  let lookups = 0
  await page.route(`**/api/rating/${reviewId}`, route => {
    lookups++
    return route.fulfill({ json: { succeeded: true, data: { id: reviewId, orderId: reviewId, orderCode: 'WG2611141234', overallStars: 5, isHidden: false, createdOn: 1794614400 } } })
  })
  state.activities = Array.from({ length: 29 }, (_, index) => ({ ...state.activity, id: `33333333-3333-4333-8333-${String(index).padStart(12, '0')}`, module: 'Rating', action: 'Show', resourceType: 'OrderRating', resourceId: reviewId, resourceCode: 'WG[number]' }))
  await page.setViewportSize({ width: 1440, height: 1080 })
  await page.goto('/admin/profile')
  const activity = page.getByRole('heading', { name: 'Recent activity', exact: true }).locator('../..')
  await expect(activity.getByText('WG2611141234', { exact: true })).toHaveCount(5)
  await expect(activity).not.toContainText('WG[number]')
  expect(lookups).toBe(1)
  const pagination = activity.getByRole('navigation', { name: 'Pagination', exact: true })
  await expect(pagination).toContainText('1 / 6')
  const fits = () => pagination.evaluate(nav => {
    const buttons = [...nav.querySelectorAll('button')]
    return nav.scrollWidth <= nav.clientWidth && Math.abs(buttons[0].getBoundingClientRect().top - buttons.at(-1).getBoundingClientRect().top) < 1
  })
  expect(await fits()).toBe(true)
  await pagination.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect(pagination).toContainText('2 / 6')
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await fits()).toBe(true)
  await page.setViewportSize({ width: 1440, height: 1080 })
  await page.goto('/admin/settings?tab=audit')
  const table = page.getByRole('table', { name: 'Activity log', exact: true })
  await expect(table.getByText('WG2611141234', { exact: true })).toHaveCount(10)
  await expect(table).not.toContainText('WG[number]')
  await table.getByRole('button', { name: 'Activity details', exact: true }).first().click()
  await expect(page.getByRole('dialog')).toContainText('WG2611141234')
})

test('new backend: session pages retain the current logical session outside the page', async ({ page }) => {
  const state = await setup(page)
  const current = state.sessions[0], other = state.sessions[1]
  state.sessions = [...Array.from({ length: 20 }, (_, index) => ({ ...other, id: `device-${index}`, userAgent: `Other device ${index}` })), current]
  await page.goto('/admin/profile')
  await expect(page.getByText('Current browser', { exact: true })).toBeVisible()
  await page.getByRole('heading', { name: 'Signed-in sessions', exact: true }).locator('..').getByRole('button', { name: 'Page 2', exact: true }).click()
  await expect.poll(() => state.calls.filter(row => row.path === '/auth/sessions').at(-1)?.query.page).toBe('2')
  await expect(page.getByText('Other device 10', { exact: true })).toBeVisible()
  await expect(page.getByText('Current browser', { exact: true })).toBeVisible()
  expect(state.revokes).toBe(0)
})

test('BE dispatch queues distinguish preparation, shipper assignment and actual customer pickup', async ({ page }) => {
  const state = await setup(page)
  state.dispatchQueues = { waitingCollectAssignment: 1, waitingCollection: 2, waitingReturnPreparation: 3, waitingReturnAssignment: 4, waitingReturnDelivery: 5, awaitingCustomerPickup: 6 }
  state.currentByStatus = { MerchantAssigned: 1, CollectionShipperAssigned: 2, Paid: 3, ReadyForReturnDispatch: 4, ReturnShipperAssigned: 5, ReadyToReturn: 6 }
  await page.goto('/admin')
  for (const [index, label] of ['Awaiting collection assignment', 'Awaiting shipper collection', 'Awaiting shop packing', 'Awaiting return assignment', 'Awaiting delivery to locker', 'Awaiting customer pickup'].entries()) {
    await expect(page.getByRole('heading', { name: label, exact: true }).locator('..')).toContainText(String(index + 1))
  }
})

test('admin dashboard uses real scoped aggregates and a distinct shared workspace', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'System overview', exact: true })).toBeVisible({ timeout: 20000 })
  await expect(page.getByText('WG-ADMIN-02', { exact: true })).toBeVisible()
  await expect(page.getByText('WG-WAIT-01', { exact: true })).toBeVisible()
  await expect(page.getByText('Waiting 17 hours 31 minutes', { exact: true })).toBeVisible()
  await expect(page.getByText(/Revenue uses payment\/refund dates/)).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Active merchants', exact: true }).locator('..')).toContainText('12')
  await expect(page.getByRole('heading', { name: 'Active customers', exact: true }).locator('..')).toContainText('123')
  await expect(page.getByRole('group', { name: 'Revenue chart', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Merchant management', exact: true })).toHaveAttribute('href', '/admin/merchants')
  await page.getByRole('button', { name: 'Collapse navigation', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Expand navigation', exact: true })).toBeVisible()
  expect(state.calls.some((call) => call.path === '/merchant/dashboard')).toBe(false)
  const finance = state.calls.find((call) => call.path === '/finance/revenue-report').body
  expect(finance).not.toHaveProperty('merchantId')
  expect(state.calls.some(call => call.path === '/wash-order/summary' || call.path === '/merchant/filter' || call.path === '/locker/summary')).toBe(false)
  expect(state.calls.find(call => call.path === '/admin/dashboard').query).toMatchObject({ period: 'custom', fromDate: String(finance.fromDate), toDate: String(finance.toDate) })
})
test('custom dates anchor below the control and persist after reload', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/admin')
  await page.getByRole('button', { name: 'Custom', exact: true }).click()
  const popup = page.getByRole('dialog')
  await popup.getByLabel('From date', { exact: true }).fill('2026-11-01')
  await popup.getByLabel('To date', { exact: true }).fill('2026-11-07')
  await popup.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(page).toHaveURL(/period=custom/)
  await expect.poll(() => state.calls.filter((call) => call.path === '/finance/revenue-report').at(-1)?.body).toEqual({ fromDate: 1793466000, toDate: 1794070799, granularity: 'day' })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'System overview', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Custom', exact: true })).toHaveAttribute('aria-pressed', 'true')
})
test('finance failure can retry without hiding other dashboard data', async ({ page }) => {
  const state = await setup(page)
  state.revenueError = true
  await page.goto('/admin')
  await expect(page.getByText('WG-ADMIN-02', { exact: true })).toBeVisible({ timeout: 20000 })
  await expect(page.getByRole('alert').first()).toBeVisible()
  state.revenueError = false
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await expect(page.getByText('Ben Thanh Laundry', { exact: true })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})
for (const dark of [false, true]) {
  test(`Admin profile and compact header fit mobile and tablet in ${dark ? 'dark' : 'light'} mode`, async ({ page }) => {
    const state = await setup(page, { dark })
    state.profile.fullName = 'Administrator with a long display name for responsive layout'
    state.profile.email = 'administrator.with.a.very.long.email.address@example.test'
    await page.goto('/admin/profile')
    await expect(page.getByRole('heading', { name: 'Personal profile', exact: true })).toBeVisible({ timeout: 20000 })
    await expect(page.getByRole('heading', { name: state.profile.fullName, exact: true })).toBeVisible()
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 844 })
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      const header = page.locator('header').first()
      await expect(header.getByRole('button', { name: 'Change language', exact: true })).toBeHidden()
      await expect(header.getByRole('button', { name: /Switch to .* mode/ })).toBeHidden()
      await expect(header.getByRole('button', { name: 'Open account menu', exact: true })).toBeVisible()
      await expect(header.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Edit information', exact: true })).toBeInViewport()
    }
    await page.getByRole('button', { name: 'Open navigation', exact: true }).click()
    const drawer = page.getByRole('dialog', { name: 'Admin navigation', exact: true })
    await expect(drawer.getByRole('button', { name: 'Change language', exact: true })).toBeVisible()
    await expect(drawer.getByRole('button', { name: /Switch to .* mode/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(page.locator('header').first().getByRole('button', { name: 'Change language', exact: true })).toBeVisible()
    expect(state.saves).toBe(0)
  })
}

test('mobile dark profile uses Admin data and keeps editable controls responsive', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const state = await setup(page, { dark: true })
  await page.goto('/admin/profile')
  await expect(page.getByRole('heading', { name: 'Personal profile', exact: true })).toBeVisible({ timeout: 20000 })
  await expect(page.getByRole('button', { name: 'Edit information', exact: true })).toBeEnabled()
  await expect(page.getByText('0901234567', { exact: true })).toBeVisible()
  await expect(page.getByText('Department', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Display language', { exact: true })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Open navigation', exact: true }).click()
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click()
  await expect(page).toHaveURL('/admin')
  await page.getByRole('button', { name: 'Open account menu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Personal profile', exact: true }).click()
  await expect(page).toHaveURL('/admin/profile')
  expect(state.calls.some((call) => call.path === '/customer/me' || call.path === '/merchant-profile')).toBe(false)
})
test('profile signs out the current session and returns to public Home', async ({ page }) => {
  const state = await setup(page)
  const publicRequests = []
  await page.route('**/api/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(/^\/api/, '')
    if (!path.startsWith('/customer/') && path !== '/policy/current') {
      return route.fallback()
    }
    expect(state.logout).toBe(1)
    expect(request.headers().authorization).toBeUndefined()
    publicRequests.push(path)
    if (path === '/policy/current') {
      return route.fulfill({ json: { succeeded: true, data: { terms: { version: 'public-v1', title: 'Service terms', content: 'Public service terms' }, rules: {} } } })
    }
    if (path === '/customer/services/filter' || path === '/customer/lockers') {
      return route.fulfill({ json: { succeeded: true, list: [], total: 0, currentPage: 1, totalPages: 0 } })
    }
    if (path === '/customer/reviews') {
      return route.fulfill({ json: { succeeded: true, data: { items: [], total: 0, page: 1, take: 4, hasMore: false } } })
    }
    if (path === '/customer/reviews/summary') {
      return route.fulfill({ json: { succeeded: true, data: { total: 0, averageStars: null, distribution: [1, 2, 3, 4, 5].map(stars => ({ stars, count: 0, rate: 0 })) } } })
    }
    throw new Error(`Unexpected public Home API: ${path}`)
  })
  await page.goto('/admin/profile')
  await page.getByRole('main').getByRole('button', { name: 'Sign out', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  await expect(page.locator('header').getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  await expect.poll(() => new Set(publicRequests).size).toBe(5)
  await expect.poll(() => page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem('persist:root')).auth))).toMatchObject({ user: null, accessToken: null, refreshToken: null })
  expect(state.logout).toBe(1)
})
test('guests cannot query Admin data', async ({ page }) => {
  const state = await setup(page, { guest: true })
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/login$/)
  expect(state.calls).toHaveLength(0)
})

test('Admin profile saves owned avatar and exact version, updates header identity and has no 2FA UI', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/admin/profile')
  await expect(page.getByText(/two.factor|2FA/i)).toHaveCount(0)
  await page.getByRole('button', { name: 'Edit information', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('textbox', { name: 'Email address', exact: true })).toBeDisabled()
  await dialog.getByRole('textbox', { name: 'Full name', exact: true }).fill('Updated Admin')
  await dialog.getByRole('textbox', { name: 'Phone number', exact: true }).fill('0987654321')
  await dialog.getByLabel('Add photos', { exact: true }).setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf1cAAAAASUVORK5CYII=', 'base64') })
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(JSON.parse(state.savedRaw).expectedVersion).toBe('63935071200123457')
  expect(state.savedRaw).not.toMatch(/"(?:role|email|userId|id)":/)
  expect(state.profile.avatar).toBe('/uploads/mock/admin-avatar.png')
  await expect(page.getByRole('button', { name: 'Open account menu', exact: true })).toContainText('Updated Admin')
  await expect(page.getByText('0987654321', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Edit information', exact: true }).click()
  await dialog.getByRole('textbox', { name: 'Full name', exact: true }).fill('Updated Again')
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(JSON.parse(state.savedRaw).avatar).toBeNull()
  expect(state.profile.avatar).toBe('/uploads/mock/admin-avatar.png')
})

test('Admin profile stale data and unknown writes block duplicate saves', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/admin/profile')
  await page.getByRole('button', { name: 'Edit information', exact: true }).click()
  let dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Full name', exact: true }).fill('Draft name')
  state.profile.version = '63935071200123458'
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('profile has changed')
  expect(state.saves).toBe(0)
  await dialog.getByRole('button', { name: 'Close', exact: true }).last().click()
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await page.getByRole('button', { name: 'Edit information', exact: true }).click()
  dialog = page.getByRole('dialog')
  state.unknownSave = true
  await dialog.getByRole('textbox', { name: 'Full name', exact: true }).fill('Another draft')
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('result is unknown')
  await expect(dialog.getByRole('button', { name: 'Save changes', exact: true })).toBeDisabled()
  expect(state.saves).toBe(1)
})

test('password change validates confirmation, handles a wrong current password and retains this session', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/admin/profile')
  await page.getByRole('button', { name: 'Change password', exact: true }).click()
  const dialog = page.getByRole('dialog')
  for (const [label, placeholder] of [['Current password', 'Enter your current password'], ['New password', 'Enter your new password'], ['Confirm new password', 'Re-enter your new password']]) {
    const field = dialog.getByLabel(label, { exact: true })
    await expect(field).toHaveAttribute('placeholder', placeholder)
    await expect(field).toHaveAttribute('type', 'password')
    const group = field.locator('../..')
    await group.getByRole('button', { name: 'Show password', exact: true }).click()
    await expect(field).toHaveAttribute('type', 'text')
    await group.getByRole('button', { name: 'Hide password', exact: true }).click()
    await expect(field).toHaveAttribute('type', 'password')
  }
  expect(state.passwords).toBe(0)
  await dialog.getByLabel('Current password', { exact: true }).fill('OldPassword123')
  await dialog.getByLabel('New password', { exact: true }).fill('NewPassword123')
  await dialog.getByLabel('Confirm new password', { exact: true }).fill('mismatch')
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(dialog.getByText('New password confirmation does not match.', { exact: true })).toBeVisible()
  expect(state.passwords).toBe(0)
  await dialog.getByLabel('Confirm new password', { exact: true }).fill('NewPassword123')
  state.wrongPassword = true
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  state.wrongPassword = false
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.sessions.map(row => row.isCurrent)).toEqual([true])
  expect(state.passwords).toBe(2)
  expect(await page.evaluate(() => localStorage.getItem('persist:root'))).not.toContain('NewPassword123')
})

test('revoking other sessions requires confirmation and keeps the current session', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/admin/profile')
  await page.getByRole('button', { name: 'Sign out other sessions', exact: true }).click()
  let dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('current session will be kept')
  await dialog.getByRole('button', { name: 'Close', exact: true }).last().click()
  expect(state.revokes).toBe(0)
  await page.getByRole('button', { name: 'Sign out other sessions', exact: true }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Other device', { exact: true })).toHaveCount(0)
  expect(state.sessions.map(row => row.isCurrent)).toEqual([true])
  expect(state.revokes).toBe(1)
})

test('system audit filters and details are read-only; personal activities never send an actor override', async ({ page }) => {
  const state = await setup(page)
  state.activity.details = { changed: 'phone', actorId: 'hidden-actor-id', nested: { resourceId: 'hidden-resource-id', note: 'Visible note' } }
  await page.goto('/admin/profile')
  await expect(page.getByText('AdminProfile · Update', { exact: true })).toBeVisible()
  expect(state.auditQueries[0]).toMatchObject({ personal: true, query: { page: '1', take: '5' } })
  expect(state.auditQueries[0].query).not.toHaveProperty('actorId')
  await page.goto('/admin/settings?tab=audit')
  await expect(page.getByRole('tab', { name: 'Activity log', exact: true })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('combobox', { name: 'Module', exact: true }).click()
  await page.getByRole('option', { name: 'Auth', exact: true }).click()
  await page.getByRole('combobox', { name: 'Keyword', exact: true }).fill('sign')
  await page.getByRole('combobox', { name: 'Keyword', exact: true }).press('Escape')
  await expect(page.getByRole('button', { name: 'Apply filters', exact: true })).toHaveCount(0)
  await expect.poll(() => state.auditQueries.at(-1).query.module).toBe('Auth')
  await page.getByRole('combobox', { name: 'Result', exact: true }).click()
  await page.getByRole('option', { name: 'Denied', exact: true }).click()
  await expect.poll(() => state.auditQueries.at(-1).query.result).toBe(3)
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect.poll(() => state.auditQueries.at(-1).query.page).toBe(2)
  await page.getByRole('button', { name: 'Activity details', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('request-safe')
  await expect(dialog).not.toContainText('hidden-actor-id')
  await expect(dialog).not.toContainText('hidden-resource-id')
  await expect(dialog).toContainText('Visible note')
  await expect(dialog).toContainText('phone')
  expect(state.calls.filter(call => call.path.startsWith('/admin/audit-logs') && ['PUT', 'DELETE'].includes(call.method))).toHaveLength(0)
})

test('operational alerts filter and page separately from global counts and dashboard dates', async ({ page }) => {
  const state = await setup(page)
  state.alertRows = Array.from({ length: 7 }, (_, i) => ({ type: i < 5 ? 1 : 8, severity: i < 5 ? 3 : 2, source: 'Rule', resourceType: i < 5 ? 'Order' : 'Locker', resourceId: `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`, resourceCode: `ALERT-${i}`, deadline: '2026-11-09T00:00:00Z', overdueMinutes: 100 }))
  await page.goto('/admin')
  await expect(page.getByText('ALERT-4', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect(page.getByText('ALERT-6', { exact: true })).toBeVisible()
  await page.getByRole('combobox', { name: 'Alert type', exact: true }).click()
  await page.getByRole('option', { name: 'Locker nearly full', exact: true }).click()
  await expect.poll(() => state.alertQueries.at(-1)).toMatchObject({ page: '1', take: '5', type: '8' })
  await expect(page.getByText('Alert list · 2 results', { exact: true })).toBeVisible()
  await expect(page.getByText(/7 rule-based alerts across the system/)).toBeVisible()
  expect(state.alertQueries.at(-1)).not.toHaveProperty('fromDate')
  await expect(page.getByRole('link', { name: 'ALERT-5', exact: true })).toHaveAttribute('href', '/admin/lockers?locker=11111111-1111-4111-8111-000000000005')
})

test('a server profile conflict keeps the draft and requires a fresh review', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/admin/profile')
  await page.getByRole('button', { name: 'Edit information', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Full name', exact: true }).fill('Conflicting draft')
  state.profileConflict = true
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('profile has changed')
  await expect(dialog.getByRole('button', { name: 'Save changes', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('textbox', { name: 'Full name', exact: true })).toHaveValue('Conflicting draft')
  expect(state.profile.fullName).toBe('WashGo Admin')
  expect(state.saves).toBe(1)
  await dialog.getByRole('button', { name: 'Close', exact: true }).first().click()
  await expect(dialog).toHaveCount(0)
})

test('profile paginates activity inline and refreshes every section from the top', async ({ page }) => {
  const state = await setup(page)
  state.activities = Array.from({ length: 12 }, (_, i) => ({ ...state.activity, id: `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`, action: `Update ${i + 1}` }))
  state.sessions[0].userAgent = 'Mozilla/5.0 Windows Chrome Safari '.repeat(12)
  await page.setViewportSize({ width: 1440, height: 1080 })
  await page.goto('/admin/profile')
  await expect(page.getByRole('heading', { name: 'Personal profile', exact: true })).toBeVisible({ timeout: 20000 })
  await expect(page.getByText('AdminProfile · Update 3', { exact: true })).toBeVisible()
  await expect(page.getByText('AdminProfile · Update 5', { exact: true })).toBeVisible()
  await expect(page.getByText('AdminProfile · Update 6', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'View all', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Edit information', exact: true })).toHaveClass(/bg-primary/)
  const sessions = page.getByRole('heading', { name: 'Signed-in sessions', exact: true }).locator('..')
  await expect(sessions.locator('dt').filter({ hasText: /^Signed in$/ }).first()).toHaveCSS('font-weight', '700')
  const device = page.getByText(state.sessions[0].userAgent, { exact: true })
  await device.hover()
  await expect(page.getByRole('tooltip')).toContainText(state.sessions[0].userAgent)
  await page.mouse.move(0, 0)
  await page.getByRole('heading', { name: 'Recent activity', exact: true }).locator('../..').getByRole('button', { name: 'Next page', exact: true }).click()
  await expect(page.getByText('AdminProfile · Update 10', { exact: true })).toBeVisible()
  expect(state.auditQueries.at(-1)).toMatchObject({ personal: true, query: { page: '2', take: '5' } })
  await page.getByRole('button', { name: 'Activity details', exact: true }).first().click()
  const detail = page.getByRole('dialog')
  await expect(detail).toContainText('request-safe')
  await detail.getByRole('button', { name: 'Close', exact: true }).first().click()
  await expect(detail).toHaveCount(0)
  const paths = ['/admin/profile', '/admin/me/activities', '/auth/security', '/auth/sessions']
  const counts = paths.map(path => state.calls.filter(call => call.path === path).length)
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  for (const [index, path] of paths.entries()) {
    await expect.poll(() => state.calls.filter(call => call.path === path).length).toBeGreaterThan(counts[index])
  }
  await expect(page.getByText('AdminProfile · Update 3', { exact: true })).toBeVisible()
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
