import { expect, test } from '@playwright/test'
import { STAGING_API, apiAs, hasSession, sessionFile, waitForApi, waitForBackend } from './helpers/staging'

// Read-only checks with a real Customer session captured by save-sessions.mjs; nothing is created or changed.
test.skip(!hasSession('customer'), 'Run node tests/e2e-staging/save-sessions.mjs customer first')
test.use({ storageState: hasSession('customer') ? sessionFile('customer') : undefined })

test.beforeAll(async ({ request }) => {
  await waitForBackend(request)
})

test.describe('Customer on staging', () => {
  test('session is accepted by the real backend', async ({ page }) => {
    const me = waitForApi(page, 'GET', '/auth/me')
    await page.goto('/')
    const res = await me
    expect(res.status()).toBe(200)
    expect((await res.json()).data.role).toBe('Customer')
  })

  test('order list matches the orders stored in the backend', async ({ page }) => {
    const mine = waitForApi(page, 'POST', '/wash-order/mine')
    await page.goto('/orders')
    const body = await (await mine).json()
    expect(body.succeeded).toBe(true)
    await expect(page.getByText(`${body.total} đơn hàng tìm thấy`)).toBeVisible()
    for (const order of body.list.slice(0, 3)) {
      await expect(page.getByText(order.orderCode, { exact: true }).first()).toBeVisible()
    }
  })

  test('order detail shows the same order the backend returns', async ({ page }) => {
    const mine = waitForApi(page, 'POST', '/wash-order/mine')
    await page.goto('/orders')
    const first = (await (await mine).json()).list[0]
    test.skip(!first, 'Customer has no orders on staging')
    const detail = waitForApi(page, 'GET', `/wash-order/${first.id}`)
    await page.goto(`/orders/${first.id}`)
    const order = (await (await detail).json()).data
    expect(order.id).toBe(first.id)
    await expect(page.getByText(order.orderCode, { exact: true }).first()).toBeVisible()
    await expect(page.getByText(order.lockerName).first()).toBeVisible()
  })

  test('profile shows the account data held by the backend', async ({ page }) => {
    const me = waitForApi(page, 'GET', '/customer/me')
    await page.goto('/profile')
    const profile = (await (await me).json()).data
    await expect(page.getByText(profile.email).first()).toBeVisible()
    await expect(page.getByText(profile.fullName).first()).toBeVisible()
    const points = new Intl.NumberFormat('vi-VN').format(profile.loyaltyAvailablePoints ?? profile.loyaltyPoints)
    await expect(page.getByText(points, { exact: true }).first()).toBeVisible()
  })

  test('create-order wizard offers the live service catalogue', async ({ page }) => {
    const services = waitForApi(page, 'POST', '/customer/services/filter')
    await page.goto('/orders/new')
    const body = await (await services).json()
    expect(body.list.length).toBeGreaterThan(0)
    await expect(page.getByText('Chọn dịch vụ').first()).toBeVisible()
    await expect(page.getByText(body.list[0].name, { exact: true }).first()).toBeVisible()
  })

  test('notification centre count matches the backend', async ({ page, request }) => {
    await page.goto('/notifications')
    const res = await apiAs(page, request, 'POST', '/notification/filter', { page: 1, take: 10 })
    const data = (await res.json()).data
    await expect(page.getByRole('status').filter({ hasText: 'thông báo tìm thấy' })).toHaveText(`${data.total} thông báo tìm thấy`)
  })

  test('complaint list matches the incidents stored in the backend', async ({ page }) => {
    const list = waitForApi(page, 'POST', '/incident/mine/filter')
    await page.goto('/complaints')
    const body = await (await list).json()
    await expect(page.getByText(`${body.total} khiếu nại đã gửi`)).toBeVisible()
  })

  test('a customer token cannot call admin endpoints', async ({ page, request }) => {
    await page.goto('/')
    const auth = await page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem('persist:root')).auth))
    const res = await request.post(`${STAGING_API}/wash-order/filter`, {
      data: { page: 1, take: 1 },
      headers: { Authorization: `Bearer ${auth.accessToken}` }
    })
    expect([401, 403]).toContain(res.status())
  })
})
