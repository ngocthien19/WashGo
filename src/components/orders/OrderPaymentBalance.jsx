import { useTranslation } from 'react-i18next'
import { validPaymentTotals } from '~/apis/orders/orderPaymentOverviewApi'
import { formatCurrency } from '~/utils/format/formats'

export default function OrderPaymentBalance({ totals, compact = false }) {
  const { t } = useTranslation()
  if (totals?.dataStatus === 'MerchantLedgerOnly') {
    return (
      <p className="text-sm text-muted-foreground">
        {t('commissionLedger.restricted')}
      </p>
    )
  }
  const value = validPaymentTotals(totals) ? totals : null
  const money = amount => Number.isFinite(amount) ? formatCurrency(amount) : t('orderPaymentOverview.unknown')
  return (
    <div className={compact ? 'min-w-48 space-y-1' : 'rounded-xl border border-primary/15 bg-primary/5 p-3'}>
      <div className={compact ? 'font-bold text-primary' : 'flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2 text-sm font-semibold'}>
        {!compact && (
          <span>
            {t('combined.total')}
          </span>
        )}
        <span className={`shrink-0 whitespace-nowrap text-primary tabular-nums ${compact ? '' : 'text-xl'}`}>
          {money(value?.cashOutstandingAfterPoints)}
        </span>
      </div>
      <p className="mt-2 text-sm font-normal text-muted-foreground">
        {t('combined.paid')}
        {': '}
        <span className="font-semibold tabular-nums text-foreground">
          {money(value?.cashPaid)}
          {' '}
          /
          {' '}
          {money(value?.cashTargetTotal)}
        </span>
      </p>
      {value?.dataStatus !== 'Complete' && (
        <p className="mt-2 text-sm font-medium text-amber-800 dark:text-amber-200">
          {t(`orderPaymentOverview.${value?.dataStatus === 'RequiresReview' ? 'review' : 'partial'}`)}
        </p>
      )}
    </div>
  )
}
