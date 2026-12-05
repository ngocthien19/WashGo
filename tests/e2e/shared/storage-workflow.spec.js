import { expect, test } from '@playwright/test'
import { merchantSession } from '../helpers/merchantSession'
import { expectDialogCheckboxLabels } from '../helpers/dialogCheckboxes'

const orderId = '10000000-0000-4000-8000-000000000001', taskId = '20000000-0000-4000-8000-000000000001', lockerId = '30000000-0000-4000-8000-000000000001'
const photo = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="blue"/></svg>')}`
async function setup(page, role, options = {}) {
  await merchantSession(page, { role, dark: options.dark })
  const state = {
    writes: [], queries: [], summaryReads: 0, taskType: 3, unknown: false, recover: false, conflict: false,
    profile: { id: 'shipper-domain', fullName: 'Driver Example', email: 'driver@example.test', vehicleType: 1, status: 1, isActive: true, totalDeliveries: 0, revision: 'profile-v1', canChangeWorkStatus: true, canGoOffline: true },
    cycle: { id: 'cycle-1', orderId, orderCode: 'WG-STORAGE', orderRevision: 7, state: 3, basis: 'Workflow', taskId, shopAddress: 'INTERNAL SHOP ADDRESS', receiptReference: 'INTERNAL RECEIPT', exceptionNote: 'INTERNAL EXCEPTION', feeTotal: 100000, feePaid: 20000, outstanding: 80000, canAssign: role !== 'Customer', canCancelAssignment: false, canRequestReturn: role === 'Customer', canCancelReturn: false },
    order: { id: orderId, revision: 7, storageWorkflowVersion: 1, status: 13, orderCode: 'WG-STORAGE', createdOn: 1794391200, paymentStatus: 2, paymentMethod: 2, finalAmount: 80000, totalAmount: 80000, discountAmount: 0, weightSurchargeAmount: 0, overdueFeeTotal: 100000, storageFeeTotal: 20000, lockerId, returnLockerId: lockerId, lockerName: 'Test locker', items: [], timeline: [] }
  }
  const task = () => ({ taskId, orderId, orderCode: 'WG-STORAGE', orderRevision: state.cycle.orderRevision, status: 1, taskType: state.taskType, orderStatus: state.taskType === 3 ? 14 : 15, assignmentVersion: taskId, canCollect: false, canReturn: false, canStorageDepart: !!state.cycle.canDepart, canStoragePlace: !!state.cycle.canPlace, canStorageCollect: !!state.cycle.canCollect, canStorageHandover: !!state.cycle.canHandover, taskLockerName: 'Test locker', taskLockerAddress: 'Public locker address', storageShopAddress: 'INTERNAL SHOP ADDRESS', order: { shipperId: state.profile.id, items: [] } })
  await page.route('**/api/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace(/^\/api/, '')
    const ok = data => route.fulfill({ json: { succeeded: true, data } })
    const missing = () => route.fulfill({ status: 404, json: { succeeded: false } })
    const paged = list => route.fulfill({ json: { succeeded: true, list, total: list.length, currentPage: 1, totalPages: 1 } })
    if (path === '/auth/me') {
      return ok({ id: 'merchant-test', fullName: 'Example', role, email: 'example@example.test' })
    }
    if (path === '/notification/unread-count') {
      return ok(0)
    }
    if (path.startsWith('/hubs/')) {
      return missing()
    }
    if (path === '/policy/customer') {
      return ok({ terms: { version: 'v1', content: 'Terms' }, rules: {}, accepted: true, requiresAcceptance: false })
    }
    if (path === '/shipper-profile/work-status') {
      const body = request.postDataJSON(); state.writes.push({ path, body }); state.profile = { ...state.profile, status: body.status, revision: 'profile-v2' }; return ok(state.profile)
    }
    if (path === '/shipper-profile') {
      return ok(state.profile)
    }
    if (path === '/storage/summary') {
      state.summaryReads++
      return ok({ MovedToStorage: 1 })
    }
    if (path === '/storage/filter') {
      state.queries.push(request.postDataJSON()); return paged([state.cycle])
    }
    if (path === `/storage/${orderId}/cycles`) {
      return paged([state.cycle])
    }
    if (path === `/storage/${orderId}/shippers`) {
      if (state.capacityFull) {
        return ok([{ id: 'shipper-domain', fullName: 'Driver Example', activeTaskCount: 3, maxActiveTasks: 3, remainingTaskCapacity: 0, canAssign: false, blockedReasonCode: 'ShipperCapacityExceeded' }])
      }
      return ok([{ id: 'shipper-domain', fullName: 'Driver Example', phone: '0901234567', activeTaskCount: 1, maxActiveTasks: 3, remainingTaskCapacity: 2, canAssign: true }])
    }
    if (path === `/storage/${orderId}/quote`) {
      return ok({ orderId, lockerId: url.searchParams.get('lockerId'), feeTotal: 100000, outstanding: Math.max(0, 100000 - state.order.storageFeeTotal), quoteToken: 'server-quote', expiresAt: '2099-01-01T00:00:00Z' })
    }
    if (path.startsWith(`/storage/${orderId}/operations/`)) {
      return state.recover ? ok(state.cycle) : missing()
    }
    if (path.startsWith(`/storage/${orderId}/`) && request.method() === 'POST') {
      const body = request.postDataJSON(); state.writes.push({ path, body })
      if (path.endsWith('/assign') && state.capacityRace) {
        state.capacityFull = true
        return route.fulfill({ status: 409, json: { succeeded: false, meta: { code: 'ShipperCapacityExceeded', activeTaskCount: 3, maxActiveTasks: 3, remainingTaskCapacity: 0 } } })
      }
      if (state.conflict) {
        return route.fulfill({ status: 409, json: { succeeded: false, meta: { code: 'RevisionMismatch' } } })
      }
      if (state.unknown) {
        return route.fulfill({ status: 503, json: { succeeded: false } })
      }
      state.cycle.orderRevision++
      if (path.endsWith('/return-request')) {
        Object.assign(state.cycle, { canCancelReturn: true, returnState: 1, returnLockerId: lockerId })
      }
      if (path.endsWith('/cancel-return')) {
        Object.assign(state.cycle, { canCancelReturn: false, returnState: 5 })
      }
      if (path.endsWith('/collect')) {
        Object.assign(state.cycle, { state: 2, canCollect: false, canHandover: true })
      }
      if (path.endsWith('/depart')) {
        Object.assign(state.cycle, { state: 4, canDepart: false, canPlace: true })
      }
      if (path.endsWith('/place')) {
        Object.assign(state.cycle, { state: 5, canPlace: false })
      }
      if (path.endsWith('/handover')) {
        Object.assign(state.cycle, { state: 3, canHandover: false, receiptReference: body.receiptReference })
      }
      return ok(state.cycle)
    }
    if (path === `/customer/lockers/${lockerId}`) {
      return ok({ id: lockerId, name: 'Return Locker', address: 'Public Paris Street', imageUrls: [photo] })
    }
    if (path === '/customer/lockers') {
      return paged([{ id: lockerId, name: 'Return Locker', address: 'Public Paris Street', imageUrls: [photo] }])
    }
    if (path === `/wash-order/${orderId}`) {
      return ok(state.order)
    }
    if (path === `/payment/orders/${orderId}/summary`) {
      const service = state.order.paymentStatus === 2 ? 0 : state.order.finalAmount
      const storage = Math.max(0, 100000 - state.order.storageFeeTotal)
      return ok({ orderId, orderCode: state.order.orderCode, currency: 'VND', outstanding: service + storage, settled: service + storage === 0, canRequestStorageReturn: service + storage === 0 && state.order.status === 13, returnLockerId: state.order.returnLockerId,
        obligations: [{ purpose: 1, due: state.order.finalAmount, paid: state.order.paymentStatus === 2 ? state.order.finalAmount : 0, outstanding: service }, { purpose: 2, due: 100000, paid: state.order.storageFeeTotal, outstanding: storage }],
        quote: { orderId, purpose: 4, cashAmount: service + storage, pointsToRedeem: 0, maximumPoints: 0, canCreate: service + storage > 0, quoteToken: 'payment-quote', methods: [{ paymentMethod: 2, enabled: true }, { paymentMethod: 3, enabled: true }] } })
    }
    if (path === `/rating/order/${orderId}`) {
      return ok(null)
    }
    if (path === `/shipper-tasks/${taskId}`) {
      return ok(task())
    }
    if (path === `/shipper-tasks/${taskId}/credentials`) {
      return ok({ taskId, assignmentVersion: taskId, orderRevision: state.cycle.orderRevision, pinCode: '123456', qrCode: `WASHGO:StorageTransfer:WG-STORAGE:${taskId}:123456` })
    }
    return missing()
  })
  return state
}

