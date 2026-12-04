import { SHIPPER_STATUSES } from '~/utils/config/constants'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Controller, useForm } from 'react-hook-form'
import { yupResolver } from '@hookform/resolvers/yup'
import * as yup from 'yup'
import { Power } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { Checkbox } from '~/components/ui/checkbox'
import FormError from '~/components/ui/FormError'
import ActionConfirmationDialog from '~/components/ActionConfirmationDialog'
import { shipperWorkspaceApi } from '~/apis/shipper/shipperWorkspaceApi'
import { getApiError } from '~/utils/http/apiError'
import { notify } from '~/utils/notifications/notifications'

const schema = yup.object({ confirmed: yup.boolean().oneOf([true], 'storage.confirmRequired') })
export default function WorkStatusControl({ profile, onUpdated }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [blocked, setBlocked] = useState(false)
  const [unknown, setUnknown] = useState(shipperWorkspaceApi.hasPendingProfile(profile.id))
  const lock = useRef(false)
  const form = useForm({ resolver: yupResolver(schema), defaultValues: { confirmed: false } })
  const status = profile.status === SHIPPER_STATUSES.OFFLINE ? SHIPPER_STATUSES.AVAILABLE : SHIPPER_STATUSES.OFFLINE
  const allowed = profile.canChangeWorkStatus === true && (status !== SHIPPER_STATUSES.OFFLINE || profile.canGoOffline === true)
  const submit = async () => {
    if (lock.current || blocked && !unknown) {
      return
    }
    lock.current = true; setBusy(true); setError('')
    try {
      if (unknown) {
        await shipperWorkspaceApi.checkProfile(profile.id)
      } else {
        const fresh = await shipperWorkspaceApi.profile()
        if (fresh.revision !== profile.revision || !fresh.canChangeWorkStatus || status === SHIPPER_STATUSES.OFFLINE && !fresh.canGoOffline) {
          throw new Error('shipper.changed')
        }
        await shipperWorkspaceApi.updateWorkStatus({ id: profile.id, status, expectedRevision: profile.revision, operationId: crypto.randomUUID() })
      }
      notify.success('forms.saved'); setOpen(false); setUnknown(false); onUpdated()
    } catch (failure) {
      const pending = shipperWorkspaceApi.hasPendingProfile(profile.id)
      setUnknown(pending); setBlocked(!pending); setError(pending ? 'shipper.unknown' : getApiError(failure))
    } finally {
      lock.current = false; setBusy(false)
    }
  }
  return (
    <>
      <Button
        className={`h-11 px-5 ${status === SHIPPER_STATUSES.OFFLINE ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300 dark:bg-amber-500/10 dark:hover:bg-amber-500/20' : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20'}`}
        variant="outline"
        disabled={!allowed && !unknown}
        onClick={() => {
          setOpen(true); setBlocked(false); setError(''); form.reset()
        }}
      >
        <Power />
        {t(unknown ? 'admin.sync.checkResult' : status === SHIPPER_STATUSES.AVAILABLE ? 'storage.goAvailable' : 'storage.goOffline')}
      </Button>
      {open && (
        <ActionConfirmationDialog
          title={t('storage.workStatus')}
          description={t('storage.workStatusHint')}
          icon={Power}
          pending={busy}
          disabled={blocked}
          error={error}
          onClose={() => {
            setOpen(false)
          }}
          confirmLabel={t(unknown ? 'admin.sync.checkResult' : status === SHIPPER_STATUSES.AVAILABLE ? 'storage.goAvailable' : 'storage.goOffline')}
          onConfirm={() => unknown ? submit() : form.handleSubmit(submit)()}
        >
          {!unknown && (
            <>
              <label className="flex items-start gap-3">
                <Controller
                  control={form.control}
                  name="confirmed"
                  render={({ field }) => (
                    <Checkbox
                      aria-invalid={!!form.formState.errors['confirmed']}
                      aria-describedby={form.formState.errors['confirmed'] ? `workstatuscontrol-${'confirmed'}-error` : undefined}
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      disabled={busy || blocked}
                    />
                  )}
                />
                {t('storage.confirmed')}
              </label>
              <FormError
                id={`workstatuscontrol-${'confirmed'}-error`}
                inline
              >
                {form.formState.errors.confirmed?.message}
              </FormError>
            </>
          )}
        </ActionConfirmationDialog>
      )}
    </>
  )
}
