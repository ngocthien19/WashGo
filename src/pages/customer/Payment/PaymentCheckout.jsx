import useInlineProgress from '~/hooks/useInlineProgress'
import { PAYMENT_PURPOSES, ORDER_PAYMENT_METHODS, ORDER_STATUSES } from '~/utils/config/constants'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { clearUncertainPayment, paymentIsUncertain, rememberUncertainPayment } from './paymentAttemptMemory'
import { customerPaymentApi } from '~/apis/customer/customerPaymentApi'
import useCatalogResource from '~/hooks/useCatalogResource'
import { useOrderChangedSinceOpen } from '~/hooks/useOrderRealtime'
import ResourceFeedback from '~/components/ResourceFeedback/ResourceFeedback'
import { Button } from '~/components/ui/button'
import { WithTooltip } from '~/components/ui/tooltip'
import { paymentMethodUnavailableReason } from '~/utils/orders/paymentEligibility'
import { DialogTitle, DialogDescription } from '~/components/ui/dialog'
import { formatCurrency } from '~/utils/format/formats'
import { getApiError } from '~/utils/http/apiError'
import { validatePaymentSession } from '~/utils/orders/paymentSession'
import { paymentRedirectUrl } from './paymentModel'
import { checkoutAmounts, validSummary } from './combinedPaymentModel'
import PaymentSummary from './PaymentSummary'
import useExpiredSessionCheck from './useExpiredSessionCheck'
import OrderPriceBreakdown from '~/components/orders/OrderPriceBreakdown'
import LegacyPaymentCheckout from './LegacyPaymentCheckout'

export default function PaymentCheckout(props) {
  return props.returned ? <LegacyPaymentCheckout {...props} /> : (
    <CombinedCheckout
      key={props.order.id}
      {...props}
    />
  )
}

