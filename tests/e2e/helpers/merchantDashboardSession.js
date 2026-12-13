import assert from 'node:assert/strict'
import { merchantSession } from './merchantSession'

import { noPointsOverviewFixture } from '../../../src/test/fixtures/paymentOverview'
import { mockAccountSessions } from './accountSessions'

const orderId = '11111111-1111-4111-8111-111111111111'
const uploadId = '22222222-2222-4222-8222-222222222222'
const licenseDocument = { fileId: orderId, originalFileName: 'license.pdf', contentType: 'application/pdf', size: 100, kind: 1, previewSupported: true, uploadedAt: '2026-11-10T01:00:00Z' }
export async function setupMerchantDashboard(page, options = {}) {
  const state = { ordersError: false, profileError: false, settlementError: false, empty: false, calls: [], submitted: null, updateError: false, updates: 0, documentUploads: 0, documentReads: [], documents: { [orderId]: licenseDocument }, deniedDocument: false, slaQueries: [] }
  if (!options.guest) {
    await merchantSession(page, options)
  }
  const counts = { 2: 3, 4: 2, 5: 1, 8: 5, 10: 2, 12: 10, 13: 1, 99: 4 }
  await page.route('**/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(/^\/api/, '')
    state.calls.push(path)
    const data = (value) => route.fulfill({ json: { succeeded: true, data: value } })
    const list = (items, total = items.length) => route.fulfill({ json: { succeeded: true, list: items, total, currentPage: 1, totalPages: total ? 1 : 0 } })
    const fail = () => route.fulfill({ status: 500, json: { succeeded: false, message: 'merchant.invalidResponse' } })
    if (path === '/auth/me') {
      return data({ id: 'merchant-test', fullName: 'Alex Store Owner', email: 'merchant@example.test', role: options.role || 'Merchant' })
    }
    if (path === '/auth/logout') {
      return data(true)
    }
    if (options.role === 'Customer' && ['/customer/services/filter', '/customer/lockers'].includes(path)) {
      return list([], 0)
    }
    if (path.startsWith('/hubs/notifications')) {
      return route.fulfill({ status: 404, json: { succeeded: false } })
    }
    if (path === '/notification/unread-count') {
      return data(1)
    }
    if (path === '/notification') {
      return list([{ id: 'notice-1', type: 20, title: 'New order assigned', content: 'An order has been assigned to your store.', createdOn: 1794009600, isRead: true, linkType: 'order', linkId: orderId }])
    }
    if (path === '/notification/filter') {
      return data({ items: [{ id: 'notice-1', type: 20, title: 'New order assigned', content: 'An order has been assigned to your store.', createdOn: 1794009600, isRead: true, linkType: 'order', linkId: orderId }], total: 1, page: 1, take: 10, unreadTotal: 0, counts: [{ group: 'order', total: 1, unread: 0 }] })
    }
    if (path === '/rating/partner/filter') {
      return list(options.reviewRows || [], options.reviewRows?.length || 0)
    }
    if (path === '/merchant-profile') {
      return state.profileError ? fail() : data({ version: 'profile-version-1', id: 'merchant-test', businessName: 'WashGo Ben Thanh', address: '123 Test Street', city: 'Ho Chi Minh City', phone: '0901234567', email: 'shop@example.test', openingHours: '08:00–20:00', openingSchedule: { timeZone: 'Asia/Ho_Chi_Minh', alwaysOpen: false, weekly: [{ dayOfWeek: 1, shifts: [{ open: '08:00', close: '20:00' }] }], closedDates: [] }, rating: 4.8, totalOrders: 28, status: 1, contractStartDate: '2023-03-15T00:00:00Z', pendingRequest: state.submitted, ...options.profile })
    }
    if (path === `/merchant-profile-request/${orderId}`) {
      return data(state.submitted)
    }
    if (path === '/merchant-reports/lifetime') {
      return data(options.lifetime || { currency: 'VND', grossLaundryRevenue: 9000000, refunds: 1000000, netRevenue: 8000000, commission: 1600000, merchantPayout: 6400000, feesCollected: 10000, paidOrderCount: 10, commissionComplete: true, ordersWithoutCommissionSnapshot: 0, uncoveredNetAmount: 0, generatedAt: '2026-11-10T01:00:00Z' })
    }
    if (path === '/files/documents' && request.method() === 'POST') {
      state.documentUploads++
      assert.ok(request.postData().includes('BusinessLicense'))
      assert.ok(!request.postData().includes('name="merchantId"'))
      state.documents[uploadId] = { ...licenseDocument, fileId: uploadId, originalFileName: 'new-license.pdf' }
      return data(state.documents[uploadId])
    }
    const privateDocument = path.match(/^\/files\/documents\/([^/]+)(\/download)?$/)
    if (privateDocument) {
      state.documentReads.push(path)
      if (state.deniedDocument) {
        return route.fulfill({ status: 403, json: { succeeded: false, message: 'Document access denied' } })
      }
      const file = state.documents[privateDocument[1]]
      if (privateDocument[2]) {
        return route.fulfill({ contentType: file.contentType, body: Buffer.from('%PDF-1.4 mock document') })
      }
      return data(file)
    }
    if (path === '/files/images') {
      return data({ url: '/uploads/mock/store.png' })
    }
    if (path === '/uploads/mock/store.png' && request.method() === 'GET') {
      return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aCGsAAAAASUVORK5CYII=', 'base64') })
    }
    if (path === '/merchant-profile/update-requests') {
      state.updates++
      const body = request.postDataJSON()
      assert.equal(Object.keys(body).every((key) => ['address', 'businessName', 'city', 'imageUrls', 'openingHours', 'openingSchedule', 'phone', 'latitude', 'longitude', 'taxCode', 'businessLicenseDocumentId', 'removeBusinessLicenseDocument', 'operationId', 'expectedMerchantVersion'].includes(key)), true)
      assert.equal(body.expectedMerchantVersion, 'profile-version-1')
      assert.match(body.operationId, /^[a-f0-9-]{36}$/)
      if (state.updateError) {
        return fail()
      }
      state.submitted = { id: orderId, merchantId: 'merchant-test', merchantName: 'WashGo Ben Thanh', status: 1,
        current: { businessName: 'WashGo Ben Thanh', address: '123 Test Street', city: 'Ho Chi Minh City', phone: '0901234567', openingHours: '08:00–20:00', imageUrls: [] },
        proposed: body, changedFields: ['businessName', 'openingHours', 'imageUrls'] }
      return data(state.submitted)
    }
    if (path === '/merchant/dashboard') {
      state.dashboardQuery = Object.fromEntries(new URL(request.url()).searchParams)
      if (state.ordersError || state.settlementError) {
        return fail()
      }
      const keys = ['pending', 'deposited', 'collected', 'washing', 'drying', 'ironing', 'folding', 'awaitingPayment', 'paid', 'readyToReturn', 'returned', 'completed', 'movedToStorage', 'cancelled']
      const statuses = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 99]
      return data({ totalOrders: state.empty ? 0 : 28, statusCounts: Object.fromEntries(keys.map((key, i) => [key, state.empty ? 0 : counts[statuses[i]] || 0])), latestOrders: state.empty ? [] : [{ id: orderId, orderCode: 'WG-MERCHANT-123', merchantOrderCode: 'BT-001', status: 4, serviceNames: options.serviceNames || ['Everyday wash'], lockerName: 'Ben Thanh Locker', createdOn: 1794009600 }], recentSettlements: state.empty ? [] : [{ id: 'settlement-1', payoutAmount: 400000, status: 2, periodFrom: '2026-10-01T00:00:00Z', periodTo: '2026-10-31T23:59:59Z' }], generatedAt: '2026-11-07T19:00:00' })
    }
    if (path === '/merchant-reports/overview') {
      state.revenueQuery = Object.fromEntries(new URL(request.url()).searchParams)
      if (state.revenueError) {
        return fail()
      }
      const kpi = (current) => ({ current, previous: 0, changePercent: null, isNew: true })
      return data({ currency: 'VND', period: 'month', kpis: { grossLaundryRevenue: kpi(1000000), refunds: kpi(100000), netRevenue: kpi(900000), commission: kpi(180000), merchantPayout: kpi(720000), ordersWithoutCommissionSnapshot: state.missingCommission ? 1 : 0 }, series: [{ index: 0, label: '01/11', netRevenue: 900000, computed: true }, { index: 1, label: '30/11', netRevenue: 0, computed: false }] })
    }
    if (path === '/merchant/sla-alerts') {
      const query = Object.fromEntries(new URL(request.url()).searchParams); state.slaQueries.push(query)
      if (state.alertsError) {
        return fail()
      }
      return data({ page: Number(query.page), take: Number(query.take), priorityTotal: state.empty ? 0 : 1, totalAlerts: state.empty ? 0 : 1, collectionAlertsCount: state.empty ? 0 : 1, processingAlertsCount: 0, returnAlertsCount: 0, serverNow: '2026-11-07T12:00:00Z', priorityOrders: state.empty ? [] : [{ orderId, orderCode: 'WG-MERCHANT-123', status: 2, alertType: 1, actionType: 1, overdueMinutes: 35, deadline: '2026-11-07T11:25:00Z', lockerName: 'Ben Thanh Locker', boxNumber: '3' }] })
    }
    if (path === '/wash-order/filter') {
      const body = request.postDataJSON()
      assert.ok(!Object.hasOwn(body, 'merchantId'))
      assert.ok(!Object.hasOwn(body, 'customerId'))
      if (state.ordersError) {
        return fail()
      }
      if (state.empty) {
        return list([], 0)
      }
      if (body.status) {
        return list([], counts[body.status] || 0)
      }
      return list([{ id: orderId, orderCode: 'WG-MERCHANT-123', merchantOrderCode: 'BT-001', status: 4, serviceNames: ['Everyday wash'], lockerName: 'Ben Thanh Locker', createdOn: 1794009600 }], 28)
    }
    if (path === `/wash-order/${orderId}/payment-overview`) {
      return data(noPointsOverviewFixture({ id: orderId, finalAmount: 85000 }))
    }
    if (path === `/wash-order/${orderId}`) {
      return data({ id: orderId, orderCode: 'WG-MERCHANT-123', status: 4, lockerName: 'Ben Thanh Locker', boxNumber: '3', finalAmount: 85000, createdOn: 1794009600, items: [{ id: 'item-1', serviceName: 'Everyday wash', quantity: 1, subTotal: 85000 }] })
    }
    if (path === '/finance/settlements/filter') {
      assert.deepEqual(request.postDataJSON(), { page: 1, take: 4 })
      return state.settlementError ? fail() : list(state.empty ? [] : [{ id: 'settlement-1', payoutAmount: 400000, status: 2, periodFrom: '2026-10-01T00:00:00Z', periodTo: '2026-10-31T23:59:59Z' }])
    }
    // No Admin revenue API, customer data endpoint or real backend writes are permitted.
    throw new Error(`Unexpected API: ${path}`)
  })
  state.security = await mockAccountSessions(page)
  return state
}
