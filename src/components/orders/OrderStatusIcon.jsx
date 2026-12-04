import { ORDER_STATUSES } from '~/utils/config/constants'
import { createLucideIcon, Clock3, PackageCheck, Truck, WashingMachine, Wind, Layers, Wallet, BadgeCheck, DoorOpen, PackageOpen, CircleCheck, Warehouse, PackageX, PackagePlus, Undo2, CircleHelp } from 'lucide-react'

const Iron = createLucideIcon('LaundryIron', [
  ['path', { d: 'M3 17h18l-2-7H9a6 6 0 0 0-6 6v1Z', key: 'body' }],
  ['path', { d: 'M10 10V6h6l3 4M3 20h18', key: 'handle' }]
])

const icons = {
  [ORDER_STATUSES.PENDING]: Clock3, [ORDER_STATUSES.DEPOSITED]: PackageCheck, [ORDER_STATUSES.COLLECTED]: Truck, [ORDER_STATUSES.WASHING]: WashingMachine,
  [ORDER_STATUSES.DRYING]: Wind, [ORDER_STATUSES.IRONING]: Iron, [ORDER_STATUSES.FOLDING]: Layers, [ORDER_STATUSES.AWAITING_PAYMENT]: Wallet, [ORDER_STATUSES.PAID]: BadgeCheck,
  [ORDER_STATUSES.READY_TO_RETURN]: DoorOpen, [ORDER_STATUSES.RETURNED]: PackageOpen, [ORDER_STATUSES.COMPLETED]: CircleCheck,
  [ORDER_STATUSES.MOVED_TO_STORAGE]: Warehouse, [ORDER_STATUSES.TRANSFERRING_TO_STORAGE]: PackagePlus, [ORDER_STATUSES.RETURNING_FROM_STORAGE]: Undo2, [ORDER_STATUSES.MERCHANT_ASSIGNED]: PackageCheck, [ORDER_STATUSES.COLLECTION_SHIPPER_ASSIGNED]: Truck, [ORDER_STATUSES.READY_FOR_RETURN_DISPATCH]: PackageCheck, [ORDER_STATUSES.RETURN_SHIPPER_ASSIGNED]: Truck, [ORDER_STATUSES.CANCELLED]: PackageX
}

export default function OrderStatusIcon({ status, ...props }) {
  const Icon = icons[status] || CircleHelp
  return (
    <Icon
      size={16}
      className="shrink-0"
      {...props}
      aria-hidden="true"
    />
  )
}
