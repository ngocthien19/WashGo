export const paymentOverviewFixture = (id, patch = {}) => ({
  orderId: id, orderCode: 'WG-OVERVIEW', revision: 1, currency: 'VND',
  serviceValueBeforePoints: 240000, servicePricingState: 'Confirmed',
  obligations: [
    { purpose: 1, applicability: 'Recorded', due: 240000, paid: 0, outstanding: 240000, cashApplied: 0, pointsApplied: 0, offsetApplied: 0 },
    ...[2, 3].map(purpose => ({ purpose, applicability: 'NotApplicable', due: 0, paid: 0, outstanding: 0, cashApplied: 0, pointsApplied: 0, offsetApplied: 0 }))
  ],
  points: { held: 800, redeemed: 0, pendingReturn: 0, returned: 0, rewardsReversed: 0, netRedeemed: 0 },
  heldPointsApplicable: 800,
  sessions: [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', purpose: 1, status: 1, sessionState: 1, cashAmount: 239200, pointsToRedeem: 800, pointsHeld: true, expiresAt: null, verificationState: null, reasonCode: 'PaymentSessionReady', requiresReconciliation: false }],
  currentSessionId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', reasonCodes: [],
  totals: { computedAt: '2026-11-28T10:00:00Z', dataStatus: 'Complete', grossOutstanding: 240000, cashOutstandingAfterPoints: 239200, cashPaid: 0, cashTargetTotal: 239200 },
  obligationSettled: false, requiresReconciliation: false,
  refunds: { pendingAmount: 0, refundedAmount: 0, pendingPoints: 0, refundedPoints: 0 },
  excessRefunds: { pendingAmount: 0, refundedAmount: 0, pendingPoints: 0, refundedPoints: 0 },
  unappliedCash: 0, merchantFinance: null,
  ...patch
})

export const noPointsOverviewFixture = order => {
  const value = paymentOverviewFixture(order.id, {
    serviceValueBeforePoints: order.finalAmount,
    points: { held: 0, redeemed: 0, pendingReturn: 0, returned: 0, rewardsReversed: 0, netRedeemed: 0 },
    heldPointsApplicable: 0, sessions: [], currentSessionId: null
  })
  Object.assign(value.obligations[0], { due: order.finalAmount, outstanding: order.finalAmount })
  Object.assign(value.totals, { grossOutstanding: order.finalAmount, cashOutstandingAfterPoints: order.finalAmount, cashTargetTotal: order.finalAmount })
  return value
}

export const merchantFinanceFixture = (patch = {}) => ({
  cashCollected: 545000, cashRefunded: 0, pointsFunded: 0, pointsRefunded: 0,
  netServiceValue: 45000, commission: 109000, payout: 436000, settlementStatus: 'Collected',
  commissionSnapshot: { status: 'Locked', base: 545000, rate: 20, commission: 109000, afterCommission: 436000, merchantDeduction: 109000, feeCommissionCollected: 100000, lockedAt: '2026-11-29T10:00:00Z', version: 1 },
  storageShare: { grossQuoted: 500000, merchantQuoted: 400000, grossCollected: 500000, platformCommissionCollected: 100000, merchantCollected: 400000, merchantSettled: 0 },
  cancellationShare: null, ...patch
})