async function storageMenuAction(page, name) {
  await page.getByRole('button', { name: 'Actions for order WG-STORAGE', exact: true }).click()
  await page.getByRole('menuitem', { name, exact: true }).click()
}

for (const role of ['Admin', 'Merchant']) {
  test(`${role} storage table shows fees and opens details without reloading on close`, async ({ page }) => {
    const state = await setup(page, role, { dark: true })
    state.cycle.storageReference = 'ST0617'
    state.cycle.merchantName = 'Test storage shop'
    state.cycle.currentLocation = 'AtShop'
    state.cycle.intakeAt = '2026-11-24T12:44:00Z'
    state.cycle.frozenLockerFee = 0
    state.cycle.frozenWarehouseFee = 0
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`/${role.toLowerCase()}/storage`)
    const table = page.getByRole('table', { name: 'Storage and redelivery' })
    await expect(table).toBeVisible()
    await expect(table.getByRole('columnheader')).toHaveCount(9)
    await expect(table.getByText('ST0617')).toBeVisible()
    await expect(table.getByText('Test storage shop')).toBeVisible()
    const row = table.getByRole('row').nth(1)
    await expect(row.getByRole('cell').nth(5)).toContainText('100')
    await expect(row.getByRole('cell').nth(6)).toContainText('20')
    await expect(row.getByRole('cell').nth(7)).toContainText('80')
    await expect(page.getByText('storage orders found', { exact: false })).toContainText('1')
    expect(state.summaryReads).toBe(0)
    await storageMenuAction(page, 'Details')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('INTERNAL SHOP ADDRESS')
    await expect(dialog).toContainText('INTERNAL RECEIPT')
    await expect(dialog).not.toContainText('Frozen locker fees for this cycle')
    await expect(dialog).not.toContainText('Frozen storage fees for this cycle')
    await expect(dialog).not.toContainText('Fees show the current obligation')
    const footerButtons = await dialog.locator('[data-dialog-footer]').getByRole('button').evaluateAll(buttons => buttons.map(button => ({ text: button.textContent, x: button.getBoundingClientRect().x, right: button.getBoundingClientRect().right, height: button.offsetHeight, width: button.offsetWidth })))
    const closeButton = footerButtons.find(button => button.text === 'Close')
    const reportButton = footerButtons.find(button => button.text === 'Report an exception')
    expect(closeButton.x).toBeLessThan(reportButton.x)
    expect(reportButton.x - closeButton.right).toBeLessThanOrEqual(13)
    expect(reportButton.height).toBeGreaterThanOrEqual(48)
    expect(reportButton.width).toBeGreaterThanOrEqual(160)
    const reads = state.queries.length
    await dialog.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(dialog).not.toBeVisible()
    expect(state.queries).toHaveLength(reads)
    expect(state.writes).toHaveLength(0)
    for (const dark of [false, true]) {
      await page.evaluate(dark => document.documentElement.classList.toggle('dark', dark), dark)
      await page.setViewportSize({ width: 390, height: 844 })
      await expect(table).toBeVisible()
      expect(await table.getByRole('columnheader').evaluateAll(headers => new Set(headers.map(header => getComputedStyle(header).backgroundColor)).size)).toBe(1)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
      const region = page.getByRole('region', { name: 'Storage and redelivery' })
      expect(await region.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true)
    }
  })

  test(`${role} storage search suggests all pages and selects a matching order`, async ({ page }) => {
    const state = await setup(page, role)
    await page.route('**/api/storage/filter', async route => {
      const body = route.request().postDataJSON()
      state.queries.push(body)
      const rows = Array.from({ length: body.page === 2 ? 1 : 6 }, (_, index) => ({ ...state.cycle, id: `cycle-${body.page}-${index}`, orderId: `order-${body.page}-${index}`, orderCode: `WG-${body.page}-${index}` }))
      await route.fulfill({ json: { succeeded: true, list: rows, total: 7, currentPage: body.page, totalPages: 2 } })
    })
    await page.goto(`/${role.toLowerCase()}/storage`)
    const search = page.getByRole('combobox', { name: 'Search by order code', exact: true })
    await expect(search).toBeVisible()
    await search.fill('W')
    await expect(page.getByRole('option')).toHaveCount(7)
    await expect.poll(() => state.queries.some(query => query.keyword === 'w' && query.page === 2)).toBe(true)
    await expect(page.getByRole('option').first().getByText('WG-1-0', { exact: true })).toHaveClass(/font-bold/)
    await expect(page.getByRole('option').first()).not.toContainText('INTERNAL')
    await search.fill('WG')
    await search.press('Backspace')
    await expect(search).toHaveValue('W')
    await page.getByRole('option', { name: /WG-2-0/ }).click()
    await expect(search).toHaveValue('WG-2-0')
    await expect(page.getByRole('option')).toHaveCount(0)
    await expect.poll(() => state.queries.at(-1)?.keyword).toBe('WG-2-0')
  })

  test(`${role} storage filters stay labelled and usable on desktop and mobile`, async ({ page }) => {
    const state = await setup(page, role)
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`/${role.toLowerCase()}/storage`)
    const search = page.getByRole('combobox', { name: 'Search by order code', exact: true })
    const searchForm = page.getByRole('search', { name: 'Search by order code', exact: true })
    const status = page.getByRole('combobox', { name: 'Storage state', exact: true })
    await expect(search).toBeVisible()
    await expect(status).toBeVisible()
    await expect(page.locator('label').filter({ hasText: /^Storage state$/ })).toBeVisible()
    let searchBox = await searchForm.boundingBox(), statusBox = await status.boundingBox()
    expect(statusBox.x).toBeGreaterThan(searchBox.x + searchBox.width)
    expect(Math.abs(statusBox.y - searchBox.y)).toBeLessThan(6)
    await search.fill('WG-STORAGE')
    await search.press('Enter')
    await expect.poll(() => state.queries.at(-1)?.keyword).toBe('WG-STORAGE')
    for (const dark of [false, true]) {
      await page.evaluate(dark => document.documentElement.classList.toggle('dark', dark), dark)
      await page.setViewportSize({ width: 390, height: 844 })
      await expect(search).toBeVisible()
      searchBox = await searchForm.boundingBox(); statusBox = await status.boundingBox()
      expect(statusBox.y).toBeGreaterThan(searchBox.y + searchBox.height)
      expect(statusBox.x + statusBox.width).toBeLessThanOrEqual(390)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    }
    await status.click()
    await expect(page.getByRole('option', { name: 'All', exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
  })

  test(`${role} assigns only listed Shippers with revision and explicit confirmation`, async ({ page }) => {
    const state = await setup(page, role, { dark: true })
    state.cycle.state = 1
    await page.goto(`/${role.toLowerCase()}/storage`)
    await storageMenuAction(page, 'Assign Shipper')
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('radio', { name: 'Driver Example', exact: true }).check()
    await expectDialogCheckboxLabels(dialog)
    if (role === 'Admin') {
      await dialog.getByRole('textbox', { name: 'Reason', exact: true }).fill('Support merchant dispatch')
    }
    await dialog.getByRole('checkbox').check()
    await dialog.getByRole('button', { name: 'Assign Shipper', exact: true }).click()
    await expect(dialog).not.toBeVisible()
    expect(state.writes).toHaveLength(1)
    expect(state.writes[0].body).toMatchObject({ expectedRevision: 7, shipperId: 'shipper-domain', operationId: expect.any(String) })
    expect(state.writes[0].body).not.toHaveProperty('merchantId')
  })
}

test('storage capacity conflict refreshes candidates without replaying assignment', async ({ page }) => {
  const state = await setup(page, 'Merchant'); state.capacityRace = true
  await page.goto('/merchant/storage')
  await storageMenuAction(page, 'Assign Shipper')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'Driver Example', exact: true }).check()
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Assign Shipper', exact: true }).click()
  await expect(dialog).toContainText('task capacity has changed')
  await expect(dialog.getByRole('radio', { name: 'Driver Example', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Replay the same request' })).toHaveCount(0)
  expect(state.writes).toHaveLength(1)
})

test('unknown storage assignment survives closing and only checks the original operation', async ({ page }) => {
  const state = await setup(page, 'Merchant'); state.unknown = true
  await page.goto('/merchant/storage')
  await storageMenuAction(page, 'Assign Shipper')
  let dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'Driver Example', exact: true }).check()
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Assign Shipper', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Replay the same request' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close', exact: true }).last().click()
  await storageMenuAction(page, 'Check result')
  dialog = page.getByRole('dialog'); state.recover = true
  await dialog.getByRole('button', { name: 'Check result', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  expect(state.writes).toHaveLength(1)
})

test('Customer sees unpaid laundry plus storage fees and cannot confirm redelivery before both are paid', async ({ page }) => {
  const state = await setup(page, 'Customer')
  state.order.paymentStatus = 1
  await page.goto(`/orders/${orderId}`)
  const balance = page.getByRole('region', { name: 'Outstanding charges', exact: true })
  await expect(balance.getByText('Total outstanding').locator('..')).toContainText('160,000')
  await expect(page.getByRole('button', { name: 'Confirm redelivery request', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Get quote', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Choose a return locker / Refresh quote', exact: true })).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(state.writes).toHaveLength(0)
})

test('Customer redelivery rechecks payment before submitting even after the confirmation opens', async ({ page }) => {
  const state = await setup(page, 'Customer')
  state.order.storageFeeTotal = 100000
  state.cycle.outstanding = 0
  await page.goto(`/orders/${orderId}`)
  await page.getByRole('button', { name: 'Confirm redelivery request', exact: true }).click()
  state.order.storageFeeTotal = 20000
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Confirm redelivery request', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Pay the service amount and storage fees in full before confirming redelivery.')
  expect(state.writes).toHaveLength(0)
})

test('Customer confirms redelivery to the chosen locker only after payment without seeing internal custody information', async ({ page }) => {
  const state = await setup(page, 'Customer')
  state.order.storageFeeTotal = 100000
  state.cycle.outstanding = 0
  state.cycle.feePaid = 100000
  await page.goto(`/orders/${orderId}`)
  await expect(page.getByText('INTERNAL SHOP ADDRESS')).toHaveCount(0)
  await expect(page.getByText('INTERNAL RECEIPT')).toHaveCount(0)
  await expect(page.getByText('INTERNAL EXCEPTION')).toHaveCount(0)
  await page.getByRole('button', { name: 'Confirm redelivery request', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Confirm redelivery request', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  expect(state.writes[0]).toMatchObject({ path: `/storage/${orderId}/return-request`, body: { quoteToken: 'server-quote', expectedRevision: 7 } })
  expect(Object.keys(state.writes[0].body).sort()).toEqual(['expectedRevision', 'operationId', 'quoteToken'])
  await page.getByRole('button', { name: 'Cancel redelivery request', exact: true }).click()
  await page.getByRole('dialog').getByRole('checkbox').check()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel redelivery request', exact: true }).click()
  await expect.poll(() => state.writes.length).toBe(2)
  expect(state.writes[1].path).toBe(`/storage/${orderId}/cancel-return`)
})

test('Shipper confirms collection and a separate shop handover using task credentials', async ({ page }) => {
  const state = await setup(page, 'Shipper')
  Object.assign(state.cycle, { state: 1, canAssign: false, canCollect: true })
  await page.goto(`/shipper/tasks/${taskId}`)
  await page.getByRole('button', { name: 'Confirm collection from locker', exact: true }).click()
  let dialog = page.getByRole('dialog')
  await dialog.getByLabel('PIN', { exact: true }).fill('123456')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Confirm collection from locker', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  expect(state.writes[0].body).toMatchObject({ taskId, pinCode: '123456', expectedRevision: 7 })
  await page.getByRole('button', { name: 'Confirm shop handover', exact: true }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('PIN', { exact: true }).fill('123456')
  await dialog.getByRole('textbox', { name: 'Handover receipt' }).fill('RECEIPT-01')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Confirm shop handover', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  expect(state.writes[1].body).toMatchObject({ taskId, expectedRevision: 8, receiptReference: 'RECEIPT-01' })
  expect(state.writes.every(write => !write.path.includes('shipper-return') && !write.path.includes('shipper-collect'))).toBe(true)
})

test('Shipper self-status requires confirmation and uses the dedicated guarded endpoint', async ({ page }) => {
  const state = await setup(page, 'Shipper')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/shipper/profile')
  await page.getByRole('button', { name: 'Go offline', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expectDialogCheckboxLabels(dialog)
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Go offline', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  expect(state.writes).toHaveLength(1)
  expect(state.writes[0]).toMatchObject({ path: '/shipper-profile/work-status', body: { status: 3, expectedRevision: 'profile-v1', operationId: expect.any(String) } })
  await expect(page.getByRole('button', { name: 'Go available', exact: true })).toBeVisible()
})

test('storage return keeps custody on a placement conflict and requires fresh confirmation to try again', async ({ page }) => {
  const state = await setup(page, 'Shipper'); state.taskType = 4
  Object.assign(state.cycle, { state: 3, canAssign: false, canDepart: true })
  await page.goto(`/shipper/tasks/${taskId}`)
  await page.getByRole('button', { name: 'Confirm dispatch for redelivery', exact: true }).click()
  let dialog = page.getByRole('dialog')
  await dialog.getByLabel('PIN', { exact: true }).fill('123456')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Confirm dispatch for redelivery', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  state.conflict = true
  await page.getByRole('button', { name: 'Confirm placement in locker', exact: true }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('PIN', { exact: true }).fill('123456')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Confirm placement in locker', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Confirm placement in locker', exact: true })).toBeDisabled()
  expect(state.cycle.state).toBe(4)
  expect(state.writes).toHaveLength(2)
  await dialog.getByRole('button', { name: 'Close and reload', exact: true }).click()
  state.conflict = false
  await page.getByRole('button', { name: 'Confirm placement in locker', exact: true }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('PIN', { exact: true }).fill('123456')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Confirm placement in locker', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  expect(state.cycle.state).toBe(5)
  expect(state.writes[2].body.operationId).not.toBe(state.writes[1].body.operationId)
})

test('Shipper cannot go offline when an active task blocks it', async ({ page }) => {
  const state = await setup(page, 'Shipper')
  state.profile.canGoOffline = false
  state.profile.goOfflineBlockedReason = 'ActiveDelivery'
  await page.goto('/shipper/profile')
  await expect(page.getByRole('button', { name: 'Go offline', exact: true })).toBeDisabled()
  expect(state.writes).toHaveLength(0)
})

test('Admin legacy adoption requires proof and reason without a fabricated Shipper handover', async ({ page }) => {
  const state = await setup(page, 'Admin')
  state.order.storageWorkflowVersion = 0
  state.cycle.canAssign = false
  await page.goto(`/admin/orders/${orderId}`)
  await page.getByRole('button', { name: 'Verify older stored order', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Reason', exact: true }).fill('Verified custody with the registered shop')
  await dialog.getByRole('textbox', { name: 'Verification reference', exact: true }).fill('VERIFICATION-01')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Verify older stored order', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  expect(state.writes[0]).toMatchObject({ path: `/storage/${orderId}/verify-legacy`, body: { expectedRevision: 7, reason: 'Verified custody with the registered shop', confirmedAtCurrentShop: true, verificationReference: 'VERIFICATION-01' } })
  expect(state.writes[0].body).not.toHaveProperty('taskId')
  expect(state.writes[0].body).not.toHaveProperty('intakeAt')
})

for (const role of ['Admin', 'Merchant']) {
  test(`${role} order storage section shows custody and fee cards with available actions`, async ({ page }) => {
    const state = await setup(page, role, { dark: role === 'Merchant' })
    if (role === 'Merchant') {
      await page.setViewportSize({ width: 390, height: 844 })
    }
    Object.assign(state.cycle, { currentLocation: 'AtShop', merchantName: 'Storage shop example', storageReference: 'ST8785', intakeAt: '2026-12-05T08:24:00Z', referenceIssuedAt: '2026-12-05T08:24:00Z', canAssign: false })
    await page.goto(`/${role.toLowerCase()}/orders/${orderId}`)
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Storage and redelivery', exact: true }) })
    await expect(section.getByText('Storage shop example', { exact: true })).toBeVisible()
    await expect(section.getByText('ST8785', { exact: true })).toBeVisible()
    await expect(section.getByText('INTERNAL SHOP ADDRESS', { exact: true })).toBeVisible()
    for (const label of ['Total storage fees', 'Storage fees paid', 'Outstanding storage fees', 'Storage intake']) {
      await expect(section.getByText(label, { exact: true })).toHaveCount(1)
    }
    await expect(section.getByRole('button', { name: 'Report an exception', exact: true })).toBeVisible()
    await expect(section.getByRole('button', { name: 'Verify older stored order', exact: true })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    expect(state.writes).toHaveLength(0)
  })
}

test('Merchant reports an in-transit exception without changing custody or cancelling the task', async ({ page }) => {
  const state = await setup(page, 'Merchant')
  Object.assign(state.cycle, { state: 2, canAssign: false, canCancelAssignment: false })
  await page.goto('/merchant/storage')
  await page.getByRole('button', { name: 'Actions for order WG-STORAGE', exact: true }).click()
  await expect(page.getByRole('menuitem', { name: 'Assign Shipper', exact: true })).toHaveCount(0)
  await expect(page.getByRole('menuitem', { name: 'Cancel assignment', exact: true })).toHaveCount(0)
  await page.getByRole('menuitem', { name: 'Report an exception', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('[data-dialog-header]')).toHaveAttribute('data-tone', 'danger')
  await expect(dialog.getByRole('heading', { name: 'Report an exception', exact: true }).locator('svg')).toBeVisible()
  for (const name of ['Close', 'Report an exception']) {
    expect(await dialog.getByRole('button', { name, exact: true }).evaluate(button => getComputedStyle(button).fontSize)).toBe('16px')
  }
  await dialog.getByRole('textbox', { name: 'Reason', exact: true }).fill('Unable to complete handover; requesting coordination')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Report an exception', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  expect(state.writes[0].path).toBe(`/storage/${orderId}/exception`)
  expect(state.cycle.state).toBe(2)
  expect(state.cycle.taskId).toBe(taskId)
})

test('Customer hides storage history outside stored order status', async ({ page }) => {
  const state = await setup(page, 'Customer')
  state.order.status = 10
  Object.assign(state.cycle, { state: 5, canRequestReturn: false, canCancelReturn: false, returnState: 4, frozenLockerFee: 20000, frozenWarehouseFee: 80000 })
  await page.goto(`/orders/${orderId}`)
  await expect(page.getByRole('button', { name: 'Storage and redelivery history', exact: true })).toHaveCount(0)
  await expect(page.getByText('Frozen storage fees for this cycle', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Confirm redelivery request', exact: true })).toHaveCount(0)
  await expect(page.getByText('INTERNAL SHOP ADDRESS')).toHaveCount(0)
  expect(state.writes).toHaveLength(0)
})

test('Shipper can hand over without entering a storage reference or physical receipt', async ({ page }) => {
  const state = await setup(page, 'Shipper')
  Object.assign(state.cycle, { state: 2, canAssign: false, canHandover: true })
  await page.goto(`/shipper/tasks/${taskId}`)
  await page.getByRole('button', { name: 'Confirm shop handover', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('textbox', { name: 'Handover receipt (optional)' })).toBeVisible()
  await dialog.getByLabel('PIN', { exact: true }).fill('123456')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Confirm shop handover', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  expect(state.writes).toHaveLength(1)
  expect(state.writes[0].body).not.toHaveProperty('storageReference')
  expect(state.writes[0].body).not.toHaveProperty('receiptReference')
})
