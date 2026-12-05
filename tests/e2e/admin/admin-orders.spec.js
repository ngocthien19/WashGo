import { paymentOverviewFixture, merchantFinanceFixture } from '../../../src/test/fixtures/paymentOverview'
import { expectQuietDismissal } from '../helpers/modalDismissal'
import { expect, test } from '@playwright/test'
import { setupAdminOrders, orderId, merchantId, serviceId } from '../helpers/adminOrderSession'

test('Admin sees the provisional service price and voucher discount before payment is due', async ({ page }) => {
  const state = await setupAdminOrders(page, { status: 1 })
  Object.assign(state.orders[0], { totalAmount: 80000, discountAmount: 5600, finalAmount: 74400, actualWeightKg: null })
  state.overview = paymentOverviewFixture(orderId, { serviceValueBeforePoints: 74400, servicePricingState: 'Provisional', heldPointsApplicable: 0, points: { held: 0, redeemed: 0, pendingReturn: 0, returned: 0, rewardsReversed: 0, netRedeemed: 0 }, sessions: [], currentSessionId: null })
  state.overview.obligations = state.overview.obligations.map(row => ({ ...row, applicability: 'NotYetPayable', due: 0, paid: 0, outstanding: 0 }))
  Object.assign(state.overview.totals, { grossOutstanding: 0, cashOutstandingAfterPoints: 0, cashPaid: 0, cashTargetTotal: 0 })
  await page.goto(`/admin/orders/${orderId}`)
  const breakdown = page.getByRole('region', { name: 'Order price breakdown', exact: true })
  await expect(breakdown.getByText('Estimated total', { exact: true }).locator('..')).toContainText('74,400', { timeout: 20000 })
  await expect(breakdown.getByText('Service price', { exact: true }).locator('..')).toContainText('80,000')
  await expect(breakdown.getByText('Discount', { exact: true }).locator('..')).toContainText('5,600')
  await expect(breakdown.getByText(/Estimated amount; subject to change/)).toBeVisible()
  await expect(breakdown.getByText('Reward points applied', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Total outstanding', { exact: true })).toHaveCount(0)
  expect(state.calls.some(call => call.path.startsWith('/payment/'))).toBe(false)
  expect(state.writes).toHaveLength(0)
})

test('Admin payment overview refreshes points and total with an unchanged order revision', async ({ page }) => {
  const state = await setupAdminOrders(page, { status: 8, merchant: true })
  state.overview = paymentOverviewFixture(orderId)
  const paymentCalls = []
  page.on('request', request => {
    if (request.url().includes('/payment/')) {
      paymentCalls.push(request.url())
    }
  })
  await page.goto(`/admin/orders/${orderId}`)
  const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Payment summary', exact: true }) })
  await expect(panel.getByText('Service price')).toBeVisible({ timeout: 20000 })
  await expect(panel.getByText('Reward points applied', { exact: true })).toBeVisible()
  await expect(panel.getByText('Total outstanding', { exact: true }).locator('..')).toContainText('239,200')
  Object.assign(state.overview.totals, { dataStatus: 'Partial', cashOutstandingAfterPoints: 240000, cashTargetTotal: 240000 })
  state.overview.heldPointsApplicable = 0
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await expect(panel.getByText('Total outstanding', { exact: true }).locator('..')).toContainText('240,000')
  expect(paymentCalls).toEqual([])
  expect(state.writes).toHaveLength(0)
})

test('Admin order header omits status descriptions while keeping deadline controls', async ({ page }) => {
  await setupAdminOrders(page, { status: 8, merchant: true })
  await page.goto(`/admin/orders/${orderId}`)
  await expect(page.getByRole('heading', { name: 'WG-ADMIN-01', exact: true })).toBeVisible()
  await expect(page.getByText('Processing is finished. Await confirmed customer payment for laundry charges.', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Order deadlines', exact: true })).toBeVisible()
})

test('staff overview access failure can retry without using Customer payment APIs', async ({ page }) => {
  const state = await setupAdminOrders(page, { status: 8, merchant: true })
  state.overviewError = 404
  state.overview = paymentOverviewFixture(orderId)
  await page.goto(`/admin/orders/${orderId}`)
  const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Payment summary', exact: true }) })
  await expect(panel.getByRole('alert')).toBeVisible({ timeout: 20000 })
  await expect(panel.getByText('Reward points applied', { exact: true })).toHaveCount(0)
  state.overviewError = 0
  await panel.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(panel.getByText('Reward points applied', { exact: true })).toBeVisible()
  expect(state.calls.some(call => call.path.startsWith('/payment/'))).toBe(false)
  expect(state.writes).toHaveLength(0)
})

test('Admin order list uses the compact server balance without a request per row', async ({ page }) => {
  const state = await setupAdminOrders(page, { status: 8, merchant: true })
  state.orders[0].paymentOverview = paymentOverviewFixture(orderId).totals
  await page.goto('/admin/orders')
  const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: 'WG-ADMIN-01', exact: true }) })
  await expect(row).toContainText('239,200', { timeout: 20000 })
  Object.assign(state.orders[0].paymentOverview, { dataStatus: 'RequiresReview', cashOutstandingAfterPoints: null, cashPaid: null, cashTargetTotal: null })
  await page.reload()
  await expect(row).toContainText('Not confirmed')
  await expect(row).toContainText('Payment requires reconciliation')
  expect(state.calls.some(call => call.path.endsWith('/payment-overview'))).toBe(false)
})

