import OrderPriceDetails from '~/components/orders/OrderPriceBreakdown'
import { useCallback } from 'react'
import { customerReceiptApi } from '~/apis/customer/customerReceiptApi'
import ResourceFeedback from '~/components/ResourceFeedback/ResourceFeedback'
import useCatalogResource from '~/hooks/useCatalogResource'
import { PAYMENT_PURPOSES, PAYMENT_STATUSES } from '~/utils/config/constants'
import { orderPaymentAmounts } from './combinedPaymentModel'

export function OrderPriceBreakdownContent({ order, paymentSnapshot, receipt, showTotal = true }) {
  const session = paymentSnapshot.quote?.activeSession
  const paid = order.paymentStatus === PAYMENT_STATUSES.PAID
  const uncertain = paymentSnapshot.requiresReconciliation || session?.requiresReconciliation
    || session?.pointsToRedeem > 0 && !session.canContinue
  const receiptPoints = Number.isSafeInteger(receipt?.redeemedPoints) && receipt.redeemedPoints >= 0 ? receipt.redeemedPoints : null
  const points = uncertain || order.paymentStatus === PAYMENT_STATUSES.REFUNDED ? null
    : paid ? receiptPoints : orderPaymentAmounts(paymentSnapshot).pointsToRedeem
  const provisional = !order.actualsConfirmedAt && !paid && order.paymentStatus !== PAYMENT_STATUSES.REFUNDED
    && !paymentSnapshot.obligations.some(row => row.purpose === PAYMENT_PURPOSES.ORDER && row.due > 0)
  return (
    <OrderPriceDetails
      order={order}
      points={points}
      provisional={provisional}
      showTotal={showTotal}
    />
  )
}

export default function OrderPriceBreakdown({ order, paymentSnapshot, showTotal = true, children }) {
  // The payment-overview endpoint is staff-only. Customer prices come from the
  // scoped order/summary; paid points come from the customer's own receipt.
  const paid = order.paymentStatus === PAYMENT_STATUSES.PAID
  const load = useCallback(signal => paid ? customerReceiptApi.get(order.id, signal) : Promise.resolve(null), [order.id, paid])
  const resource = useCatalogResource(load, paymentSnapshot)
  return (
    <>
      <OrderPriceBreakdownContent
        order={order}
        paymentSnapshot={paymentSnapshot}
        receipt={resource.data}
        showTotal={showTotal}
      />
      {paid && resource.error && <ResourceFeedback {...resource} />}
      {children?.(resource.data)}
    </>
  )
}
