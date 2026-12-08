import FormField from '~/components/ui/FormField'
import { KeyRound } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { yupResolver } from '@hookform/resolvers/yup'
import * as yup from 'yup'
import { accountSecurityApi } from '~/apis/auth/accountSecurityApi'
import FormError from '~/components/ui/FormError'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '~/components/ui/dialog'
import { Button } from '~/components/ui/button'
import { getApiError } from '~/utils/http/apiError'
import { notify } from '~/utils/notifications/notifications'

const schema = yup.object({ currentPassword: yup.string().matches(/^\S*$/u, 'auth.passwordNoWhitespace').required('admin.workspaceSync.currentPasswordRequired'), newPassword: yup.string().matches(/^\S*$/u, 'auth.passwordNoWhitespace').min(8, 'admin.workspaceSync.passwordRules').max(128, 'admin.workspaceSync.passwordRules').matches(/[A-Z]/, 'admin.workspaceSync.passwordRules').matches(/[a-z]/, 'admin.workspaceSync.passwordRules').matches(/\d/, 'admin.workspaceSync.passwordRules').notOneOf([yup.ref('currentPassword')], 'admin.workspaceSync.passwordRules').required('admin.workspaceSync.passwordRules'), confirmNewPassword: yup.string().matches(/^\S*$/u, 'auth.passwordNoWhitespace').oneOf([yup.ref('newPassword')], 'admin.workspaceSync.passwordMatch').required('admin.workspaceSync.passwordMatch'), revokeOtherSessions: yup.boolean() })
export default function PasswordDialog({ onClose, onSaved, mandatory = false }) {
  const { t } = useTranslation()
  const { register, handleSubmit, reset, formState: { errors } } = useForm({ resolver: yupResolver(schema), defaultValues: { currentPassword: '', newPassword: '', confirmNewPassword: '', revokeOtherSessions: true } })
  const lock = useRef(false)
  const [busy, setBusy] = useState(false), [blocked, setBlocked] = useState(false), [error, setError] = useState('')
  const submit = async values => {
    if (lock.current || blocked) {
      return
    }
    lock.current = true; setBusy(true); setError('')
    try {
      await accountSecurityApi.password(values); reset(); notify.success('admin.workspaceSync.passwordSaved'); onSaved()
    } catch (failure) {
      const unknown = !failure.response || failure.response.status >= 500; setBlocked(unknown || failure.response?.status === 429); setError(unknown ? 'admin.workspaceSync.unknown' : failure.response?.status === 429 ? 'admin.workspaceSync.passwordRateLimit' : getApiError(failure))
    } finally {
      lock.current = false; setBusy(false)
    }
  }
  return (
    <Dialog
      open
      disablePointerDismissal={mandatory}
      onOpenChange={open => {
        if (!mandatory && !open && !lock.current) {
          reset(); onClose()
        }
      }}
    >
      <DialogContent
        closeLabel="common.close"
        showClose={!mandatory}
        className="max-w-xl"
        data-dialog-fixed
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 pr-8 text-2xl font-bold">
            <KeyRound />
            {t(mandatory ? 'firstPassword.title' : 'admin.profile.password')}
          </DialogTitle>
          {mandatory && (
            <DialogDescription className="mt-3 text-base leading-6 text-muted-foreground">
              {t('firstPassword.description')}
            </DialogDescription>
          )}
        </DialogHeader>
        <form
          noValidate
          className="mt-5 space-y-4"
          onSubmit={event => handleSubmit(submit)(event)}
          data-dialog-layout
        >
          <div data-dialog-body>
            <FormError>
              {error}
            </FormError>
            <fieldset
              disabled={busy || blocked}
              className="space-y-4"
            >
              {['currentPassword', 'newPassword', 'confirmNewPassword'].map(key => (
                <FormField
                  key={key}
                  name={key}
                  register={register}
                  label={`admin.workspaceSync.${key}`}
                  placeholder={`admin.workspaceSync.${key}Placeholder`}
                  type="password"
                  required
                  error={errors[key]}
                  maxLength={128}
                  autoComplete={key === 'currentPassword' ? 'current-password' : 'new-password'}
                  className="text-base"
                />
              ))}
              <label className="flex items-start gap-3">
                <input
                  aria-invalid={!!errors['revokeOtherSessions']}
                  type="checkbox"
                  disabled={mandatory}
                  {...register('revokeOtherSessions')}
                  className="mt-1 size-5"
                />
                {t('admin.workspaceSync.revokeOnPassword')}
              </label>
            </fieldset>
          </div>
          <footer
            className="flex flex-wrap justify-end gap-3 border-t border-border pt-5"
            data-dialog-footer
          >
            {!mandatory && (
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  reset(); onClose()
                }}
                className="h-11 px-5 text-base"
              >
                {t('common.close')}
              </Button>
            )}
            <Button
              type="submit"
              disabled={busy || blocked}
              className="h-11 px-5 text-base"
            >
              {t('admin.workspaceSync.save')}
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  )
}
