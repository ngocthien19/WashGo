import useInlineProgress from '~/hooks/useInlineProgress'
import { useId, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { LogOut } from 'lucide-react'
import { authApi } from '~/apis/auth/authApi'
import { clearSession } from '~/redux/auth/authSlice'
import { Button } from '~/components/ui/button'
import { getApiError } from '~/utils/http/apiError'
import { notify } from '~/utils/notifications/notifications'

export default function CurrentSession({ onLogout, logoutPending = false }) {
  const showInlineProgress = useInlineProgress()
  const { t } = useTranslation()
  const headingId = useId()
  const dispatch = useDispatch()
  const refreshToken = useSelector(state => state.auth.refreshToken)
  const [pending, setPending] = useState(false)
  const lock = useRef(false)
  const logout = async () => {
    if (lock.current) {
      return
    }
    lock.current = true
    setPending(true)
    try {
      await authApi.logout(refreshToken)
      window.google?.accounts?.id?.disableAutoSelect?.()
      dispatch(clearSession({ signedOut: true }))
    } catch (error) {
      notify.error(getApiError(error))
    } finally {
      lock.current = false
      setPending(false)
    }
  }
  const busy = pending || logoutPending
  return (
    <section
      aria-labelledby={headingId}
      className="mt-7 flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 p-5 dark:border-rose-900/60 dark:bg-rose-950/20"
    >
      <div className="min-w-0">
        <h2
          id={headingId}
          className="flex items-center gap-2 font-bold"
        >
          <LogOut className="size-5 shrink-0 text-primary" />
          {t('admin.profile.session')}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('admin.profile.sessionNote')}
        </p>
      </div>
      <Button
        variant="destructive"
        className="h-11 px-5 text-base font-semibold"
        disabled={busy}
        onClick={onLogout || logout}
      >
        <LogOut size={17} />
        {t(busy && showInlineProgress ? 'common.signingOut' : 'common.signOut')}
      </Button>
    </section>
  )
}
