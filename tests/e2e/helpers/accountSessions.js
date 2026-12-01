import { expect } from '@playwright/test'

export async function mockAccountSessions(page) {
  const session = (id, isCurrent, userAgent) => ({
    id, isCurrent, userAgent, startedAt: '2026-11-28T01:00:00Z',
    lastActiveAt: '2026-11-29T02:00:00Z', expiresAt: '2027-01-01T00:00:00Z'
  })
  const state = {
    sessions: [session('11111111-1111-4111-8111-111111111111', true, 'Current browser'), session('22222222-2222-4222-8222-222222222222', false, 'Other device 1'), session('33333333-3333-4333-8333-333333333333', false, 'Other device 2')],
    reads: [], writes: [], passwords: [], logouts: [], failReads: false
  }
  await page.route('**/api/auth/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace(/^\/api/, '')
    const ok = data => route.fulfill({ json: { succeeded: true, data } })
    if (path === '/auth/logout') {
      state.logouts.push(request.postDataJSON())
      return ok(true)
    }
    if (path === '/auth/change-password') {
      const body = request.postDataJSON()
      state.passwords.push(body)
      if (body.revokeOtherSessions) {
        state.sessions = state.sessions.filter(row => row.isCurrent)
      }
      return ok(true)
    }
    if (path === '/auth/security' || path === '/auth/sessions') {
      state.reads.push({ path, query: Object.fromEntries(url.searchParams) })
      if (state.failReads) {
        return route.fulfill({ status: 503, json: { succeeded: false, message: 'Session service unavailable' } })
      }
      if (path === '/auth/security') {
        return ok({ hasPassword: true, passwordChangedAt: '2026-11-20T00:00:00Z', googleLinked: false, twoFactorSupported: false, twoFactorEnabled: false, activeSessions: state.sessions.length })
      }
      const pageNumber = Number(url.searchParams.get('page')), take = Number(url.searchParams.get('take'))
      return ok({ total: state.sessions.length, page: pageNumber, take, hasMore: pageNumber * take < state.sessions.length, current: state.sessions.find(row => row.isCurrent) || null, items: state.sessions.slice((pageNumber - 1) * take, pageNumber * take) })
    }
    if (path === '/auth/sessions/revoke-others' || path.startsWith('/auth/sessions/') && request.method() === 'DELETE') {
      state.writes.push({ path, method: request.method(), authorization: request.headers().authorization })
      const before = state.sessions.length
      state.sessions = state.sessions.filter(row => path.endsWith('/revoke-others') ? row.isCurrent : row.id !== path.split('/').at(-1))
      return ok({ revoked: before - state.sessions.length, stale: before === state.sessions.length })
    }
    return route.fallback()
  })
  return state
}

export async function checkSessionControls(page, state) {
  const section = page.getByRole('heading', { name: 'Signed-in sessions', exact: true }).locator('..')
  await expect(section.getByText('Current browser', { exact: true })).toHaveCount(1)
  await expect(section.getByText('Current session', { exact: true })).toBeVisible()
  await expect(section.getByText('3 active sessions', { exact: true })).toBeVisible()
  const current = section.getByRole('listitem').filter({ hasText: 'Current browser' })
  await expect(current.getByRole('button', { name: 'Sign out', exact: true })).toHaveCount(0)
  const other = section.getByRole('listitem').filter({ hasText: 'Other device 1' })
  for (const label of ['Signed in', 'Active', 'Expires']) {
    await expect(other.getByText(label, { exact: true })).toBeVisible()
  }
  await other.getByRole('button', { name: 'Sign out', exact: true }).click()
  await page.getByRole('dialog').locator('[data-dialog-footer]').getByRole('button', { name: 'Close', exact: true }).click()
  expect(state.writes).toHaveLength(0)
  await other.getByRole('button', { name: 'Sign out', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(section.getByText('Other device 1', { exact: true })).toHaveCount(0)
  await expect(section.getByText('2 active sessions', { exact: true })).toBeVisible()
  expect(state.writes[0].method).toBe('DELETE')
  await section.getByRole('button', { name: 'Sign out other sessions', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(section.getByText('1 active sessions', { exact: true })).toBeVisible()
  await expect(section.getByText('Current browser', { exact: true })).toBeVisible()
  await expect(section.getByRole('button', { name: 'Sign out other sessions', exact: true })).toBeDisabled()
  expect(state.writes[1]).toMatchObject({ path: '/auth/sessions/revoke-others', method: 'POST' })
  expect(state.writes.every(row => row.authorization?.startsWith('Bearer '))).toBe(true)
}
