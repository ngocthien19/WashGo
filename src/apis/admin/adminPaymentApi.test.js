import { beforeEach, expect, it, vi } from 'vitest'
import authorizedAxios from '~/utils/http/authorizedAxios'
import { adminPaymentApi } from './adminPaymentApi'
vi.mock('~/utils/http/authorizedAxios', () => ({ default: { get: vi.fn() } }))
beforeEach(() => vi.clearAllMocks())
it('reads pending reconciliation with server pagination and explicit resolved filter', async () => {
  const row = { id: 'review-1', orderId: 'order-1', transactionReference: 'REF-1', amount: 80000, status: 5, sessionState: 3, purpose: 1 }
  const response = { succeeded: true, list: [row], total: 13, currentPage: 2 }
  authorizedAxios.get.mockResolvedValue({ data: response })
  expect(await adminPaymentApi.reconciliations(2, true)).toMatchObject({ list: [row], totalPages: 2 })
  expect(authorizedAxios.get).toHaveBeenCalledExactlyOnceWith('/payment/reconciliations', { params: { page: 2, take: 12, includeResolved: true }, signal: undefined })
  for (const patch of [{ amount: -1 }, { status: 99 }, { sessionState: 99 }, { purpose: 99 }]) {
    authorizedAxios.get.mockResolvedValue({ data: { ...response, list: [{ ...row, ...patch }] } })
    await expect(adminPaymentApi.reconciliations(2, true)).rejects.toThrow('admin.invalidResponse')
  }
})

it('accepts BE combined-payment reconciliation while keeping invalid state codes blocked', async () => {
  const row = { id: 'combined-review', orderId: 'order-1', transactionReference: 'COMBINED-1', amount: 80000, status: 5, sessionState: 3, purpose: 4 }
  authorizedAxios.get.mockResolvedValue({ data: { succeeded: true, list: [row], total: 1, currentPage: 1 } })
  expect(await adminPaymentApi.reconciliations(1, false)).toMatchObject({ list: [row] })
  authorizedAxios.get.mockResolvedValue({ data: { succeeded: true, list: [{ ...row, purpose: 5 }], total: 1, currentPage: 1 } })
  await expect(adminPaymentApi.reconciliations(1, false)).rejects.toThrow('admin.invalidResponse')
})