test('backend sync: expired deposit cancellation reviews fees and sends guarded reason once', async ({ page }) => {
  const state = await setupAdminOrders(page, { status: 1 })
  state.orders[0].isDepositExpired = true
  state.orders[0].depositDeadline = '2026-11-08T09:30:00Z'
  state.orders[2].status = 3
  state.orders[2].isDepositExpired = true
  await page.goto('/admin/orders')
  const expired = page.getByRole('row').filter({ has: page.getByRole('link', { name: 'WG-ADMIN-01', exact: true }) })
  await expect(expired).toHaveAttribute('data-deposit-expired', 'true')
  await expect(expired.getByText('Drop-off deadline passed', { exact: true })).toBeVisible()
  await expect(page.locator('tr[data-deposit-expired="true"]')).toHaveCount(1)
  await expect(expired.getByRole('cell').first()).toHaveCSS('box-shadow', /inset/)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(expired.locator('.deposit-expired-clock')).toHaveCSS('animation-name', 'none')
  await page.goto(`/admin/orders/${orderId}`)
  const deadlines = page.getByRole('region', { name: 'Order deadlines', exact: true })
  await expect(deadlines.locator('[data-deadline="deposit"]')).toHaveAttribute('data-overdue', 'true')
  await expect(deadlines.locator('[data-deadline="deposit"]')).toContainText('30 minutes overdue')
  await expect(deadlines.locator('[data-deadline="pickup"]')).not.toHaveAttribute('data-overdue')
  await page.setViewportSize({ width: 375, height: 812 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole('button', { name: 'Cancel expired order', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('15,000')
  await expect(dialog).toContainText('35,000')
  await dialog.getByRole('textbox', { name: 'Cancellation reason', exact: true }).fill('Customer did not deposit items')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Cancel expired order', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.writes).toHaveLength(1)
  expect(state.writes[0].body).toMatchObject({ reason: 'Customer did not deposit items', expectedRevision: 1, expectedStatus: 1, expectedFeeAmount: 15000, operationId: expect.any(String) })
  expect(state.orders[0].status).toBe(12)
})

test('Admin filters, summary and paging use server data and preserve URL', async ({ page }) => {
  const state = await setupAdminOrders(page, { merchant: true })
  await page.goto('/admin/orders?page=2')
  await expect(page.getByRole('table')).toContainText('WG-ADMIN-13')
  await page.reload()
  await expect(page.getByRole('table')).toContainText('WG-ADMIN-13')
  await page.getByRole('combobox', { name: 'Merchant', exact: true }).click()
  await page.getByRole('option', { name: 'Test Laundry', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`merchantId=${merchantId}`))
  await expect(page.getByRole('table')).toContainText('WG-ADMIN-01')
  await page.getByRole('combobox', { name: 'Order status', exact: true }).click()
  await page.getByRole('option', { name: 'Washing', exact: true }).click()
  await expect(page.getByText('No matching orders.', { exact: true })).toBeVisible()
  expect(state.calls.filter(call => call.path === '/wash-order/summary').at(-1).body).not.toHaveProperty('status')
  expect(state.calls.filter(call => call.path === '/wash-order/summary').at(-1).body).toMatchObject({ merchantId })
})
test('order detail shows people and history but never locker access secrets or Admin weighing', async ({ page }) => {
  await setupAdminOrders(page, { status: 3, merchant: true })
  await page.goto(`/admin/orders/${orderId}`)
  await expect(page.getByRole('heading', { name: 'WG-ADMIN-01', exact: true })).toBeVisible()
  await expect(page.getByText('Test Customer', { exact: true }).first()).toBeVisible()
  const actor = page.getByText('Test Customer', { exact: true }).last()
  await expect(actor).toHaveCSS('font-weight', '700')
  await expect(actor.locator('svg')).toHaveCount(0)
  await expect(page.getByText('Laundry is in the deposit locker. Review and assign an eligible laundry shop.', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Deposited', { exact: true })).toBeVisible()
  await expect(page.getByText('SECRET_DEPOSIT')).toHaveCount(0)
  await expect(page.getByText('SECRET_PICKUP')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Weigh and confirm price', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Update processing', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Confirm update', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'WG-ADMIN-01', exact: true })).toBeVisible()
})
test('assigning a Merchant requires a chosen candidate and refreshes the waiting list', async ({ page }) => {
  const state = await setupAdminOrders(page)
  await page.goto('/admin/orders?tab=waiting')
  await expect(page.getByRole('table')).toContainText('1 day')
  await page.getByRole('button', { name: 'Actions for WG-ADMIN-01', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Assign merchant', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Confirm assignment', exact: true })).toBeDisabled()
  await dialog.getByRole('radio', { name: 'Test Laundry', exact: true }).check()
  await dialog.getByRole('button', { name: 'Confirm assignment', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('table').getByText('WG-ADMIN-01', { exact: true })).toHaveCount(0)
  expect(state.writes[0].body).toMatchObject({ merchantId })
})
test('batch suggestions need explicit confirmation and omit orders with no candidate', async ({ page }) => {
  const state = await setupAdminOrders(page)
  state.batchMissing = true
  await page.goto('/admin/orders?tab=waiting')
  await page.getByRole('checkbox', { name: 'Select order WG-ADMIN-01', exact: true }).check()
  await page.getByRole('checkbox', { name: 'Select order WG-ADMIN-02', exact: true }).check()
  await page.getByRole('button', { name: 'Suggest merchants', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('No suitable merchant is available.', { exact: true })).toBeVisible()
  expect(state.writes).toHaveLength(0)
  await dialog.getByRole('button', { name: 'Assign 1 orders', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.writes[0].body).toMatchObject({ assignments: [{ orderId, merchantId }] })
  await expect(page.getByRole('button', { name: 'Suggest merchants', exact: true })).toHaveCount(0)
})
test('unknown assignment blocks duplicate writes and stale data never writes', async ({ page }) => {
  const state = await setupAdminOrders(page)
  state.unknown = true
  await page.goto(`/admin/orders/${orderId}`)
  await page.getByRole('button', { name: 'Assign merchant', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'Test Laundry', exact: true }).check()
  await dialog.getByRole('button', { name: 'Confirm assignment', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('outcome is unknown')
  await expect(dialog.getByRole('button', { name: 'Confirm assignment', exact: true })).toBeDisabled()
  expect(state.writes).toHaveLength(1)
  await dialog.getByText('Close', { exact: true }).click()
  state.unknown = false
  await page.getByRole('button', { name: 'Assign merchant', exact: true }).click()
  await page.getByRole('radio', { name: 'Test Laundry', exact: true }).check()
  state.stale = true
  await page.getByRole('button', { name: 'Confirm assignment', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('has changed')
  expect(state.writes).toHaveLength(1)
})
test('Admin assigns a shipper using guarded shared workflow', async ({ page }) => {
  const state = await setupAdminOrders(page, { merchant: true })
  await page.goto(`/admin/orders/${orderId}`)
  await page.getByRole('button', { name: 'Assign collection', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'Test Driver', exact: true }).check()
  await dialog.getByRole('button', { name: 'Confirm update', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.writes[0].body).toMatchObject({ orderId, expectedRevision: 1, expectedStatus: 16 })
  expect(state.orders[0].status).toBe(17)
  expect(state.writes[0].body.operationId).toMatch(/^[\da-f-]{36}$/)
})
test('storage coordination replaces the old one-step transfer action', async ({ page }) => {
  const state = await setupAdminOrders(page, { status: 10, merchant: true })
  await page.goto(`/admin/orders/${orderId}`)
  await expect(page.getByRole('button', { name: 'Record storage transfer', exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Storage and redelivery', exact: true })).toBeVisible()
  expect(state.writes).toHaveLength(0)
})

test('mobile dark layout keeps sticky actions and selection clears on paging', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await setupAdminOrders(page, { dark: true })
  await page.goto('/admin/orders?tab=waiting')
  await page.getByRole('checkbox', { name: 'Select order WG-ADMIN-01', exact: true }).check()
  await page.getByRole('button', { name: 'Page 2', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Suggest merchants', exact: true })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const header = page.locator('thead th').last()
  expect(await header.evaluate(el => getComputedStyle(el).position)).toBe('sticky')
  const colors = await page.locator('thead th').evaluateAll(nodes => nodes.map(el => getComputedStyle(el).backgroundColor))
  expect(new Set(colors).size).toBe(1)
})

test('failed list can retry and a missing Merchant candidate cannot be submitted', async ({ page }) => {
  const state = await setupAdminOrders(page)
  state.listError = true
  await page.goto('/admin/orders')
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  state.listError = false
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(page.getByRole('table')).toContainText('WG-ADMIN-01')
  state.noCandidates = true
  await page.goto(`/admin/orders/${orderId}`)
  await page.getByRole('button', { name: 'Assign merchant', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('No suitable merchant is available.', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Confirm assignment', exact: true })).toBeDisabled()
  expect(state.writes).toHaveLength(0)
})

test('order photos, distinct drop-off and pickup panels, and payment badges use real sources consistently', async ({ page }) => {
  const state = await setupAdminOrders(page, { merchant: true })
  Object.assign(state.orders[0], { customerAvatarUrl: '/mock/customer.png', merchantImageUrls: ['/mock/merchant.png'], merchantPhoneNumber: '02812345678', lockerImageUrls: ['/mock/locker.png'], returnLockerImageUrls: [] })
  state.orders[0].items[0].serviceId = serviceId
  await page.goto('/admin/orders')
  const row = page.getByRole('row').filter({ hasText: 'WG-ADMIN-01' })
  await expect(row.getByRole('img', { name: 'Test Customer', exact: true })).toHaveAttribute('src', /customer.png$/)
  await expect(row.getByRole('img', { name: 'Test Laundry', exact: true })).toHaveAttribute('src', /merchant.png$/)
  await expect(row.getByRole('img', { name: 'Test Locker', exact: true })).toHaveAttribute('src', /locker.png$/)
  await expect(row.getByText('02812345678', { exact: true })).toBeVisible()
  const lockerHeader = page.getByRole('columnheader', { name: 'Locker', exact: true })
  expect((await lockerHeader.boundingBox()).width).toBeGreaterThanOrEqual(340)
  const badge = row.getByText('Unpaid', { exact: true })
  expect(await badge.evaluate(el => getComputedStyle(el).whiteSpace)).toBe('nowrap')
  const badgeColor = await badge.evaluate(el => getComputedStyle(el).backgroundColor)
  await row.getByRole('link', { name: 'WG-ADMIN-01', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'WG-ADMIN-01', exact: true })).toBeVisible()
  await expect(page.getByText('02812345678', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Order actions', exact: true })).toHaveCount(0)
  await expect(page.locator('main header').getByRole('button', { name: 'Assign collection', exact: true })).toBeVisible()
  const people = await page.getByRole('heading', { name: 'Customer & delivery partners', exact: true }).boundingBox()
  const services = await page.getByRole('heading', { name: 'Service information', exact: true }).boundingBox()
  expect(services.x).toBeGreaterThan(people.x)
  expect(await page.getByText('Deposited', { exact: true }).evaluate(el => getComputedStyle(el).fontWeight)).toBe('400')
  await expect(page.getByRole('img', { name: 'Test Customer', exact: true })).toHaveAttribute('src', /customer.png$/)
  await expect(page.getByRole('img', { name: 'Test Laundry', exact: true })).toHaveAttribute('src', /merchant.png$/)
  await expect(page.getByRole('img', { name: 'Wash', exact: true })).toHaveAttribute('src', /service.png$/)
  await expect(page.getByRole('heading', { name: 'Drop-off', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Pickup', exact: true })).toBeVisible()
  expect(await page.getByText('Unpaid', { exact: true }).evaluate(el => getComputedStyle(el).backgroundColor)).toBe(badgeColor)
})


test('Admin order presentation keeps overdue filtering grouped and uses stored commission and shipper contact', async ({ page }) => {
  const state = await setupAdminOrders(page, { merchant: true })
  Object.assign(state.orders[0], { commissionRateApplied: 20, commissionStatus: 'Locked', commissionBaseAmount: 50000, commissionAmount: 10000, merchantNetAmount: 40000, collectedLaundryAmount: 50000, refundedAmount: 0, commissionOnCollected: 10000, merchantPayoutOnCollected: 40000, shipperId: '44444444-4444-4444-8444-444444444444', shipperName: 'Test Driver', shipperAvatarUrl: '/mock/driver.png', shipperPhone: '0908888888' })
  state.overview = paymentOverviewFixture(orderId, { merchantFinance: merchantFinanceFixture({ cashCollected: 50000, netServiceValue: 50000, commission: 10000, payout: 40000, storageShare: null, commissionSnapshot: { status: 'Locked', base: 50000, rate: 20, commission: 10000, afterCommission: 40000, merchantDeduction: 10000, feeCommissionCollected: 0, lockedAt: '2026-11-29T10:00:00Z', version: 1 } }) })
  state.orders[1].commissionRateApplied = 0
  await page.goto('/admin/orders')
  const filters = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Filters', exact: true }) })
  await filters.getByRole('checkbox', { name: 'Deposit overdue', exact: true }).click()
  await expect(filters.getByRole('checkbox', { name: 'Deposit overdue', exact: true })).toBeChecked()
  await expect(page).toHaveURL(/depositExpired=true/)
  await expect.poll(() => state.calls.filter(call => call.path === '/wash-order/filter').at(-1).body.overdueType).toBe('DepositExpired')
  await filters.getByRole('checkbox', { name: 'Deposit overdue', exact: true }).click()
  await expect(filters.getByRole('checkbox', { name: 'Deposit overdue', exact: true })).not.toBeChecked()
  const row = page.getByRole('row').filter({ hasText: 'WG-ADMIN-01' })
  await expect(row).toContainText('20%')
  await expect(page.getByRole('row').filter({ hasText: 'WG-ADMIN-02' })).toContainText('0%')
  for (const name of ['Test Customer', 'Test Laundry', 'Test Locker']) {
    expect(await row.getByText(name, { exact: true }).evaluate(el => getComputedStyle(el).fontSize)).toBe('16px')
  }
  await row.getByRole('link', { name: 'WG-ADMIN-01', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Test Driver', exact: true })).toHaveAttribute('src', /driver.png$/)
  await expect(page.getByText('0908888888', { exact: true })).toBeVisible()
  const delivery = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Delivery information', exact: true }) })
  const address = delivery.getByText('123 Test Street', { exact: true }).first()
  await expect(address).toBeVisible()
  expect(await address.locator('..').getByText('Test Locker', { exact: true }).count()).toBe(1)
  const commission = page.getByRole('heading', { name: 'Order commission', exact: true }).locator('..')
  await expect(commission).toContainText('20%')
  await expect(commission).toContainText('10,000')
  await expect(commission).toContainText('40,000')
  expect(state.writes).toHaveLength(0)
})

test('captured timeline preserves server sequence and displays assignment snapshots', async ({ page }) => {
  const state = await setupAdminOrders(page, { merchant: true })
  state.orders[0].timeline = [
    { id: 'deposit', eventType: 'Deposited', basis: 'Captured', sequence: 1, status: 2, fromStatus: 1, timestamp: 1794009600 },
    { id: 'assign', eventType: 'MerchantAssigned', basis: 'Captured', sequence: 2, status: 2, fromStatus: 2, timestamp: 1793000000, merchantName: 'Historical shop', actorName: 'Admin actor' },
    { id: 'reassign', eventType: 'ShipperReassigned', basis: 'Captured', sequence: 3, status: 2, fromStatus: 2, timestamp: 1793000000, shipperName: 'Snapshot driver', taskType: 1 },
    { id: 'drying', eventType: 'StatusChanged', basis: 'Captured', sequence: 4, status: 5, fromStatus: 4, timestamp: 1794009700 }
  ]
  await page.goto(`/admin/orders/${orderId}`)
  await expect(page.getByText('Historical shop', { exact: true })).toBeVisible()
  const history = page.locator('ol').filter({ has: page.getByText('Historical shop', { exact: true }) })
  await expect(history.locator('li').nth(0)).toContainText('Dropped off')
  await expect(history.locator('li').nth(1)).toContainText('Shop assigned.')
  await expect(history.locator('li').nth(2)).toContainText('Shipper changed.')
  await expect(history.locator('strong')).toHaveCount(0)
  await expect(history.getByText('Snapshot driver', { exact: true })).toBeVisible()
  await expect(history.getByText('Changed from “Washing” to “Drying”.', { exact: true })).toBeVisible()
  for (const name of ['Historical shop', 'Snapshot driver']) {
    const difference = await history.getByText(name, { exact: true }).evaluate(element => {
      return Math.abs(element.getBoundingClientRect().top - element.parentElement.querySelector('dt').getBoundingClientRect().top)
    })
    expect(difference).toBeLessThan(2)
  }
  expect(state.writes).toHaveLength(0)
})

test('modal dismissal does not reload the page or its data', async ({ page }) => {
  const state = await setupAdminOrders(page, { status: 1 }); state.orders[0].isDepositExpired = true
  await page.goto(`/admin/orders/${orderId}`)
  await expectQuietDismissal(page, async () => {
    await page.getByRole('button', { name: 'Cancel expired order', exact: true }).click()
  })
})

test('Admin commission uses the locked net basis even after payment clears the outstanding balance', async ({ page }) => {
  const state = await setupAdminOrders(page, { status: 8, merchant: true })
  const finance = merchantFinanceFixture({ commission: 47840, payout: 191360, commissionSnapshot: { status: 'Locked', base: 239200, rate: 20, commission: 47840, afterCommission: 191360, merchantDeduction: 47840, feeCommissionCollected: 0, lockedAt: '2026-11-29T10:00:00Z', version: 1 }, storageShare: null })
  state.overview = paymentOverviewFixture(orderId, { merchantFinance: finance })
  Object.assign(state.overview.totals, { cashOutstandingAfterPoints: 0, cashPaid: 239200, cashTargetTotal: 239200 })
  await page.goto(`/admin/orders/${orderId}`)
  const ledger = page.getByRole('region', { name: 'Order commission', exact: true })
  await expect(ledger.getByText('Commission basis', { exact: true }).locator('..')).toContainText('239,200')
  await expect(ledger.getByText('Value after commission', { exact: true }).locator('..')).toContainText('191,360')
})
