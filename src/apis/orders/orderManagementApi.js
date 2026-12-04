import { ORDER_STATUSES } from '~/utils/config/constants'
import authorizedAxios from '~/utils/http/authorizedAxios'
import { orderStatusCounts } from '~/utils/orders/orderGroups'

const invalid = () => new Error('merchant.invalidResponse')
const pendingActuals = new Map()
const actualsFields = value => ({
  actualWeightKg: value.actualWeightKg ?? null,
  items: value.items.map(({ orderItemId, actualQuantity }) => ({ orderItemId, actualQuantity })),
  note: value.note?.trim() || null
})
const detail = (data, id) => {
  if (data?.succeeded !== true || data.data?.id !== id || !data.data.orderCode || !Array.isArray(data.data.items)) {
    throw invalid()
  }
  return data.data
}
const guardFields = ({ expectedRevision, expectedStatus, operationId } = {}) => {
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || !Number.isInteger(expectedStatus) || !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(operationId || '')) {
    throw new Error('merchant.orderSync.missingVersion')
  }
  return { expectedRevision, expectedStatus, operationId }
}
const mutate = async (path, body, id, verify, guard, method = 'put') => {
  const fields = guardFields(guard)
  const { data } = await authorizedAxios[method](path, { ...body, ...fields })
  try {
    const order = detail(data, id)
    const replayed = data.meta?.replayed === true && data.meta?.operationId === fields.operationId
    if (!replayed && !verify(order)) {
      throw invalid()
    }
    return order
  } catch {
    const error = new Error('merchant.orders.uncertain')
    error.uncertain = true
    throw error
  }
}
export const orderManagementApi = {
  pendingActuals: id => pendingActuals.get(id),
  clearActualsSession: () => pendingActuals.clear(),
  previewActuals: async (id, values, signal) => {
    const body = actualsFields(values)
    const { data } = await authorizedAxios.post(`/wash-order/${encodeURIComponent(id)}/actuals/preview`, body, { signal })
    const quote = data?.data
    if (data?.succeeded !== true || !Number.isSafeInteger(quote?.revision) || quote.revision < 0 || !Number.isInteger(quote.status)
      || !['previousFinalAmount', 'totalAmount', 'weightSurchargeAmount', 'discountAmount', 'finalAmount'].every(key => Number.isFinite(quote[key]) && quote[key] >= 0)
      || typeof quote.promotionRemoved !== 'boolean' || !Array.isArray(quote.items) || quote.items.length !== body.items.length
      || new Set(quote.items.map(row => row.orderItemId)).size !== body.items.length
      || quote.items.some(row => !body.items.some(item => item.orderItemId === row.orderItemId && item.actualQuantity === row.actualQuantity)
        || !Number.isInteger(row.quantity) || ![row.unitPrice, row.amount].every(amount => Number.isFinite(amount) && amount >= 0))) {
      throw invalid()
    }
    return quote
  },
  confirmActuals: async (id, values, guard) => {
    const body = { ...actualsFields(values), expectedFinalAmount: values.expectedFinalAmount }
    const fields = guardFields(guard)
    if (pendingActuals.has(id) && JSON.stringify(pendingActuals.get(id)) !== JSON.stringify({ body, guard: fields })) {
      throw new Error('actuals.uncertain')
    }
    pendingActuals.set(id, { body, guard: fields })
    try {
      const order = await mutate(`/wash-order/${encodeURIComponent(id)}/actuals`, body, id, result => !!result.actualsConfirmedAt
        && result.finalAmount === body.expectedFinalAmount
        && body.items.every(line => result.items.some(item => item.id === line.orderItemId && item.actualQuantity === line.actualQuantity)), fields)
      pendingActuals.delete(id)
      return order
    } catch (error) {
      if (!(error.uncertain || !error.response || error.response.status >= 500 || error.response.status === 408)) {
        pendingActuals.delete(id)
      }
      throw error
    }
  },
  resolveActuals: async id => {
    const pending = pendingActuals.get(id)
    if (!pending) {
      return null
    }
    const result = await orderManagementApi.operation(id, pending.guard.operationId, 'ConfirmOrderActuals')
    if (result) {
      pendingActuals.delete(id)
    }
    return result
  },
  detail: (id, signal) => authorizedAxios.get(`/wash-order/${encodeURIComponent(id)}`, { signal }).then(({ data }) => detail(data, id)),
  summary: async ({ keyword, paymentStatus, fromDate, toDate }, signal) => {
    const { data } = await authorizedAxios.post('/wash-order/summary', { keyword, paymentStatus, fromDate, toDate }, { signal })
    if (data?.succeeded !== true || !Number.isInteger(data.data?.total) || data.data.total < 0) {
      throw invalid()
    }
    const counts = orderStatusCounts(data.data.statusCounts)
    if (Object.values(counts).reduce((sum, value) => sum + value, 0) !== data.data.total) {
      throw invalid()
    }
    return { total: data.data.total, counts, generatedAt: data.data.generatedAt }
  },
  operation: async (id, operationId, operation) => {
    try {
      const { data } = await authorizedAxios.get(`/wash-order/${encodeURIComponent(id)}/operations/${encodeURIComponent(operationId)}`)
      if (data?.succeeded !== true || data.data?.orderId !== id || data.data.operationId !== operationId || data.data.operation !== operation || !Number.isSafeInteger(data.data.resultRevision)) {
        throw invalid()
      }
      return data.data
    } catch (error) {
      if (error.response?.status === 404) {
        return null
      }
      throw error
    }
  },
  list: async ({ page, take, keyword, status, paymentStatus, sortBy, fromDate, toDate }, signal) => {
    const { data } = await authorizedAxios.post('/wash-order/filter', { page, take, keyword, status, paymentStatus, sortBy, fromDate, toDate }, { signal })
    if (data?.succeeded !== true || !Array.isArray(data.list) || !Number.isInteger(data.total) || data.total < 0 || data.list.some((order) => !order.id || !order.orderCode || !Number.isInteger(order.status))) {
      throw invalid()
    }
    return { ...data, currentPage: data.currentPage || page, totalPages: Math.ceil(data.total / take) }
  },
  shippers: async (id, signal) => {
    const { data } = await authorizedAxios.get(`/wash-order/${encodeURIComponent(id)}/available-shippers`, { params: { includeUnavailable: true }, signal })
    if (data?.succeeded !== true || !Array.isArray(data.data) || data.data.some((item) => !item.id || !item.fullName)) {
      throw invalid()
    }
    return data.data.map(item => ({ ...item, avatar: item.avatarUrl }))
  },
  weigh: (id, weightKg, guard) => mutate(`/wash-order/${encodeURIComponent(id)}/actual-weight`, { weightKg }, id, (order) => order.actualWeightKg === weightKg, guard),
  status: (id, newStatus, note, guard) => mutate('/wash-order/status', { orderId: id, newStatus, note }, id, (order) => order.status === newStatus, guard),
  assign: (id, shipper, note, guard) => mutate('/wash-order/assign-shipper', { orderId: id, shipperId: shipper.id, shipperName: shipper.fullName, note }, id, (order) => order.shipperId === shipper.id && order.status === ({ [ORDER_STATUSES.MERCHANT_ASSIGNED]: ORDER_STATUSES.COLLECTION_SHIPPER_ASSIGNED, [ORDER_STATUSES.READY_FOR_RETURN_DISPATCH]: ORDER_STATUSES.RETURN_SHIPPER_ASSIGNED }[guard.expectedStatus] ?? guard.expectedStatus), guard),
  returnReady: (id, note, guard) => mutate(`/wash-order/${encodeURIComponent(id)}/confirm-return-ready`, { note }, id, order => order.status === ORDER_STATUSES.READY_FOR_RETURN_DISPATCH, guard, 'post'),
  unassign: (id, reason, guard) => mutate(`/wash-order/${encodeURIComponent(id)}/unassign-shipper`, { reason }, id, order => order.status === ({ [ORDER_STATUSES.COLLECTION_SHIPPER_ASSIGNED]: ORDER_STATUSES.MERCHANT_ASSIGNED, [ORDER_STATUSES.RETURN_SHIPPER_ASSIGNED]: ORDER_STATUSES.READY_FOR_RETURN_DISPATCH }[guard.expectedStatus]) && !order.shipperId, guard, 'post')
}
