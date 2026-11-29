import { beforeEach, expect, it, vi } from 'vitest'
import authorizedAxios from '~/utils/http/authorizedAxios'
import { paymentOverviewFixture } from '~/test/fixtures/paymentOverview'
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
