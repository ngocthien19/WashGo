import { beforeEach, expect, it, vi } from 'vitest'
import authorizedAxios from '~/utils/http/authorizedAxios'
import { paymentOverviewFixture, merchantFinanceFixture } from '~/test/fixtures/paymentOverview'
import { orderPaymentOverviewApi, validPaymentOverview } from './orderPaymentOverviewApi'

vi.mock('~/utils/http/authorizedAxios', () => ({ default: { get: vi.fn() } }))
const id = '10000000-0000-4000-8000-000000000001'
beforeEach(() => vi.clearAllMocks())
it('uses only the role-scoped read-only overview endpoint and forwards cancellation', async () => {
  const value = paymentOverviewFixture(id)
  authorizedAxios.get.mockResolvedValue({ data: { succeeded: true, data: value } })
  const signal = new AbortController().signal
  expect(await orderPaymentOverviewApi.get(id, signal)).toEqual(value)
  expect(authorizedAxios.get).toHaveBeenCalledWith(`/wash-order/${id}/payment-overview`, { signal })
})
it('accepts partial/review projections with null cash and rejects a different order or malformed balance', () => {
  const value = paymentOverviewFixture(id)
  Object.assign(value.totals, { dataStatus: 'RequiresReview', cashOutstandingAfterPoints: null, cashPaid: null, cashTargetTotal: null })
  expect(validPaymentOverview(value, id)).toBe(true)
  expect(validPaymentOverview(value, 'other-order')).toBe(false)
  value.totals.cashPaid = '0'
  expect(validPaymentOverview(value, id)).toBe(false)
})
it('does not fall back to Customer endpoints when staff access is denied', async () => {
  const error = { response: { status: 404 } }
  authorizedAxios.get.mockRejectedValue(error)
  await expect(orderPaymentOverviewApi.get(id)).rejects.toEqual(error)
  expect(authorizedAxios.get).toHaveBeenCalledTimes(1)
})

it('accepts recorded storage and cancellation allocations and rejects malformed snapshots', () => {
  const finance = merchantFinanceFixture({ cancellationShare: { eligibility: 'Eligible', fee: 50000, paid: 50000, outstanding: 0, rate: 20, merchantQuoted: 40000, merchantCollected: 40000, merchantSettled: 0, platformQuoted: 10000, platformCollected: 10000, feeBasis: 240000, lockedAt: '2026-11-29T10:00:00Z', version: 1 } })
  const value = paymentOverviewFixture(id, { merchantFinance: finance })
  expect(validPaymentOverview(value, id)).toBe(true)
  for (const patch of [{ rate: 101 }, { base: '545000' }, { status: 'Unknown' }, { version: 0 }]) {
    expect(validPaymentOverview({ ...value, merchantFinance: { ...finance, commissionSnapshot: { ...finance.commissionSnapshot, ...patch } } }, id)).toBe(false)
  }
  expect(validPaymentOverview({ ...value, merchantFinance: { ...finance, storageShare: { ...finance.storageShare, merchantCollected: '400000' } } }, id)).toBe(false)
})
it('accepts only the restricted shape for MerchantLedgerOnly and preserves null balances', () => {
  const value = paymentOverviewFixture(id, { merchantFinance: merchantFinanceFixture(), servicePricingState: 'Restricted', serviceValueBeforePoints: null, obligations: [], sessions: [], currentSessionId: null, heldPointsApplicable: null })
  Object.assign(value.totals, { dataStatus: 'MerchantLedgerOnly', cashOutstandingAfterPoints: null, cashPaid: null, cashTargetTotal: null })
  expect(validPaymentOverview(value, id)).toBe(true)
  expect(validPaymentOverview({ ...value, merchantFinance: null }, id)).toBe(false)
  expect(validPaymentOverview({ ...value, servicePricingState: 'Confirmed' }, id)).toBe(false)
})