function CombinedCheckout({ order, modal, onClose, refresh, pendingRequests, initialMethod }) {
  const showInlineProgress = useInlineProgress()
  const { t } = useTranslation()
  const liveStale = useOrderChangedSinceOpen(order.id)
  const userId = useSelector(state => state.auth.user?.id)
  const [points, setPoints] = useState(0), [method, setMethod] = useState([ORDER_PAYMENT_METHODS.VNPAY, ORDER_PAYMENT_METHODS.MOMO].includes(initialMethod) && !paymentMethodUnavailableReason(initialMethod) ? initialMethod : ORDER_PAYMENT_METHODS.VNPAY)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [changed, setChanged] = useState(null)
  const [uncertain, setUncertain] = useState(pendingRequests.current.has(order.id) || paymentIsUncertain(userId, order.id))
  const resource = useCatalogResource(useCallback(signal => customerPaymentApi.getSummary(order.id, points, signal), [order.id, points]))
  const [lastSummary, setLastSummary] = useState(null)
  // Keep the current form mounted while the server recalculates a points quote.
  // CombinedCheckout is keyed by order ID, so this cache cannot cross orders.
  if (resource.data && resource.data !== lastSummary) {
    setLastSummary(resource.data)
  }
  const summary = changed || resource.data || lastSummary
  const session = summary?.quote.activeSession
  const sessionCheck = useExpiredSessionCheck({ orderId: order.id, session, reload: resource.retry })
  // Purpose of a session the server was holding. Once the server no longer reports it, its result is known.
  const [heldPurpose, setHeldPurpose] = useState(null)
  if (session && !session.canContinue && heldPurpose !== session.purpose) {
    setHeldPurpose(session.purpose)
  }
  const released = heldPurpose !== null && !!resource.data && !session
  const locked = uncertain && !released
  const blockedUncertain = locked && !session?.canContinue
  const lock = useRef(false), mounted = useRef(false)
  useEffect(() => {
    mounted.current = true; return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    if (released) {
      clearUncertainPayment(userId, order.id, heldPurpose)
      pendingRequests.current.delete(order.id)
    }
  }, [released, heldPurpose, userId, order.id, pendingRequests])
  // Checking the old session is itself an order change. Reload once instead of asking the customer to review it.
  const reloadedAfterRelease = useRef(false)
  useEffect(() => {
    if (released && liveStale && !busy && !reloadedAfterRelease.current) {
      reloadedAfterRelease.current = true
      refresh?.()
    }
  }, [released, liveStale, busy, refresh])
  const quote = summary?.quote
  const displayedAmounts = summary ? checkoutAmounts(summary) : null
  const showPriceDetails = order.status !== ORDER_STATUSES.CANCELLED
    && [order.totalAmount, order.discountAmount, order.finalAmount].every(value => Number.isFinite(value) && value >= 0)
    && summary?.obligations.some(row => row.purpose === PAYMENT_PURPOSES.ORDER && row.outstanding > 0)
  const selected = quote?.methods.find(row => row.paymentMethod === method)
  const unavailable = paymentMethodUnavailableReason(session?.canContinue ? session.paymentMethod : method)
  const pay = async () => {
    if (unavailable || lock.current || liveStale || !summary || blockedUncertain || resource.loading || resource.error || session && !session.canContinue || (!session?.canContinue && (!quote.canCreate || !selected?.enabled))) {
      return
    }
    lock.current = true; setBusy(true); setError(''); setUncertain(false); setHeldPurpose(null); pendingRequests.current.add(order.id)
    const purpose = session?.canContinue ? session.purpose : PAYMENT_PURPOSES.COMBINED
    const paymentMethod = session?.canContinue ? session.paymentMethod : method
    const requested = session?.canContinue ? session.pointsToRedeem : quote.pointsToRedeem
    rememberUncertainPayment(userId, order.id, purpose)
    let navigating = false
    try {
      const result = purpose === PAYMENT_PURPOSES.COMBINED
        ? await customerPaymentApi.checkout(order.id, paymentMethod, requested, quote.quoteToken)
        : purpose === PAYMENT_PURPOSES.ORDER ? await customerPaymentApi.createUrl(order.id, paymentMethod, requested)
          : await customerPaymentApi.createFeeUrl(order.id, paymentMethod, purpose === PAYMENT_PURPOSES.OVERDUE_STORAGE_FEE ? 'overdue' : 'cancellation')
      if (result.orderId !== order.id || result.purpose !== purpose) {
        throw new Error('customer.payment.invalidResponse')
      }
      if (result.summary && !result.paymentUrl) {
        if (!validSummary(result.summary, order.id)) {
          throw new Error('customer.payment.invalidResponse')
        }
        pendingRequests.current.delete(order.id)
        clearUncertainPayment(userId, order.id, purpose)
        if (mounted.current) {
          setChanged(result.summary); refresh?.()
        }
        return
      }
      if (result.paymentMethod !== paymentMethod || result.pointsToRedeem !== requested || !Number.isFinite(result.amount) || Math.abs(result.amount - (session?.canContinue ? session.amount : quote.cashAmount)) > .001) {
        throw new Error('customer.payment.invalidResponse')
      }
      if (validatePaymentSession(result) === 'completed') {
        pendingRequests.current.delete(order.id)
        clearUncertainPayment(userId, order.id, purpose)
        if (mounted.current) {
          resource.retry(); refresh?.()
        }
        return
      }
      const url = paymentRedirectUrl(result.paymentUrl)
      if (mounted.current) {
        navigating = true
        window.location.assign(url)
      }
    } catch (failure) {
      const status = failure.response?.status
      const next = failure.response?.data?.data?.summary
      const quoteChanged = status === 409 && failure.response?.data?.meta?.code === 'QuoteChanged' && validSummary(next, order.id)
      const insufficient = status === 409 && failure.response?.data?.meta?.code === 'InsufficientPoints'
      if (status && status < 500 && (status !== 409 || quoteChanged || insufficient)) {
        clearUncertainPayment(userId, order.id, purpose)
      }
      if (!mounted.current) {
        return
      }
      if (quoteChanged) {
        setChanged(next); setError('combined.quoteChanged'); pendingRequests.current.delete(order.id)
      } else {
        const unknown = !status || status >= 500 || status === 409 && !insufficient
        if (insufficient) {
          setPoints(0); setChanged(null)
        }
        if (unknown) {
          rememberUncertainPayment(userId, order.id, purpose)
        }
        setUncertain(unknown); setError(unknown ? 'combined.unavailable' : insufficient ? 'paymentSession.InsufficientPoints' : getApiError(failure))
        if (!unknown) {
          pendingRequests.current.delete(order.id)
        }
        resource.retry()
      }
    } finally {
      if (!navigating) {
        lock.current = false
      }
      if (mounted.current && !navigating) {
        setBusy(false)
      }
    }
  }
  const Heading = modal ? DialogTitle : 'h1'
  const Description = modal ? DialogDescription : 'p'
  return (
    <section className="flex min-h-0 flex-col">
      <header className="shrink-0 space-y-2 border-b bg-primary/5 p-6 pr-14">
        <Heading className="text-xl font-semibold">
          {t('combined.title')}
        </Heading>
        <Description className="text-sm text-muted-foreground">
          {order.orderCode}
        </Description>
      </header>
      <div className="min-h-0 space-y-5 overflow-y-auto p-6">
        {resource.error || resource.loading && !summary ? <ResourceFeedback {...resource} /> : summary && (
          <>
            {showPriceDetails && (
              <OrderPriceBreakdown
                order={order}
                points={0}
                showTotal={false}
              />
            )}
            <PaymentSummary
              summary={summary}
              checkout
              hideServiceLine={showPriceDetails}
              hideZeroAmounts
            />
            {summary.outstanding === 0 && (
              <p
                role="status"
                className="rounded-xl bg-primary/5 p-3 text-sm"
              >
                {t(summary.settled ? 'combined.settled' : 'combined.notDue')}
              </p>
            )}
            {!session && !summary.settled && summary.outstanding > 0 && (
              <>
                {quote.maximumPoints > 0 && (
                  <label className="flex items-center gap-3 text-base font-medium">
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-primary"
                      checked={points > 0}
                      disabled={busy || locked || resource.loading || !quote.maximumPoints}
                      onChange={event => {
                        setChanged(null); setError(''); setPoints(event.target.checked ? quote.maximumPoints : 0)
                      }}
                    />
                    {t('loyalty.usePoints')}
                    {' '}
                    (
                    {quote.maximumPoints}
                    )
                  </label>
                )}
                <fieldset
                  disabled={busy || locked || resource.loading}
                  className="grid gap-3 sm:grid-cols-2"
                >
                  <legend className="mb-3 font-medium">
                    {t('customer.payment.method')}
                  </legend>
                  {quote.methods.map(option => {
                    const reason = paymentMethodUnavailableReason(option.paymentMethod)
                    const label = (
                      <label
                        key={option.paymentMethod}
                        className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border p-4 has-[:disabled]:cursor-not-allowed ${method === option.paymentMethod ? 'border-primary bg-primary/5' : ''}`}
                      >
                        <input
                          type="radio"
                          className="cursor-pointer disabled:cursor-not-allowed"
                          name="combined-method"
                          value={option.paymentMethod}
                          checked={method === option.paymentMethod}
                          disabled={!option.enabled || !!reason}
                          onChange={() => setMethod(option.paymentMethod)}
                        />
                        {option.paymentMethod === ORDER_PAYMENT_METHODS.VNPAY ? 'VNPay' : 'MoMo'}
                      </label>
                    )
                    return reason ? (
                      <WithTooltip
                        key={option.paymentMethod}
                        content={t(reason)}
                        disabled
                      >
                        {label}
                      </WithTooltip>
                    ) : label
                  })}
                </fieldset>
              </>
            )}
            {quote.message && !session && (
              <p className="text-sm text-muted-foreground">
                {quote.message}
              </p>
            )}
            {session && (
              <p className="rounded-xl bg-amber-500/10 p-3 text-sm">
                {t(session.canContinue ? 'combined.existing' : 'combined.pendingSession')}
                {' '}
                ·
                {' '}
                {session.paymentMethod === ORDER_PAYMENT_METHODS.VNPAY ? 'VNPay' : 'MoMo'}
                {' '}
                ·
                {' '}
                {formatCurrency(session.amount)}
              </p>
            )}
            {sessionCheck.checking && (
              <p
                role="status"
                className="text-sm leading-6 text-muted-foreground"
              >
                {t('combined.checkingSession')}
              </p>
            )}
            {sessionCheck.failed && (
              <div className="space-y-3">
                <p
                  role="alert"
                  className="text-sm leading-6 text-destructive"
                >
                  {t('combined.checkFailed')}
                </p>
                <Button
                  variant="outline"
                  className="h-12 rounded-xl px-6 text-base"
                  onClick={sessionCheck.ask}
                >
                  {t('combined.checkAgain')}
                </Button>
              </div>
            )}
            {released && !summary.settled && summary.outstanding > 0 && (
              <p
                role="status"
                className="rounded-xl bg-primary/5 p-3 text-sm"
              >
                {t('combined.sessionReleased')}
              </p>
            )}
            {unavailable && session && (
              <p
                role="status"
                className="text-sm text-muted-foreground"
              >
                {t(unavailable)}
              </p>
            )}
            {error && (
              <p
                role="alert"
                className="text-sm text-destructive"
              >
                {t(error)}
              </p>
            )}
          </>
        )}
      </div>
      <footer className="flex flex-wrap justify-end gap-3 border-t bg-card p-6">
        {liveStale && !sessionCheck.checking && (
          <div className="w-full space-y-3">
            <p
              role="alert"
              className="text-sm text-destructive"
            >
              {t('orderLive.changed')}
            </p>
            <Button
              variant="outline"
              className="h-12 rounded-xl px-6 text-base"
              disabled={busy}
              onClick={refresh}
            >
              {t('orderLive.review')}
            </Button>
          </div>
        )}
        <Button
          variant="secondary"
          className="h-12 rounded-xl px-6 text-base"
          disabled={busy}
          onClick={onClose}
        >
          {t('common.close')}
        </Button>
        {summary && !summary.settled && summary.outstanding > 0 && (
          <Button
            className="h-12 rounded-xl px-6 text-base"
            disabled={!!unavailable || busy || liveStale || blockedUncertain || resource.loading || !!resource.error || !!session && !session.canContinue || (!session?.canContinue && (!quote.canCreate || !selected?.enabled))}
            onClick={pay}
          >
            {t(busy && showInlineProgress ? 'customer.payment.redirecting' : session?.canContinue ? 'combined.continue' : changed ? 'combined.confirmAgain' : 'customer.orders.pay')}
            {' '}
            {formatCurrency(displayedAmounts.cashAmount)}
          </Button>
        )}
      </footer>
    </section>
  )
}
