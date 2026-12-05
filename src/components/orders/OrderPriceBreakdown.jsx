import { useTranslation } from 'react-i18next'
import { Info } from 'lucide-react'
import { formatCurrency } from '~/utils/format/formats'

export default function OrderPriceBreakdown({ order, points, provisional, serviceValue = order.finalAmount, storageFee = 0, showTotal = true, showZeroAdjustments = false }) {
  const { t } = useTranslation()
  const total = points !== null && Number.isFinite(serviceValue) ? Math.max(0, serviceValue - points) + storageFee : null
  const rows = [
    ['service', order.totalAmount],
    ...(order.weightSurchargeAmount > 0 ? [['surcharge', order.weightSurchargeAmount]] : []),
    ...(storageFee > 0 ? [['storage', storageFee]] : []),
    ...(showZeroAdjustments || order.discountAmount > 0 ? [['discount', order.discountAmount]] : []),
    ...(showZeroAdjustments || points === null || points > 0 ? [['points', points]] : [])
  ]
  return (
    <section
      aria-label={t('orderPriceBreakdown.title')}
      className="space-y-3"
    >
      <dl className="space-y-3">
        {rows.map(([key, amount]) => (
          <div
            key={key}
            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"
          >
            <dt className="text-sm text-muted-foreground">
              {t(`orderPriceBreakdown.${key}`)}
            </dt>
            <dd className={`font-semibold tabular-nums ${['discount', 'points'].includes(key) ? 'text-emerald-700 dark:text-emerald-300' : ''}`}>
              {amount === null ? t('orderPaymentOverview.unknown') : `${amount > 0 && ['discount', 'points'].includes(key) ? '−' : ''}${formatCurrency(amount)}`}
            </dd>
          </div>
        ))}
        {showTotal && (
          <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-primary/20 bg-primary/5 p-4">
            <dt className="font-semibold">
              {t(`orderPriceBreakdown.${provisional ? 'estimatedTotal' : storageFee > 0 ? 'totalWithStorage' : 'total'}`)}
            </dt>
            <dd className="text-xl font-bold tabular-nums text-primary">
              {total === null ? t('orderPaymentOverview.unknown') : formatCurrency(total)}
            </dd>
          </div>
        )}
      </dl>
      {(provisional || points === null) && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[13px] leading-5 text-amber-900 dark:text-amber-200">
          <Info
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
          />
          <span>
            {t(`orderPriceBreakdown.${points === null ? 'pointsUnknown' : 'estimateNotice'}`)}
          </span>
        </p>
      )}
    </section>
  )
}
