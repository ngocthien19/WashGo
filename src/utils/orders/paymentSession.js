import { PAYMENT_TRANSACTION_STATUSES, PAYMENT_SESSION_STATES } from '~/utils/config/constants'
const verificationCodes = new Set(['PaymentVerificationRequired', 'LegacyPaymentsRequireReview', 'PaymentMethodConflict', 'PaymentPointsConflict', 'PaymentAmountChanged', 'PaymentStateChanged'])

export function paymentFailure(failure) {
  const meta = failure.response?.data?.meta
  const code = failure.response?.status === 409 ? meta?.code : null
  if (code === 'PaymentInitializing') {
    const retry = Number(meta.retryAfterSeconds)
    return { initializing: true, locked: true, message: 'paymentSession.initializing', retryAfter: Number.isFinite(retry) ? Math.min(60, Math.max(2, retry)) : 2 }
  }
  if (verificationCodes.has(code)) {
    return { locked: true, message: `paymentSession.${code}` }
  }
  if (code === 'InsufficientPoints') {
    return { locked: false, reloadQuote: true, message: 'paymentSession.InsufficientPoints' }
  }
  if (!failure.response || failure.response.status >= 500) {
    return { locked: true, message: 'customer.payment.uncertain' }
  }
  return { locked: false }
}

// A valid redirect URL is not proof that a transaction can still be used.
export function validatePaymentSession(result) {
  if (result?.requiresReconciliation === true || result?.transactionStatus === PAYMENT_TRANSACTION_STATUSES.REQUIRES_REVIEW || result?.sessionState === PAYMENT_SESSION_STATES.UNKNOWN) {
    const error = new Error('paymentSession.PaymentVerificationRequired')
    error.response = { status: 409, data: { meta: { code: 'PaymentVerificationRequired' } } }
    throw error
  }
  if (result?.transactionStatus === PAYMENT_TRANSACTION_STATUSES.SUCCEEDED) {
    return 'completed'
  }
  if (result?.sessionState != null && result.sessionState !== PAYMENT_SESSION_STATES.READY || result?.transactionStatus != null && result.transactionStatus !== PAYMENT_TRANSACTION_STATUSES.PENDING) {
    throw new Error('customer.payment.invalidResponse')
  }
  return 'ready'
}
