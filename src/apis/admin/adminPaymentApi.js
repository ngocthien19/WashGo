import { PAYMENT_TRANSACTION_STATUSES, PAYMENT_SESSION_STATES, PAYMENT_PURPOSES } from '~/utils/config/constants'
import authorizedAxios from '~/utils/http/authorizedAxios'

export const adminPaymentApi = {
  reconciliations: async (page, includeResolved, signal) => {
    const { data } = await authorizedAxios.get('/payment/reconciliations', { params: { page, take: 12, includeResolved }, signal })
    if (data?.succeeded !== true || !Array.isArray(data.list) || !Number.isSafeInteger(data.total) || data.total < 0 || data.currentPage !== page || !data.list.every(row => row?.id && row.orderId && typeof row.transactionReference === 'string' && Number.isFinite(row.amount) && row.amount >= 0 && Object.values(PAYMENT_TRANSACTION_STATUSES).includes(row.status) && Object.values(PAYMENT_SESSION_STATES).includes(row.sessionState) && Object.values(PAYMENT_PURPOSES).includes(row.purpose))) {
      throw new Error('admin.invalidResponse')
    }
    return { ...data, totalPages: Math.ceil(data.total / 12) }
  }
}
