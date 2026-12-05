import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { orderPaymentOverviewApi } from '~/apis/orders/orderPaymentOverviewApi'
import useCatalogResource from '~/hooks/useCatalogResource'
import ResourceFeedback from '~/components/ResourceFeedback/ResourceFeedback'
import { formatCurrency, formatNumber } from '~/utils/format/formats'
import OrderPaymentBalance from './OrderPaymentBalance'
import OrderPriceBreakdown from './OrderPriceBreakdown'
import { ORDER_STATUSES, PAYMENT_PURPOSES } from '~/utils/config/constants'

export function OrderPaymentOverviewContent({ value, order }) {
  const { t } = useTranslation()
  if (value.totals.dataStatus === 'MerchantLedgerOnly') {
    return (
      <p className="text-sm text-muted-foreground">
        {t('commissionLedger.restricted')}
      </p>
    )
  }
  const known = Number.isSafeInteger(value.heldPointsApplicable) && Number.isSafeInteger(value.points.netRedeemed) && value.points.netRedeemed >= 0
  const applied = known ? value.heldPointsApplicable + value.points.netRedeemed : null
  const storageFee = value.obligations.find(row => row.purpose === PAYMENT_PURPOSES.OVERDUE_STORAGE_FEE)?.due ?? 0
  const money = amount => Number.isFinite(amount) ? formatCurrency(amount) : t('orderPaymentOverview.unknown')
  if (order && order.status !== ORDER_STATUSES.CANCELLED && [order.totalAmount, order.discountAmount, order.finalAmount].every(amount => Number.isFinite(amount) && amount >= 0)) {
    const recorded = value.obligations.some(row => row.applicability === 'Recorded')
      || value.totals.grossOutstanding > 0 || value.totals.cashPaid > 0
    return (
      <div className="min-w-0 space-y-4">
        <OrderPriceBreakdown
          order={order}
          points={applied}
          provisional={value.servicePricingState === 'Provisional'}
          serviceValue={value.serviceValueBeforePoints}
          storageFee={storageFee}
          showTotal={!recorded}
        />
        {recorded && <OrderPaymentBalance totals={value.totals} />}
      </div>
    )
  }
  return (
    <div className="min-w-0 space-y-3">
      <dl className="space-y-3">
        {storageFee > 0 && (
          <div className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/15 p-4">
            <dt className="min-w-0 font-medium">
              {t('orderPriceBreakdown.storage')}
            </dt>
            <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums">
              {money(storageFee)}
            </dd>
          </div>
        )}
        <div className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/15 p-4">
          <dt className="min-w-0 font-medium">
            {t('orderPaymentOverview.serviceValue')}
          </dt>
          <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums">
            {money(value.serviceValueBeforePoints)}
          </dd>
        </div>
        <div className="flex items-start justify-between gap-4 rounded-xl border border-amber-500/25 bg-amber-500/10 p-4">
          <dt className="min-w-0 text-sm font-semibold">
            {applied === null ? t('orderPaymentOverview.points') : t('orderPaymentOverview.appliedPoints', { points: formatNumber(applied) })}
          </dt>
          <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-amber-800 dark:text-amber-200">
            {applied === null ? t('orderPaymentOverview.unknown') : `${applied > 0 ? '\u2212' : ''}${money(applied)}`}
          </dd>
        </div>
      </dl>
      <OrderPaymentBalance
        totals={value.totals}
      />
    </div>
  )
}

export default function OrderPaymentOverview({ order, children }) {
  const load = useCallback(signal => orderPaymentOverviewApi.get(order.id, signal), [order.id])
  // Payments and fees can change even when the refreshed order revision is unchanged.
  const resource = useCatalogResource(load, order)
  if (resource.loading || resource.error || !resource.data) {
    const feedback = (
      <ResourceFeedback
        {...resource}
        loadingText="orderPaymentOverview.loading"
      />
    )
    return children ? children(null, feedback) : feedback
  }
  return children ? children(resource.data) : (
    <OrderPaymentOverviewContent
      value={resource.data}
      order={order}
    />
  )
}
