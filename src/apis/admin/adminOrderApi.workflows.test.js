import { beforeEach, expect, it, vi } from 'vitest'
import { adminOrderApi as api } from './adminOrderApi'
import axios from '~/utils/http/authorizedAxios'
import { orderManagementApi } from '~/apis/orders/orderManagementApi'
import { ORDER_STATUSES } from '~/utils/config/constants'
vi.mock('~/utils/http/authorizedAxios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn()
  }
}))
vi.mock('~/apis/orders/orderManagementApi', () => ({
  orderManagementApi: {
    detail: vi.fn(),
    operation: vi.fn()
  }
}))
const id = '11111111-1111-4111-8111-111111111111',
  merchantId = '22222222-2222-4222-8222-222222222222',
  order = {
    id,
    orderCode: 'WG80',
    waitingMinutes: 30,
    services: []
  },
  merchant = {
    merchantId,
    businessName: 'Test Laundry',
    currentLoad: 1,
    maxCapacity: 5,
    score: 4,
    commissionRate: 20
  }
const response = value => ({
  data: {
    succeeded: true,
    data: value
  }
})
beforeEach(() => vi.resetAllMocks())
it.each(['merchant', 'locker', 'service'])('reads %s media from its scoped resource and returns only permitted contact data', async kind => {
  axios.get.mockResolvedValue(response({
    id,
    imageUrls: ['https://example.test/photo.png'],
    phone: '0901234567'
  }))
  expect(await api.media(kind, id)).toEqual({
    imageUrls: ['https://example.test/photo.png'],
    phone: kind === 'merchant' ? '0901234567' : null
  })
})
it.each([['invalid', id], ['locker', 'not-an-id']])('rejects invalid media scope %s/%s before requesting', async (kind, value) => {
  await expect(api.media(kind, value)).rejects.toThrow()
  expect(axios.get).not.toHaveBeenCalled()
})
it('validates waiting orders and matching candidates without inventing capacities', async () => {
  axios.post.mockResolvedValue({
    data: {
      succeeded: true,
      list: [order],
      total: 1
    }
  })
  expect(await api.waiting({
    take: 12
  })).toMatchObject({
    totalPages: 1,
    list: [order]
  })
  axios.get.mockResolvedValue(response({
    order,
    merchants: [merchant]
  }))
  expect(await api.candidates(id)).toMatchObject({
    order,
    merchants: [merchant]
  })
})
it.each([{
  order: {
    ...order,
    id: merchantId
  },
  merchants: [merchant]
}, {
  order,
  merchants: [{
    ...merchant,
    maxCapacity: 0
  }]
}, {
  order: {
    ...order,
    waitingMinutes: -1
  },
  merchants: []
}])('rejects malformed candidate responses %j', async value => {
  axios.get.mockResolvedValue(response(value))
  await expect(api.candidates(id)).rejects.toThrow()
})
it('recovers uncertain assignments from only the matching assignment operation', async () => {
  axios.post.mockRejectedValue(new Error('offline'))
  axios.get.mockImplementation(async () => response({
    operationId: axios.post.mock.calls[0][1].operationId,
    results: [{
      orderId: id,
      merchantId
    }]
  }))
  expect(await api.assignMerchant(id, merchantId, {
    expectedRevision: 3,
    expectedCommissionRate: 20
  })).toEqual({
    orderId: id,
    merchantId
  })
  expect(axios.post).toHaveBeenCalledOnce()
})
it.each(['missing', 'unrelated', 'failure'])('keeps uncertain assignments locked after %s lookup', async mode => {
  axios.post.mockRejectedValue(new Error('offline'))
  axios.get.mockImplementation(async () => {
    if (mode === 'failure') {
      throw new Error('offline')
    }
    return response({
      operationId: axios.post.mock.calls[0][1].operationId,
      results: mode === 'missing' ? [] : [{
        orderId: merchantId,
        merchantId
      }]
    })
  })
  await expect(api.assignMerchant(id, merchantId, {
    expectedRevision: 3,
    expectedCommissionRate: 20
  })).rejects.toMatchObject({
    uncertain: true
  })
  expect(axios.post).toHaveBeenCalledOnce()
})
it('returns a validated batch suggestion and reconciles the same auto-assignment intent', async () => {
  axios.post.mockResolvedValueOnce(response([{
    orderId: id,
    orderCode: 'WG80',
    suggested: merchant
  }]))
  await expect(api.suggest([id])).resolves.toHaveLength(1)
  axios.post.mockReset().mockRejectedValue(new Error('offline'))
  axios.get.mockImplementation(async () => response({
    operationId: axios.post.mock.calls[0][1].operationId,
    results: [{
      orderId: id,
      merchantId
    }]
  }))
  await expect(api.autoAssign([{
    orderId: id,
    merchantId,
    expectedRevision: 3,
    expectedCommissionRate: 20
  }])).resolves.toEqual([{
    orderId: id,
    merchantId
  }])
})
it('validates cancellation quote then reconciles an expired-deposit cancellation against its original operation', async () => {
  const quote = {
    orderId: id,
    revision: 3,
    status: 1,
    canCancel: true,
    paidAmount: 0,
    feeAmount: 0,
    refundAmount: 0,
    feeOutstanding: 0
  }
  axios.get.mockResolvedValue(response(quote))
  expect(await api.cancellationQuote(id)).toEqual(quote)
  axios.post.mockRejectedValue(new Error('offline'))
  orderManagementApi.operation.mockResolvedValue({})
  orderManagementApi.detail.mockResolvedValue({
    id,
    status: ORDER_STATUSES.COMPLETED
  })
  await expect(api.cancelExpired(quote, 'Expired deposit')).resolves.toMatchObject({
    id,
    status: ORDER_STATUSES.COMPLETED
  })
  expect(orderManagementApi.operation).toHaveBeenCalledWith(id, expect.any(String), 'CancelExpiredDeposit')
})
