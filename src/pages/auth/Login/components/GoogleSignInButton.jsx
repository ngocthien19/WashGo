import Spinner from '~/components/ui/spinner'
import useInlineProgress from '~/hooks/useInlineProgress'
import { useTranslation } from 'react-i18next'
import { useCallback, useEffect, useRef, useState } from 'react'
import { FcGoogle } from 'react-icons/fc'

import { Button } from '~/components/ui/button'
import FormError from '~/components/ui/FormError'
import { authApi } from '~/apis/auth/authApi'
import { DEFAULT_LANGUAGE, GOOGLE_SIGN_IN, THEME_MODES, USER_ROLES } from '~/utils/config/constants'
import { loadGoogleIdentity, subscribeGoogleCredential } from '~/utils/auth/googleIdentity'
import { getApiError } from '~/utils/http/apiError'
import { beginInteraction, getInteractionCount } from '~/utils/ui/interactionLock'
import { useTheme } from '~/hooks/useTheme'

export default function GoogleSignInButton({ onSuccess, onError }) {
  const showInlineProgress = useInlineProgress()
  const { t, i18n } = useTranslation()
  const containerRef = useRef(null)
  const pendingRef = useRef(false)
  const waitingRef = useRef(null)
  const ignoreCredential = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [renderedTheme, setRenderedTheme] = useState(null)
  const { theme } = useTheme()
  const configured = !!GOOGLE_SIGN_IN.CLIENT_ID
  const locale = i18n.resolvedLanguage || i18n.language || DEFAULT_LANGUAGE
  const ready = Boolean(renderedTheme)

  const finishWaiting = useCallback(() => {
    const waiting = waitingRef.current
    waitingRef.current = null
    if (waiting) {
      waiting.finish()
    }
  }, [])
  const cancelWaiting = useCallback(() => {
    ignoreCredential.current = true
    finishWaiting()
  }, [finishWaiting])
  const startWaiting = useCallback(() => {
    if (pendingRef.current || getInteractionCount()) {
      return
    }
    ignoreCredential.current = false
    waitingRef.current = { finish: beginInteraction({ cancel: cancelWaiting }) }
  }, [cancelWaiting])
  useEffect(() => {
    ignoreCredential.current = false
    // GIS provides a credential callback, but no button-popup dismissal callback.
    // Allow cancelling only this pre-request wait; never cancel a submitted login.
    return cancelWaiting
  }, [cancelWaiting])

  const handleCredential = useCallback(async ({ credential }) => {
    if (pendingRef.current || ignoreCredential.current) {
      return
    }
    if (!credential) {
      finishWaiting()
      setError('auth.noCredentialWasReceivedFromGooglePleaseTryAgain')
      return
    }
    pendingRef.current = true
    const finish = beginInteraction()
    finishWaiting()
    setPending(true)
    setError('')
    try {
      const session = await authApi.googleLogin(credential)
      await onSuccess({ ...session, customerProfileReminder: session.user?.role === USER_ROLES.CUSTOMER, customerProfileReminderDismissed: false, customerProfileComplete: undefined })
    } catch (err) {
      if (!onError?.(err)) {
        setError(getApiError(err))
      }
    } finally {
      pendingRef.current = false
      setPending(false)
      finish()
    }
  }, [onSuccess, onError, finishWaiting])

  useEffect(() => {
    if (!configured) {
      return
    }
    let active = true
    let unsubscribe
    let observer
    const container = containerRef.current

    loadGoogleIdentity(locale).then((googleIdentity) => {
      if (!active) {
        return
      }
      unsubscribe = subscribeGoogleCredential(googleIdentity, handleCredential)
      let lastWidth = 0
      const render = () => {
        const width = Math.floor(Math.min(container.clientWidth, GOOGLE_SIGN_IN.BUTTON_MAX_WIDTH))
        if (!width || width === lastWidth) {
          return
        }
        lastWidth = width
        container.replaceChildren()
        googleIdentity.renderButton(container, {
          type: 'standard',
          theme: theme === THEME_MODES.DARK ? 'filled_black' : 'outline',
          // Google disables account personalization for medium standard buttons.
          size: 'medium',
          text: 'signin_with',
          shape: 'rectangular',
          locale,
          click_listener: startWaiting,
          width
        })
        setRenderedTheme(`${theme}:${locale}`)
      }
      render()
      observer = new ResizeObserver(render)
      observer.observe(container)
    }).catch((err) => {
      if (active) {
        setError(getApiError(err))
      }
    })

    return () => {
      active = false
      unsubscribe?.()
      observer?.disconnect()
    }
  }, [configured, theme, handleCredential, retry, locale, startWaiting])
  useEffect(() => {
    const container = containerRef.current
    return () => container.replaceChildren()
  }, [])

  return (
    <div className="mt-6">
      <div className="mb-5 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {t('auth.or')}
        <span className="h-px flex-1 bg-border" />
      </div>
      {(!configured || (!ready && !error)) && (
        <>
          <Button
            type="button"
            variant="outline"
            className="h-12 w-full gap-3 rounded-lg text-base"
            disabled
          >
            <FcGoogle size={20} />
            {configured ? t('auth.loadingGoogle') : t('auth.signInWithGoogle')}
          </Button>
          {!configured && (
            <p className="mt-2 text-center text-xs leading-5 text-muted-foreground">
              {t('auth.googleSignInIsNotAvailableRightNowYou')}
            </p>
          )}
        </>
      )}
      <div
        ref={containerRef}
        className={`flex items-center justify-center [zoom:1.25] [&_iframe]:cursor-pointer [&_[role=button]]:cursor-pointer ${configured ? 'min-h-10' : 'hidden'} ${pending ? 'pointer-events-none opacity-50' : ''}`}
        aria-busy={pending}
        inert={pending ? true : undefined}
        data-testid="google-sign-in"
      />
      {pending && showInlineProgress && (
        <p
          role="status"
          className="mt-2 flex items-center justify-center gap-2 text-xs text-muted-foreground"
        >
          <Spinner
            decorative
            size={16}
          />
          {t('auth.signingIn')}
        </p>
      )}
      {error && (
        <div className="mt-4">
          <FormError>
            {error}
          </FormError>
        </div>
      )}
      {error && configured && (
        <Button
          type="button"
          variant="link"
          className="w-full"
          onClick={() => {
            setError('')
            setRetry((value) => value + 1)
          }}
        >
          {t('auth.retryGoogleSignIn')}
        </Button>
      )}
    </div>
  )
}
