import { ORDER_STATUSES } from '~/utils/config/constants'
export const ORDER_GROUPS = [
  { key: 'pending', statuses: [ORDER_STATUSES.PENDING], color: '#64748b' },
  { key: 'incoming', statuses: [ORDER_STATUSES.DEPOSITED, ORDER_STATUSES.MERCHANT_ASSIGNED, ORDER_STATUSES.COLLECTION_SHIPPER_ASSIGNED], color: '#3b82f6' },
  { key: 'processing', statuses: [ORDER_STATUSES.COLLECTED, ORDER_STATUSES.WASHING, ORDER_STATUSES.DRYING, ORDER_STATUSES.IRONING, ORDER_STATUSES.FOLDING], color: '#8b5cf6' },
  { key: 'payment', statuses: [ORDER_STATUSES.AWAITING_PAYMENT], color: '#f59e0b' },
  { key: 'returnPreparation', statuses: [ORDER_STATUSES.PAID], color: '#84cc16' },
  { key: 'returnDispatch', statuses: [ORDER_STATUSES.READY_FOR_RETURN_DISPATCH, ORDER_STATUSES.RETURN_SHIPPER_ASSIGNED], color: '#14b8a6' },
  { key: 'pickup', statuses: [ORDER_STATUSES.READY_TO_RETURN], color: '#06b6d4' },
  { key: 'completed', statuses: [ORDER_STATUSES.RETURNED, ORDER_STATUSES.COMPLETED], color: '#10b981' },
  { key: 'storage', statuses: [ORDER_STATUSES.MOVED_TO_STORAGE, ORDER_STATUSES.TRANSFERRING_TO_STORAGE, ORDER_STATUSES.RETURNING_FROM_STORAGE], color: '#f97316' },
  { key: 'cancelled', statuses: [ORDER_STATUSES.CANCELLED], color: '#f43f5e' }
]
export const groupOrders = (counts) => ORDER_GROUPS.map((group) => ({ ...group, value: group.statuses.reduce((sum, status) => sum + (counts[status] || 0), 0) }))

// Explicit enum mapping: the new assignment statuses are not in numeric workflow order.
export const ORDER_COUNT_FIELDS = {
  pending: ORDER_STATUSES.PENDING, deposited: ORDER_STATUSES.DEPOSITED, collected: ORDER_STATUSES.COLLECTED, washing: ORDER_STATUSES.WASHING, drying: ORDER_STATUSES.DRYING, ironing: ORDER_STATUSES.IRONING,
  folding: ORDER_STATUSES.FOLDING, awaitingPayment: ORDER_STATUSES.AWAITING_PAYMENT, paid: ORDER_STATUSES.PAID, readyToReturn: ORDER_STATUSES.READY_TO_RETURN, returned: ORDER_STATUSES.RETURNED,
  completed: ORDER_STATUSES.COMPLETED, movedToStorage: ORDER_STATUSES.MOVED_TO_STORAGE, transferringToStorage: ORDER_STATUSES.TRANSFERRING_TO_STORAGE, returningFromStorage: ORDER_STATUSES.RETURNING_FROM_STORAGE,
  merchantAssigned: ORDER_STATUSES.MERCHANT_ASSIGNED, collectionShipperAssigned: ORDER_STATUSES.COLLECTION_SHIPPER_ASSIGNED, readyForReturnDispatch: ORDER_STATUSES.READY_FOR_RETURN_DISPATCH,
  returnShipperAssigned: ORDER_STATUSES.RETURN_SHIPPER_ASSIGNED, cancelled: ORDER_STATUSES.CANCELLED
}
export const orderStatusCounts = (value) => Object.fromEntries(Object.entries(ORDER_COUNT_FIELDS).map(([key, status]) => {
  // Older summary snapshots did not include these fields. A missing value is zero,
  // while the caller still checks the sum against the authoritative total.
  if ([ORDER_STATUSES.TRANSFERRING_TO_STORAGE, ORDER_STATUSES.RETURNING_FROM_STORAGE, ORDER_STATUSES.MERCHANT_ASSIGNED, ORDER_STATUSES.COLLECTION_SHIPPER_ASSIGNED, ORDER_STATUSES.READY_FOR_RETURN_DISPATCH, ORDER_STATUSES.RETURN_SHIPPER_ASSIGNED].includes(status) && value?.[key] === undefined) {
    return [status, 0]
  }
  if (!Number.isInteger(value?.[key]) || value[key] < 0) {
    throw new Error('merchant.invalidResponse')
  }
  return [status, value[key]]
}))
