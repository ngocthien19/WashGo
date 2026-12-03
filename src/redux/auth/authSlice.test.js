import { describe, expect, it } from 'vitest'
import reducer, { setSession, setUser, clearSession, updateCustomerIdentity, dismissCustomerProfileReminder, completeFirstPasswordChange } from './authSlice'

describe('customer identity synchronization', () => {
  const session = reducer(undefined, setSession({
    user: { id: 'customer-1', role: 'Customer', email: 'alex@example.test', fullName: 'Alex', avatar: null },
    accessToken: 'access', refreshToken: 'refresh'
  }))

  it('updates the header identity while preserving authorization and tokens', () => {
    const result = reducer(session, updateCustomerIdentity({
      id: 'customer-1', fullName: 'Alex Nguyen', phone: '0901234567', avatarUrl: '/uploads/avatar.png', role: 'Admin'
    }))
    expect(result.user).toEqual({
      ...session.user, fullName: 'Alex Nguyen', phone: '0901234567', avatar: '/uploads/avatar.png'
    })
    expect(result.accessToken).toBe('access')
    expect(result.refreshToken).toBe('refresh')
  })

  it('ignores responses for an account that is no longer signed in', () => {
    expect(reducer(session, updateCustomerIdentity({ id: 'other-account', fullName: 'Other' }))).toEqual(session)
    expect(reducer(undefined, updateCustomerIdentity({ id: 'customer-1' })).user).toBeNull()
    expect(reducer(undefined, updateCustomerIdentity({})).user).toBeNull()
  })
  it('clears identity and tokens while retaining only a safe sign-in notice', () => {
    const cleared = reducer(session, clearSession({ notice: 'locked' }))
    expect(cleared).toEqual({ user: null, accessToken: null, refreshToken: null, expiresAt: null, notice: 'locked' })
    expect(reducer(cleared, setSession(session))).toEqual(session)
    expect(reducer(session, clearSession({ signedOut: true }))).toMatchObject({ signedOut: true, accessToken: null })
  })
})

it.each(['Merchant', 'Shipper'])('keeps %s initial-password requirements through verification, refresh, logout and another account', role => {
  const user = { id: role, role, firstLogin: true }
  const first = reducer(undefined, setSession({ user, accessToken: 'access' }))
  const verified = reducer(first, setUser({ ...user, firstLogin: false }))
  const refreshed = reducer(verified, setSession({ user: { ...user, firstLogin: false }, accessToken: 'new' }))
  expect(refreshed.passwordChangePendingIds).toEqual([role])
  const signedOut = reducer(refreshed, clearSession({ signedOut: true }))
  expect(signedOut).toMatchObject({ user: null, accessToken: null, passwordChangePendingIds: [role] })
  const other = reducer(signedOut, setSession({ user: { id: 'other', role: 'Customer' }, accessToken: 'other' }))
  expect(reducer(other, completeFirstPasswordChange({ id: role })).passwordChangePendingIds).toEqual([role])
  const returning = reducer(other, setSession({ user: { ...user, firstLogin: false }, accessToken: 'return' }))
  expect(returning.passwordChangePendingIds).toEqual([role])
  expect(reducer(returning, completeFirstPasswordChange({ id: role }))).not.toHaveProperty('passwordChangePendingIds')
})

it.each(['Customer', 'Admin'])('does not require %s to change an initial password', role => {
  expect(reducer(undefined, setSession({ user: { id: role, role, firstLogin: true } }))).not.toHaveProperty('passwordChangePendingIds')
})

it('uses the persistent BE flag even for returning accounts and clears stale local requirements when BE confirms false', () => {
  const user = { id: 'merchant', role: 'Merchant', firstLogin: false, requiresPasswordChange: true }
  const required = reducer(undefined, setSession({ user, accessToken: 'access' }))
  expect(required.passwordChangePendingIds).toEqual(['merchant'])
  const confirmed = reducer(required, setUser({ ...user, requiresPasswordChange: false }))
  expect(confirmed).not.toHaveProperty('passwordChangePendingIds')
  const refreshed = reducer(required, setSession({ user: { ...user, requiresPasswordChange: false }, accessToken: 'new' }))
  expect(refreshed).not.toHaveProperty('passwordChangePendingIds')
  expect(reducer(required, completeFirstPasswordChange({ id: 'merchant' })).user.requiresPasswordChange).toBe(false)
})

it('preserves Google reminder state through refresh and clears it on logout or account change', () => {
  const google = reducer(undefined, setSession({ user: { id: 'customer-1', role: 'Customer' }, accessToken: 'access', customerProfileReminder: true }))
  const dismissed = reducer(google, dismissCustomerProfileReminder())
  const refreshed = reducer(dismissed, setSession({ user: google.user, accessToken: 'refreshed' }))
  expect(refreshed).toMatchObject({ customerProfileReminder: true, customerProfileReminderDismissed: true, accessToken: 'refreshed' })
  expect(reducer(refreshed, clearSession())).not.toHaveProperty('customerProfileReminder')
  expect(reducer(refreshed, setSession({ user: { id: 'other', role: 'Customer' }, accessToken: 'new' }))).not.toHaveProperty('customerProfileReminder')
})
