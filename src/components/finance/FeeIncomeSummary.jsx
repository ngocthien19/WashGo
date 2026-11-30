import { useTranslation } from 'react-i18next'
import { formatCurrency } from '~/utils/format/formats'

export default function FeeIncomeSummary({ value, platform = false }) {
  const { t } = useTranslation()
  const fields = (platform ? ['storageFeeCommission', 'storageFeePlatformRevenue'] : ['storageFeeIncome', 'cancellationFeeIncome']).filter(key => Number.isFinite(value?.[key]))
  if (!fields.length) {
    return null
  }
  return (
    <dl className="grid min-w-0 gap-3 rounded-xl border border-border bg-muted/15 p-4 sm:grid-cols-2">
      {fields.map(key => (
        <div
          key={key}
          className="min-w-0"
        >
          <dt className="text-sm text-muted-foreground">
            {t(`commissionLedger.fields.${key}`)}
          </dt>
          <dd className="mt-1 break-words font-semibold tabular-nums">
            {formatCurrency(value[key])}
          </dd>
        </div>
      ))}
    </dl>
  )
}
