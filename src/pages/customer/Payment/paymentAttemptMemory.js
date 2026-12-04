import { PAYMENT_OUTCOME_STATUSES } from '~/utils/config/constants'
const uncertain = new Map()
const key = (userId, orderId) => `${userId}:${orderId}`
export const paymentIsUncertain = (userId, orderId) => uncertain.has(key(userId, orderId))
export const rememberUncertainPayment = (userId, orderId, purpose) => uncertain.set(key(userId, orderId), purpose)
export function clearUncertainPayment(userId, orderId, purpose) {
  if (uncertain.get(key(userId, orderId)) === purpose) {
    uncertain.delete(key(userId, orderId))
  }
}
export function resolveUncertainPayment(userId, result) {
  const scope = key(userId, result.orderId)
  if (uncertain.get(scope) === result.purpose && !result.supersededByNewerSession && [PAYMENT_OUTCOME_STATUSES.SUCCEEDED, PAYMENT_OUTCOME_STATUSES.FAILED, PAYMENT_OUTCOME_STATUSES.CANCELLED, PAYMENT_OUTCOME_STATUSES.REFUNDED].includes(result.status)) {
    uncertain.delete(scope)
  }
}
