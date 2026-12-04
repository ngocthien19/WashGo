import { DELIVERY_TASK_TYPES } from '~/utils/config/constants'
import authorizedAxios from '~/utils/http/authorizedAxios'

const pick = value => Object.fromEntries(['fromDate', 'toDate', 'taskType', 'keyword', 'lockerId', 'cancelledReturn', 'eventStatus', 'sortBy', 'page', 'take'].filter(key => value[key] !== undefined).map(key => [key, value[key]]))
const unwrap = ({ data }) => {
  if (data?.succeeded !== true || data.data == null) {
    throw new Error('shipper.invalidResponse')
  } return data.data
}
export const shipperDeliveryApi = {
  summary: (query, signal) => authorizedAxios.post('/shipper-delivery/summary', pick(query), { signal }).then(unwrap).then(value => {
    if (['storageTransferCount', 'storageReturnCount'].some(key => value[key] !== undefined && (!Number.isInteger(value[key]) || value[key] < 0)) || !['total', 'collectCount', 'returnCount'].every(key => Number.isInteger(value[key]) && value[key] >= 0) || value.total !== value.collectCount + value.returnCount + (value.storageTransferCount ?? 0) + (value.storageReturnCount ?? 0)) {
      throw new Error('shipper.invalidResponse')
    } return value
  }),
  lockers: (query, signal) => authorizedAxios.post('/shipper-delivery/lockers/filter', pick(query), { signal }).then(unwrap),
  detail: (id, signal) => authorizedAxios.get(`/shipper-delivery/history/${encodeURIComponent(id)}`, { signal }).then(unwrap).then(value => {
    if (value.eventId !== id) {
      throw new Error('shipper.invalidResponse')
    } return value
  }),
  export: async query => {
    const response = await authorizedAxios.post('/shipper-delivery/export', pick(query), { responseType: 'blob' }); if (!(response.data instanceof Blob) || !response.data.size || !/^text\/csv\b/i.test(response.headers['content-type'] || '')) {
      throw new Error('shipper.invalidResponse')
    } return response.data
  },
  list: async (query = {}, signal) => {
    const { page = 1, take = 12 } = query
    const body = { ...pick(query), page, take }
    const { data } = await authorizedAxios.post('/shipper-delivery/history', body, { signal })
    if (data?.succeeded !== true || !Array.isArray(data.list) || !Number.isSafeInteger(data.total) || data.total < 0
      || data.list.length > take || data.list.length > data.total || data.list.some((row) => !row.eventId || !row.orderId || !row.orderCode
        || ![DELIVERY_TASK_TYPES.COLLECT, DELIVERY_TASK_TYPES.RETURN, DELIVERY_TASK_TYPES.STORAGE_TRANSFER, DELIVERY_TASK_TYPES.STORAGE_RETURN].includes(row.taskType) || typeof row.lockerName !== 'string' || !Number.isFinite(Date.parse(row.completedAt)))) {
      throw new Error('shipper.invalidResponse')
    }
    return { list: data.list, total: data.total, currentPage: page, totalPages: Math.ceil(data.total / take) }
  }
}
