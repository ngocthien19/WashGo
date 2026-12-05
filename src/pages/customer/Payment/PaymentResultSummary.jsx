import { useCallback } from 'react'
import { customerReceiptApi } from '~/apis/customer/customerReceiptApi'
import useCatalogResource from '~/hooks/useCatalogResource'
import ResourceFeedback from '~/components/ResourceFeedback/ResourceFeedback'
import OrderPriceBreakdown from '~/components/orders/OrderPriceBreakdown'
import PaymentSummary from './PaymentSummary'

export default function PaymentResultSummary({ result }) {
  const load = useCallback(async signal => {
    const receipt = await customerReceiptApi.get(result.orderId, signal)
    if (![receipt.servicesAmount, receipt.weightSurchargeAmount, receipt.discountAmount, receipt.laundryAmount, receipt.redeemedPoints].every(value => Number.isFinite(value) && value >= 0)) {
      throw new Error('customer.sync.invalidResponse')
    }
    return receipt
  }, [result.orderId])
  const resource = useCatalogResource(load, result)
  const receipt = resource.data
  return (
    <div className="space-y-4">
      {resource.loading || resource.error ? <ResourceFeedback {...resource} /> : receipt && (
        <OrderPriceBreakdown
          order={{ totalAmount: receipt.servicesAmount, weightSurchargeAmount: receipt.weightSurchargeAmount, discountAmount: receipt.discountAmount, finalAmount: receipt.laundryAmount }}
          points={receipt.redeemedPoints}
          showTotal={false}
          showZeroAdjustments
        />
      )}
      {result.summary && (
        <PaymentSummary
          summary={result.summary}
          hideServiceLine
          hidePointsLine
          showChargedAmounts
          paidPoints={receipt?.redeemedPoints ?? null}
        />
      )}
    </div>
  )
}
