import { DELIVERY_TASK_TYPES } from '~/utils/config/constants'
import { PackageOpen, Truck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
export default function DeliveryTypeBadge({ type }) {
  const { t } = useTranslation()
  if (!Object.values(DELIVERY_TASK_TYPES).includes(type)) {
    return <span>—</span>
  }
  const Icon = type === DELIVERY_TASK_TYPES.COLLECT ? PackageOpen : Truck
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium ${type === DELIVERY_TASK_TYPES.COLLECT ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-violet-500/10 text-violet-700 dark:text-violet-300'}`}>
      <Icon size={17} />
      {t(`shipper.taskTypes.${type}`)}
    </span>
  )
}
