import { adminUpgradeMocks } from './adminUpgradeMocks'

import { merchantSession } from './merchantSession'
import { systemSettingsFixture } from '../../../src/test/fixtures/systemSettings'


export async function setupAdminSettings(page, options = {}) {
  await merchantSession(page, { role: 'Admin', ...options })
  const state = { value: systemSettingsFixture(), reads: 0, writes: [], fail: false, unknown: false, stale: false }
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace(/^\/api/, '')
    const ok = data => route.fulfill({ json: { succeeded: true, data } })
    if (await adminUpgradeMocks(route, state, [])) {
      return
    }
    if (path === '/auth/me') {
      return ok({ id: 'admin-test', fullName: 'Test Admin', role: 'Admin' })
    }
    if (path === '/notification/unread-count') {
      return ok(0)
    }
    if (path.startsWith('/hubs/notifications')) {
      return route.fulfill({ status: 404, json: {} })
    }
    if (path === '/system-setting' && request.method() === 'GET') {
      state.reads++
      if (state.fail) {
        return route.fulfill({ status: 500, json: { succeeded: false } })
      }
      if (state.stale && state.reads > 1) {
        state.value.depositWindowMinutes = 45
      }
      return ok(state.value)
    }
    if (path.startsWith('/system-setting/') && request.method() === 'PUT') {
      const body = request.postDataJSON()
      state.writes.push({ path, body })
      if (state.unknown) {
        return route.fulfill({ status: 500, json: { succeeded: false } })
      }
      Object.assign(state.value, body, { updatedAt: '2026-11-08T08:00:00Z' }); return ok(state.value)
    }
    throw new Error(`Unexpected setting API ${request.method()} ${path}`)
  })
  return state
}
