import { adminUpgradeMocks } from './adminUpgradeMocks'

import { merchantSession } from './merchantSession'

const merchantId = 'a0000000-0000-4000-8000-000000000001', settlementId = 'b0000000-0000-4000-8000-000000000001', orderId = 'c0000000-0000-4000-8000-000000000001', refundId = 'd0000000-0000-4000-8000-000000000001', customerId = 'e0000000-0000-4000-8000-000000000001', serviceId = 'f0000000-0000-4000-8000-000000000001'

export async function setupAdminFinance(page, options = {}) {
  await merchantSession(page, { role: 'Admin', ...options })
  const commission = { merchantId, merchantName: 'Central Laundry', paidOrderCount: 2, grossRevenue: 100000, refundedAmount: 10000, netRevenue: 90000, commissionRate: 20, commissionAmount: 18000, payoutAmount: 72000 }
  const settlement = { ...commission, id: settlementId, orderCount: 2, status: 1, periodFrom: '2026-10-01T00:00:00Z', periodTo: '2026-10-31T00:00:00Z', paymentReference: null, paidAt: null, createdOn: 1793500000 }
  const refund = { id: refundId, orderId, orderCode: 'WG26110801', customerId, customerName: 'Alex Customer', amount: 30000, reason: 'Cancelled order', status: 1, reviewNote: null, reviewedAt: null, refundReference: null, refundedAt: null, createdOn: 1794099600 }
  const state = { commission, settlement, refund, queries: [], writes: [], reads: 0, stale: false, unknown: false, changedPreview: false, commissionReads: 0, settlementTotal: options.settlementTotal || 1 }
  await page.route('**/api/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname.replace(/^\/api/, ''), body = /application\/json/.test(req.headers()['content-type'] || '') ? req.postDataJSON() : undefined
    const ok = data => route.fulfill({ json: { succeeded: true, data } })
    if (await adminUpgradeMocks(route, state, [{ id: merchantId, name: 'Central Laundry', status: 1, imageUrls: state.lookupImages || [] }])) {
      return
    }
    if (path === '/auth/me') {
      return ok({ id: 'admin-test', fullName: 'Test Admin', email: 'admin@example.test', role: 'Admin' })
    }
    if (path === '/notification/unread-count') {
      return ok(0)
    }
    if (path.startsWith('/hubs/notifications')) {
      return route.fulfill({ status: 404, json: {} })
    }
    if (path === '/merchant/filter') {
      return route.fulfill({ json: { succeeded: true, list: [{ id: merchantId, businessName: 'Central Laundry', status: 1, imageUrls: [] }], total: 1 } })
    }
    if (path === '/finance/revenue-report') {
      state.queries.push({ path, body })
      return ok({ fromDate: new Date(body.fromDate * 1000).toISOString(), toDate: new Date(body.toDate * 1000).toISOString(), totalRevenue: 110000, laundryRevenue: 100000, storageFeeRevenue: 15000, cancellationFeeRevenue: 5000, refundedAmount: 10000, paidOrderCount: 2, daily: [{ date: '2026-11-08', revenue: 110000 }], byMerchant: [{ merchantId, merchantName: 'Central Laundry', imageUrls: state.merchantImages, revenue: 110000, paidOrderCount: 2 }], byService: [{ serviceId, serviceName: 'Everyday wash', imageUrls: state.serviceImages || [], amount: 120000, quantity: 2 }] })
    }
    if (path === '/finance/revenue-report/export') {
      return route.fulfill({ contentType: 'text/csv', body: '\uFEFFMuc,Gia tri\nTong doanh thu,110000\n' })
    }
    if (path === '/finance/commissions') {
      state.commissionReads++; state.queries.push({ path, body })
      return ok([{ ...commission, ...(state.changedPreview && state.commissionReads > 1 ? { payoutAmount: 70000 } : {}) }])
    }
    if (path === '/finance/settlements/filter') {
      state.reads++; state.queries.push({ path, body })
      if (state.stale && body.take === 100 && state.reads > 2) {
        settlement.status = 2
      }
      const rows = body.status == null || body.status === settlement.status ? [settlement] : []
      return route.fulfill({ json: { succeeded: true, list: rows, total: rows.length ? state.settlementTotal : 0 } })
    }
    if (path === '/payment/refund-requests' && req.method() === 'GET') {
      state.queries.push({ path, status: url.searchParams.get('status') }); return ok(!url.searchParams.get('status') || Number(url.searchParams.get('status')) === refund.status ? [refund] : [])
    }
    if (path === `/payment/refund-requests/${refundId}` && req.method() === 'GET') {
      return ok(refund)
    }
    if (req.method() === 'POST') {
      state.writes.push({ path, body })
      if (state.unknown) {
        return route.fulfill({ status: 500, json: { succeeded: false } })
      }
      if (path === '/finance/settlements') {
        Object.assign(settlement, { periodFrom: new Date(body.fromDate * 1000).toISOString(), periodTo: new Date(body.toDate * 1000).toISOString() }); return ok(settlement)
      }
      if (path === `/finance/settlements/${settlementId}/confirm-paid`) {
        Object.assign(settlement, { status: 2, paymentReference: body.reference, paidAt: '2026-11-08T00:00:00Z' }); return ok(settlement)
      }
      if (path.endsWith('/review')) {
        Object.assign(refund, { status: body.approve ? 2 : 3, reviewNote: body.reviewNote }); return ok(refund)
      }
      if (path.endsWith('/confirm-refunded')) {
        Object.assign(refund, { status: 4, refundReference: body.refundReference, refundedAt: '2026-11-08T00:00:00Z' }); return ok(refund)
      }
    }
    throw new Error(`Unexpected finance API ${req.method()} ${path}`)
  })
  return state
}
