import { useTranslation } from 'react-i18next'
import { COMPENSATION_STATUSES } from '~/utils/config/constants'

export default function CompensationStatusBadge({ status = COMPENSATION_STATUSES.NONE }) {
  const { t } = useTranslation()
  const color = status === COMPENSATION_STATUSES.PENDING ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300' : status === COMPENSATION_STATUSES.PAID ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300' : 'bg-muted text-muted-foreground'
  return (
    <span className={`inline-flex w-fit max-w-full rounded-full px-3 py-2 text-sm font-medium ${color}`}>
      {t(`customer.incidents.compensationStatus.${status}`, { defaultValue: t('customer.orders.unknown') })}
    </span>
  )
}
