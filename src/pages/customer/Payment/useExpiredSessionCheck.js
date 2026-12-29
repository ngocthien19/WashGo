import { useCallback, useEffect, useRef, useState } from 'react'
import { customerPaymentApi } from '~/apis/customer/customerPaymentApi'
import { EXPIRED_SESSION_CHECK } from '~/utils/config/constants'

const needsCheck = session => !!session && !session.canContinue && !session.requiresReconciliation
  && EXPIRED_SESSION_CHECK.REASONS.includes(session.reasonCode)

/**
 * Asks the server once to check a payment session that can no longer be opened, then
 * re-reads the summary until the server releases or settles it. Never creates a payment.
 */
export default function useExpiredSessionCheck({ orderId, session, reload }) {
  // Session snapshot the last check was based on; a newer snapshot shows how that check ended.
  const [asked, setAsked] = useState(null)
  const requested = useRef(null)
  const reads = useRef(0)
  const latestReload = useRef(reload)
  useEffect(() => {
    latestReload.current = reload
  }, [reload])

  const sessionId = session?.sessionId
  const checking = !!session && !session.canContinue && EXPIRED_SESSION_CHECK.ACTIVE_STATES.includes(session.verificationState)
  const canAsk = needsCheck(session) && !!session.canVerify && !!sessionId && !checking

  const ask = useCallback(async () => {
    requested.current = sessionId
    reads.current = 0
    setAsked(session)
    try {
      await customerPaymentApi.verifySession(orderId, session.purpose, crypto.randomUUID())
    } catch { /* The reload below shows whether the server is checking. */ }
    latestReload.current()
  }, [orderId, session, sessionId])

  useEffect(() => {
    if (canAsk && requested.current !== sessionId) {
      ask()
    }
  }, [ask, canAsk, sessionId])

  useEffect(() => {
    if (!checking || reads.current >= EXPIRED_SESSION_CHECK.MAX_READS) {
      return undefined
    }
    const wait = Number.isFinite(session.retryAfterSeconds) ? session.retryAfterSeconds : EXPIRED_SESSION_CHECK.MAX_DELAY_SECONDS
    const delay = Math.min(EXPIRED_SESSION_CHECK.MAX_DELAY_SECONDS, Math.max(EXPIRED_SESSION_CHECK.MIN_DELAY_SECONDS, wait))
    const timer = setTimeout(() => {
      reads.current += 1
      latestReload.current()
    }, delay * 1000)
    return () => clearTimeout(timer)
  }, [checking, session])

  // The check ended or could not start, and the server still holds the session.
  const failed = canAsk && !!asked && asked !== session && asked.sessionId === sessionId
  return { checking: checking || canAsk && !failed, failed, ask }
}
