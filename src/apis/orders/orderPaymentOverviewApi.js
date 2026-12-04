import { PAYMENT_PURPOSES } from '~/utils/config/constants'
import authorizedAxios from '~/utils/http/authorizedAxios'

const money = value => Number.isFinite(value) && value >= 0
const nullableMoney = value => value === null || money(value)
const points = value => Number.isSafeInteger(value) && value >= 0
export const validPaymentTotals = value => value && ['Complete', 'Partial', 'RequiresReview', 'MerchantLedgerOnly'].includes(value.dataStatus)
  && typeof value.computedAt === 'string' && Number.isFinite(Date.parse(value.computedAt))
  && money(value.grossOutstanding) && ['cashOutstandingAfterPoints', 'cashPaid', 'cashTargetTotal'].every(key => nullableMoney(value[key]))

const optional = (value, validate) => value == null || validate(value)
const rate = value => value === null || money(value) && value <= 100
export const validMerchantFinance = value => value === null || value && ['cashCollected', 'cashRefunded'].every(key => money(value[key]))
  && ['pointsFunded', 'pointsRefunded'].every(key => points(value[key])) && Number.isFinite(value.netServiceValue)
  && ['commission', 'payout'].every(key => value[key] === null || Number.isFinite(value[key]))
  && optional(value.commissionSnapshot, row => ['Locked', 'Provisional', 'Legacy'].includes(row.status)
    && ['base', 'commission', 'afterCommission', 'merchantDeduction'].every(key => row[key] === null || Number.isFinite(row[key]))
    && rate(row.rate) && money(row.feeCommissionCollected)
    && (row.lockedAt === null || Number.isFinite(Date.parse(row.lockedAt))) && (row.version === null || Number.isSafeInteger(row.version) && row.version > 0))
  && optional(value.storageShare, row => ['grossQuoted', 'grossCollected', 'platformCommissionCollected', 'merchantCollected', 'merchantSettled'].every(key => money(row[key])) && nullableMoney(row.merchantQuoted))
  && optional(value.cancellationShare, row => ['Eligible', 'NotReceived', 'NotConfirmed', 'RequiresReview'].includes(row.eligibility)
    && ['fee', 'paid', 'outstanding', 'merchantCollected', 'merchantSettled'].every(key => money(row[key]))
    && ['merchantQuoted', 'platformQuoted', 'platformCollected', 'feeBasis'].every(key => nullableMoney(row[key])) && rate(row.rate)
    && (row.lockedAt === null || Number.isFinite(Date.parse(row.lockedAt))) && (row.version === null || Number.isSafeInteger(row.version) && row.version > 0))

export function validPaymentOverview(value, id) {
  return value?.orderId === id && value.currency === 'VND' && Number.isSafeInteger(value.revision) && value.revision >= 0
    && nullableMoney(value.serviceValueBeforePoints) && (value.totals?.dataStatus === 'MerchantLedgerOnly' ? value.servicePricingState === 'Restricted' && value.serviceValueBeforePoints === null && value.merchantFinance != null : ['Confirmed', 'Provisional'].includes(value.servicePricingState))
    && validPaymentTotals(value.totals) && (value.heldPointsApplicable === null || points(value.heldPointsApplicable))
    && Array.isArray(value.obligations) && (value.totals.dataStatus === 'MerchantLedgerOnly' ? value.obligations.length === 0 : value.obligations.length === 3 && new Set(value.obligations.map(row => row.purpose)).size === 3)
    && value.obligations.every(row => [PAYMENT_PURPOSES.ORDER, PAYMENT_PURPOSES.OVERDUE_STORAGE_FEE, PAYMENT_PURPOSES.CANCELLATION_FEE].includes(row.purpose) && ['Recorded', 'NotYetPayable', 'NotApplicable'].includes(row.applicability)
      && ['due', 'paid', 'outstanding', 'offsetApplied'].every(key => money(row[key])) && nullableMoney(row.cashApplied) && points(row.pointsApplied))
    && value.points && ['held', 'redeemed', 'pendingReturn', 'returned', 'rewardsReversed'].every(key => points(value.points[key])) && Number.isSafeInteger(value.points.netRedeemed)
    && Array.isArray(value.sessions) && value.sessions.every(row => typeof row.id === 'string' && [PAYMENT_PURPOSES.ORDER, PAYMENT_PURPOSES.OVERDUE_STORAGE_FEE, PAYMENT_PURPOSES.CANCELLATION_FEE, PAYMENT_PURPOSES.COMBINED].includes(row.purpose) && money(row.cashAmount) && points(row.pointsToRedeem))
    && (value.currentSessionId === null || value.sessions.some(row => row.id === value.currentSessionId))
    && typeof value.obligationSettled === 'boolean' && typeof value.requiresReconciliation === 'boolean'
    && Array.isArray(value.reasonCodes) && value.reasonCodes.every(code => typeof code === 'string')
    && ['refunds', 'excessRefunds'].every(key => value[key] && ['pendingAmount', 'refundedAmount'].every(field => money(value[key][field]))
      && ['pendingPoints', 'refundedPoints'].every(field => points(value[key][field]))) && money(value.unappliedCash)
    && validMerchantFinance(value.merchantFinance)
}

export const orderPaymentOverviewApi = {
  async get(id, signal) {
    const { data } = await authorizedAxios.get(`/wash-order/${encodeURIComponent(id)}/payment-overview`, { signal })
    if (data?.succeeded !== true || !validPaymentOverview(data.data, id)) {
      throw new Error('merchant.invalidResponse')
    }
    return data.data
  }
}
