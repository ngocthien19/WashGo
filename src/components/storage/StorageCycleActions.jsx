import { USER_ROLES, STORAGE_CYCLE_STATES } from '~/utils/config/constants'
import { useTranslation } from 'react-i18next'
import { ShieldAlert } from 'lucide-react'
import { cn } from '~/lib/utils'
import { Button } from '~/components/ui/button'
import { DropdownMenuItem } from '~/components/ui/dropdown-menu'

export default function StorageCycleActions({ row, role, taskId, onAction, disabled, current = true, menu = false, className, actionNames }) {
  const { t } = useTranslation()
  const coordinator = [USER_ROLES.ADMIN, USER_ROLES.MERCHANT].includes(role)
  const actions = coordinator
    ? [['assign', row.canAssign], ['cancel-assignment', row.canCancelAssignment], ['exception', current && ![STORAGE_CYCLE_STATES.CLOSED, STORAGE_CYCLE_STATES.CANCELLED].includes(row.state)]]
    : role === USER_ROLES.SHIPPER && row.taskId === taskId
      ? [['collect', row.canCollect], ['handover', row.canHandover], ['depart', row.canDepart], ['place', row.canPlace]] : []
  return actions.filter(([name, enabled]) => enabled && (!actionNames || actionNames.includes(name))).map(([name]) => menu ? (
    <DropdownMenuItem
      key={name}
      disabled={disabled}
      onClick={() => onAction(name)}
      className={name === 'exception' ? 'text-rose-600 dark:text-rose-300' : undefined}
    >
      {name === 'exception' && (
        <ShieldAlert
          size={17}
          aria-hidden="true"
        />
      )}
      {t(`storage.actions.${name}`)}
    </DropdownMenuItem>
  ) : (
    <Button
      key={name}
      disabled={disabled}
      className={cn('h-10 rounded-xl text-sm', className)}
      variant={name === 'assign' ? 'default' : name === 'exception' ? 'destructive' : 'outline'}
      onClick={() => onAction(name)}
    >
      {t(`storage.actions.${name}`)}
    </Button>
  ))
}
