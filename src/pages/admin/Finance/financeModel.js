import { hasTwoDecimals } from '~/utils/validation/decimal'
import { SETTLEMENT_STATUSES, REFUND_REQUEST_STATUSES } from '~/utils/config/constants'
import * as yup from 'yup'
import { validDay, vietnamToday, shiftDay, dateRangeFilter } from '~/utils/format/dateRange'
import { isId } from '~/pages/admin/Merchants/merchantModel'
export { unknownWrite } from '~/pages/admin/Services/serviceModel'
export const TAKE = 12
export const tabs = ['revenue', 'commissions', 'settlements', 'refunds', 'commissionReview', 'paymentReview']
export const validFinanceRange = (from, to) => validDay(from) && validDay(to) && from <= to && to <= vietnamToday() && (Date.parse(to) - Date.parse(from)) / 86400000 < 366
export const readQuery = params => {
  const today = vietnamToday(), valid = validFinanceRange(params.get('from'), params.get('to'))
  const tab = tabs.includes(params.get('tab')) ? params.get('tab') : 'revenue'
  const requested = params.get('period') || (valid ? 'custom' : 'month')
  const period = ['day', 'week', 'month'].includes(requested) ? requested : requested === 'custom' && valid ? 'custom' : 'month'
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7
  const from = period === 'custom' ? params.get('from') : period === 'day' ? today : period === 'week' ? shiftDay(today, -weekday) : `${today.slice(0, 7)}-01`
  return { tab, keyword: (params.get('keyword') || '').trim().slice(0, 200), listFrom: validDay(params.get('listFrom')) ? params.get('listFrom') : '', listTo: validDay(params.get('listTo')) ? params.get('listTo') : '', dateBasis: (tab === 'settlements' ? ['period', 'paid'] : ['created', 'reviewed', 'refunded']).includes(params.get('dateBasis')) ? params.get('dateBasis') : tab === 'settlements' ? 'period' : 'created', orderId: isId(params.get('orderId')) ? params.get('orderId') : '', period, from, to: period === 'custom' ? params.get('to') : today, merchantId: isId(params.get('merchantId')) ? params.get('merchantId') : '', status: Object.values(tab === 'refunds' ? REFUND_REQUEST_STATUSES : SETTLEMENT_STATUSES).map(String).includes(params.get('status')) ? params.get('status') : '', page: /^\d{1,6}$/.test(params.get('page') || '') ? Math.max(1, Number(params.get('page'))) : 1 }
}
export const writeQuery = query => Object.fromEntries(Object.entries(query).filter(([key, value]) => value !== '' && !(key === 'page' && value === 1)))
export const periodFilter = query => ({ ...dateRangeFilter(query), merchantId: query.merchantId || undefined, granularity: query.from === query.to ? 'hour' : 'day', page: query.page, take: TAKE })
export const settlementFilter = query => {
  const dates = query.listFrom && query.listTo && query.listFrom <= query.listTo ? dateRangeFilter({ from: query.listFrom, to: query.listTo }) : {}
  return { merchantId: query.merchantId || undefined, orderId: query.orderId || undefined, keyword: query.keyword || undefined, status: query.status ? Number(query.status) : undefined, page: query.page, take: TAKE,
    ...(query.tab === 'settlements' && query.dateBasis === 'paid' ? { paidFromDate: dates.fromDate, paidToDate: dates.toDate } : dates), ...(query.tab === 'refunds' ? { dateBasis: query.dateBasis } : {}) }
}
export const settlementSnapshot = value => JSON.stringify(['version', 'id', 'merchantId', 'periodFrom', 'periodTo', 'orderCount', 'grossRevenue', 'refundedAmount', 'netRevenue', 'commissionRate', 'commissionAmount', 'payoutAmount', 'pointsFunding', 'netCash', 'status', 'paymentReference', 'paidAt'].map(key => value[key] ?? null))
export const commissionSnapshot = value => JSON.stringify(['merchantId', 'paidOrderCount', 'grossRevenue', 'refundedAmount', 'netRevenue', 'commissionRate', 'commissionAmount', 'payoutAmount', 'pointsFunding', 'platformCommissionAfterPoints', 'storageFeeIncome', 'cancellationFeeIncome'].map(key => value[key] ?? null))
export const refundSnapshot = value => JSON.stringify(['version', 'id', 'orderId', 'customerId', 'amount', 'pointsAmount', 'rewardPointsReversed', 'isExcessPayment', 'originalPaymentTransactionId', 'reason', 'status', 'reviewNote', 'reviewedAt', 'refundReference', 'refundedAt'].map(key => value[key] ?? null))
export const createSchema = yup.object({ merchantId: yup.string().required('admin.finance.chooseMerchant').test('id', 'admin.finance.chooseMerchant', isId), from: yup.string().required('validationSync.date').test('date', 'validationSync.date', validDay), to: yup.string().required('validationSync.date').test('range', 'admin.finance.closedRange', function (value) {
  return validFinanceRange(this.parent.from, value) && value < vietnamToday()
}) })
export const actionSchema = kind => yup.object({ text: yup.string().trim().max(['pay', 'confirmRefund'].includes(kind) ? 120 : 1000, ['pay', 'confirmRefund'].includes(kind) ? 'validationSync.reference' : 'validationSync.financeNote').when([], { is: () => kind !== 'approve', then: schema => schema.required(['pay', 'confirmRefund'].includes(kind) ? 'validationSync.reference' : 'validationSync.financeNote') }) })
export const actionAllowed = (kind, value) => kind === 'pay' ? value.status === SETTLEMENT_STATUSES.PENDING && value.payoutAmount > 0 : kind === 'confirmRefund' ? value.status === REFUND_REQUEST_STATUSES.APPROVED : ['approve', 'reject'].includes(kind) ? value.status === REFUND_REQUEST_STATUSES.PENDING : false
export const statusClass = (status, refund = false) => status === (refund ? REFUND_REQUEST_STATUSES.PENDING : SETTLEMENT_STATUSES.PENDING) ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300' : status === (refund ? REFUND_REQUEST_STATUSES.REJECTED : SETTLEMENT_STATUSES.CARRY_FORWARD) ? 'bg-red-500/10 text-red-700 dark:text-red-300' : 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'

export const reconcileSchema = yup.object({ rate: yup.number().transform((value, original) => original === '' ? NaN : value).required('admin.reconcile.rateRequired').typeError('admin.reconcile.rateRequired').min(0, 'validationSync.commission').max(100, 'validationSync.commission').test('precision', 'validationSync.commissionPrecision', function () {
  return hasTwoDecimals(this.originalValue)
}), evidence: yup.string().trim().min(10, 'validationSync.evidence').max(1000, 'validationSync.evidence').required('validationSync.evidence'), confirmed: yup.boolean().oneOf([true], 'admin.reviews.confirmRequired') })
