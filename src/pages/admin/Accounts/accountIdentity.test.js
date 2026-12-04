import { describe, expect, it } from 'vitest'
import { accountDisplayName } from './accountIdentity'

describe('account display identity', () => {
  const merchant = { id: 'merchant-account', role: 'Merchant', fullName: 'Old account name' }

  it('uses the approved business name without changing the account name used in writes', () => {
    const account = { ...merchant, partner: { businessName: 'Approved Laundry' }, proposedBusinessName: 'Pending Laundry' }
    expect(accountDisplayName(account)).toBe('Approved Laundry')
    expect(account.fullName).toBe('Old account name')
    expect(accountDisplayName({ ...merchant, proposedBusinessName: 'Pending Laundry' })).toBe('Old account name')
  })

  it('keeps other roles and missing partner information readable', () => {
    for (const role of ['Customer', 'Shipper', 'Admin']) {
      expect(accountDisplayName({ ...merchant, role, partner: { businessName: 'Partner Laundry' } })).toBe('Old account name')
    }
    expect(accountDisplayName({ ...merchant, partner: { businessName: '  ' } })).toBe('Old account name')
    expect(accountDisplayName(null)).toBe('')
  })

  it('recovers a bulk preview name only from the matching selected Merchant', () => {
    const current = { ...merchant, partner: { businessName: 'Approved Laundry' } }
    expect(accountDisplayName(merchant, current)).toBe('Approved Laundry')
    expect(accountDisplayName(merchant, { ...current, id: 'other-account' })).toBe('Old account name')
    expect(accountDisplayName(merchant, { ...current, role: 'Shipper' })).toBe('Old account name')
    expect(accountDisplayName({ ...merchant, partner: { businessName: 'Newer Laundry' } }, current)).toBe('Newer Laundry')
  })
})
