import { expect, test } from '@playwright/test'
import { STAGING_API, expectCountLabel, expectKpi, hasSession, readAuth, sessionFile, waitForApi, waitForBackend } from './helpers/staging'

// Read-only checks for Merchant, Shipper and Admin with real sessions; nothing is created or changed.

test.beforeAll(async ({ request }) => {
  await waitForBackend(request)
})

async function expectRole(page, role) {
  const me = await readAuth(page)
  expect(me?.user?.role).toBe(role)
}

test.describe('Merchant on staging', () => {
  test.skip(!hasSession('merchant'), 'Run node tests/e2e-staging/save-sessions.mjs merchant first')
  test.use({ storageState: hasSession('merchant') ? sessionFile('merchant') : undefined })

  test('order management lists the orders assigned to this store', async ({ page }) => {
    const list = waitForApi(page, 'POST', '/wash-order/filter')
    await page.goto('/merchant/orders')
    await expectRole(page, 'Merchant')
    const body = await (await list).json()
    await expectCountLabel(page, body.total, 'đơn hàng tìm thấy')
    for (const order of body.list.slice(0, 3)) {
      await expect(page.getByText(order.orderCode, { exact: true }).first()).toBeVisible()
    }
  })

  test('shipper team page matches the backend', async ({ page }) => {
    const list = waitForApi(page, 'POST', '/shipper/filter')
    await page.goto('/merchant/shippers')
    const body = await (await list).json()
    await expectCountLabel(page, body.total, 'shipper tìm thấy')
  })

  test('locker page shows only lockers linked to this store', async ({ page }) => {
    const list = waitForApi(page, 'POST', '/locker/filter')
    await page.goto('/merchant/lockers')
    const body = await (await list).json()
    await expectCountLabel(page, body.total, 'locker tìm thấy')
    for (const locker of body.list) {
      await expect(page.getByText(locker.name, { exact: true }).first()).toBeVisible()
    }
  })

  test('a merchant token cannot call admin endpoints', async ({ page, request }) => {
    await page.goto('/merchant')
    const auth = await readAuth(page)
    const res = await request.get(`${STAGING_API}/admin/accounts/summary`, { headers: { Authorization: `Bearer ${auth.accessToken}` } })
    expect(res.status()).toBe(403)
  })
})

test.describe('Shipper on staging', () => {
  test.skip(!hasSession('shipper'), 'Run node tests/e2e-staging/save-sessions.mjs shipper first')
  test.use({ storageState: hasSession('shipper') ? sessionFile('shipper') : undefined })

  test('task list shows the pending tasks held by the backend', async ({ page }) => {
    const list = waitForApi(page, 'POST', '/shipper-tasks/filter')
    await page.goto('/shipper/tasks')
    await expectRole(page, 'Shipper')
    const body = await (await list).json()
    await expectCountLabel(page, body.total, 'nhiệm vụ đang chờ')
  })

  test('delivery history matches completed pickups and returns', async ({ page }) => {
    const list = waitForApi(page, 'POST', '/shipper-delivery/history')
    await page.goto('/shipper/history')
    const body = await (await list).json()
    await expectCountLabel(page, body.total, 'lượt giao nhận tìm thấy')
    for (const item of body.list.slice(0, 3)) {
      await expect(page.getByText(item.orderCode, { exact: true }).first()).toBeVisible()
    }
  })

  test('a shipper token cannot call admin endpoints', async ({ page, request }) => {
    await page.goto('/shipper')
    const auth = await readAuth(page)
    const res = await request.get(`${STAGING_API}/admin/accounts/summary`, { headers: { Authorization: `Bearer ${auth.accessToken}` } })
    expect(res.status()).toBe(403)
  })
})

test.describe('Admin on staging', () => {
  test.skip(!hasSession('admin'), 'Run node tests/e2e-staging/save-sessions.mjs admin first')
  test.use({ storageState: hasSession('admin') ? sessionFile('admin') : undefined })

  test('system-wide order list matches the backend', async ({ page }) => {
    const list = waitForApi(page, 'POST', '/wash-order/filter')
    await page.goto('/admin/orders')
    await expectRole(page, 'Admin')
    const body = await (await list).json()
    await expectCountLabel(page, body.total, 'đơn hàng tìm thấy')
    for (const order of body.list.slice(0, 3)) {
      await expect(page.getByText(order.orderCode, { exact: true }).first()).toBeVisible()
    }
  })

  test('account management totals match the backend summary', async ({ page }) => {
    const summary = waitForApi(page, 'GET', '/admin/accounts/summary')
    await page.goto('/admin/accounts')
    const data = (await (await summary).json()).data
    await expectKpi(page, 'Tổng tài khoản chưa xóa', data.total - (data.deleted ?? 0))
    await expectKpi(page, 'Đang hoạt động', data.active)
    await expectKpi(page, 'Đang khóa', data.locked)
  })

  test('merchant management lists every partner store', async ({ page }) => {
    const list = waitForApi(page, 'POST', '/merchant/filter')
    await page.goto('/admin/merchants')
    const body = await (await list).json()
    await expectCountLabel(page, body.total, 'Merchant tìm thấy')
    for (const merchant of body.list) {
      await expect(page.getByText(merchant.businessName ?? merchant.name, { exact: true }).first()).toBeVisible()
    }
  })

  test('locker management box counts match the backend summary', async ({ page }) => {
    const summary = waitForApi(page, 'GET', '/locker/summary')
    await page.goto('/admin/lockers')
    const data = (await (await summary).json()).data
    await expectCountLabel(page, data.totalLockers, 'locker tìm thấy')
    await expect(page.getByText('Tổng ô tủ').first()).toBeVisible()
    await expect(page.getByText(String(data.totalBoxes), { exact: true }).first()).toBeVisible()
  })
})
