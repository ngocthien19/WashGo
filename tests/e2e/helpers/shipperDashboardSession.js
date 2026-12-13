import { taskDto, securityRoutes } from './shipperContracts'

import { merchantSession } from './merchantSession'

const photo = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#c7d2fe"/></svg>')}`
export async function setupShipperDashboard(page, options = {}) {
  await merchantSession(page, { role: 'Shipper', dark: options.dark })
  const state = { writes: [], historyFilters: [], failTasks: false, profile: { revision: 'profile-v1', id: 'shipper-test', fullName: 'Alex Driver', email: 'driver@example.test', phone: '0901234567', avatarUrl: null, vehicleType: 1, vehiclePlate: '59-X1 12345', status: 1, isActive: true, totalDeliveries: 24, rating: 4.8, merchantId: 'store-1', merchantName: 'WashGo Test Store' } }
  await page.route('**/api/**', async (route) => {
    if (await securityRoutes(route)) {
      return
    }
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(/^\/api/, '')
    const ok = (data) => route.fulfill({ json: { succeeded: true, data } })
    if (path === '/auth/me') {
      return ok({ id: 'user-test', fullName: 'Alex Driver', email: 'driver@example.test', role: 'Shipper' })
    }
    if (path === '/shipper-profile') {
      if (options.missingProfile) {
        return route.fulfill({ status: 404, json: { succeeded: false, message: 'Không tìm thấy hồ sơ Shipper.' } })
      }
      if (request.method() === 'PUT') {
        const body = request.postDataJSON()
        state.writes.push(body)
        if (options.unknown) {
          return route.fulfill({ status: 503, json: { succeeded: false } })
        }
        state.profile = { ...state.profile, ...body, avatarUrl: body.avatarUrl === null ? state.profile.avatarUrl : body.avatarUrl }
      }
      return ok(state.profile)
    }
    if (path === '/shipper-dashboard') {
      const query = Object.fromEntries(new URL(request.url()).searchParams); state.historyFilters.push(query)
      if (state.failTasks) {
        return route.fulfill({ status: 500, json: { succeeded: false } })
      }
      const performance = { total: 2, onTimeCount: 0, slaSampleCount: 0, onTimeRate: null, durationSampleCount: 0, averageDurationHours: null }
      return ok({ pendingCollectCount: 7, pendingReturnCount: 0, completedCollectCount: 0, completedReturnCount: 2, totalDeliveries: 24, generatedAt: '2026-11-12T01:00:00Z', from: '2026-11-11T17:00:00Z', to: '2026-11-12T01:00:00Z', previousFrom: '2026-11-10T17:00:00Z', previousTo: '2026-11-11T01:00:00Z', chart: [], performance, previousPerformance: performance, pendingCollect: [taskDto({ id: 'order-1', orderCode: 'WG-TEST-1', assignedTaskType: 1, nextAction: 1, status: 2, revision: 1, lockerName: 'Ben Thanh Locker', lockerImageUrls: [photo], lockerAddress: 'Dashboard locker address', boxNumber: '3', shipperAssignedAt: '2026-11-09T01:00:00Z', shipperNote: 'Collect sealed bag' })], pendingReturn: [], recentCompletions: [{ eventId: 'event-1', orderId: 'past-order', orderCode: 'WG-DONE-1', taskType: 2, lockerName: 'Ben Thanh Locker', lockerImageUrls: [photo], lockerAddress: 'Dashboard locker address', completedAt: '2026-11-09T02:00:00Z' }] })
    }
    if (path.startsWith('/shipper-profile/operations/')) {
      return ok(state.profile)
    }
    if (path === '/notification/unread-count') {
      return ok(0)
    }
    if (path.startsWith('/hubs/notifications')) {
      return route.fulfill({ status: 404, json: {} })
    }
    throw new Error(`Unexpected request: ${request.method()} ${path}`)
  })
  return state
}
