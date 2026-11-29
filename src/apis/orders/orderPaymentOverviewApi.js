import authorizedAxios from '~/utils/http/authorizedAxios'

const money = value => Number.isFinite(value) && value >= 0
const nullableMoney = value => value === null || money(value)
const points = value => Number.isSafeInteger(value) && value >= 0
export const validPaymentTotals = value => value && ['Complete', 'Partial', 'RequiresReview'].includes(value.dataStatus)
  && typeof value.computedAt === 'string' && Number.isFinite(Date.parse(value.computedAt))
  && money(value.grossOutstanding) && ['cashOutstandingAfterPoints', 'cashPaid', 'cashTargetTotal'].every(key => nullableMoney(value[key]))

export function validPaymentOverview(value, id) {
  return value?.orderId === id && value.currency === 'VND' && Number.isSafeInteger(value.revision) && value.revision >= 0
    && nullableMoney(value.serviceValueBeforePoints) && ['Confirmed', 'Provisional'].includes(value.servicePricingState)
    && validPaymentTotals(value.totals) && (value.heldPointsApplicable === null || points(value.heldPointsApplicable))
    && Array.isArray(value.obligations) && value.obligations.length === 3 && new Set(value.obligations.map(row => row.purpose)).size === 3
    && value.obligations.every(row => [1, 2, 3].includes(row.purpose) && ['Recorded', 'NotYetPayable', 'NotApplicable'].includes(row.applicability)
      && ['due', 'paid', 'outstanding', 'offsetApplied'].every(key => money(row[key])) && nullableMoney(row.cashApplied) && points(row.pointsApplied))
    && value.points && ['held', 'redeemed', 'pendingReturn', 'returned', 'rewardsReversed'].every(key => points(value.points[key])) && Number.isSafeInteger(value.points.netRedeemed)
    && Array.isArray(value.sessions) && value.sessions.every(row => typeof row.id === 'string' && [1, 2, 3, 4].includes(row.purpose) && money(row.cashAmount) && points(row.pointsToRedeem))
    && (value.currentSessionId === null || value.sessions.some(row => row.id === value.currentSessionId))
    && typeof value.obligationSettled === 'boolean' && typeof value.requiresReconciliation === 'boolean'
    && Array.isArray(value.reasonCodes) && value.reasonCodes.every(code => typeof code === 'string')
    && ['refunds', 'excessRefunds'].every(key => value[key] && ['pendingAmount', 'refundedAmount'].every(field => money(value[key][field]))
      && ['pendingPoints', 'refundedPoints'].every(field => points(value[key][field]))) && money(value.unappliedCash)
    && (value.merchantFinance === null || value.merchantFinance && ['cashCollected', 'cashRefunded'].every(key => money(value.merchantFinance[key]))
      && ['pointsFunded', 'pointsRefunded'].every(key => points(value.merchantFinance[key])) && Number.isFinite(value.merchantFinance.netServiceValue)
      && ['commission', 'payout'].every(key => value.merchantFinance[key] === null || Number.isFinite(value.merchantFinance[key])))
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
