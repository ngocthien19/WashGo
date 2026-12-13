import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { customerPaymentApi as api } from '~/apis/customer/customerPaymentApi'
import { PAYMENT_RETURN_POLL, PAYMENT_STATUSES } from '~/utils/config/constants'
import PaymentReturnMonitor from './PaymentReturnMonitor'

vi.mock('react-redux', () => ({ useSelector: fn => fn({ auth: { user: { id: 'customer' } } }) }))
vi.mock('~/apis/customer/customerPaymentApi', () => ({ customerPaymentApi: { getOrder: vi.fn(), getActiveSession: vi.fn(), getVerification: vi.fn(), verifySession: vi.fn() } }))
const orderId = 'order-1'
const operationId = '12345678-1234-4234-8234-123456789012'
const key = `washgo:payment-return-verification:customer:${orderId}:1`
const verification = patch => ({ operationId, orderId, purpose: 1, state: 'Verifying', ...patch })
const flush = async () => {
  await act(async () => {})
}
const mount = () => {
  const onConfirmed = vi.fn(); return { ...render(<PaymentReturnMonitor
    orderId={orderId}
    onConfirmed={onConfirmed}
  />), onConfirmed }
}
const click = async () => {
  await act(async () => fireEvent.click(screen.getByRole('button')))
}
beforeEach(async () => {
  vi.useFakeTimers(); vi.resetAllMocks(); sessionStorage.clear()
  await i18n.changeLanguage('en')
  api.getOrder.mockResolvedValue({ id: orderId, paymentStatus: 1 })
  api.getActiveSession.mockResolvedValue({ canVerify: false })
  api.getVerification.mockResolvedValue(verification())
  api.verifySession.mockResolvedValue({})
  vi.spyOn(crypto, 'randomUUID').mockReturnValue(operationId)
})
afterEach(() => vi.useRealTimers())

it('confirms only the matching paid order and removes the scoped operation', async () => {
  sessionStorage.setItem(key, operationId)
  api.getOrder.mockResolvedValue({ id: orderId, paymentStatus: PAYMENT_STATUSES.PAID })
  const view = mount(); await flush()
  expect(view.onConfirmed).toHaveBeenCalledOnce()
  expect(sessionStorage.getItem(key)).toBeNull()
  expect(api.getActiveSession).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(60000))
  expect(api.getOrder).toHaveBeenCalledOnce()
})
it('waits without initiating payment or verification and stops at the read limit', async () => {
  mount(); await flush()
  expect(screen.getByRole('status')).toHaveTextContent(i18n.t('paymentReturn.waiting'))
  await act(() => vi.advanceTimersByTimeAsync(PAYMENT_RETURN_POLL.INTERVAL_MS * PAYMENT_RETURN_POLL.MAX_READS))
  expect(api.getOrder).toHaveBeenCalledTimes(PAYMENT_RETURN_POLL.MAX_READS)
  expect(api.verifySession).not.toHaveBeenCalled()
  await click()
  expect(api.getOrder).toHaveBeenCalledTimes(PAYMENT_RETURN_POLL.MAX_READS + 1)
})
it.each(['Queued', 'Verifying', 'Completed', 'NeedsReview'])('resumes %s through reads without resubmitting', async state => {
  sessionStorage.setItem(key, operationId)
  api.getVerification.mockResolvedValue(verification({ state }))
  mount(); await flush()
  expect(screen.getByRole('status')).toHaveTextContent(i18n.t(state === 'NeedsReview' ? 'paymentReturn.review' : state === 'Completed' ? 'paymentReturn.completed' : 'paymentReturn.checking'))
  await click()
  expect(api.verifySession).not.toHaveBeenCalled()
  expect(api.getVerification).toHaveBeenCalledWith(operationId, expect.any(AbortSignal))
})
it.each([{ orderId: 'another' }, { operationId: 'another' }, { purpose: 2 }, { state: 'unknown' }, { retryAfterSeconds: '5' }])('rejects an inconsistent verification response %j', async patch => {
  sessionStorage.setItem(key, operationId)
  api.getVerification.mockResolvedValue(verification(patch))
  const view = mount(); await flush()
  expect(screen.getByRole('alert')).toBeVisible()
  expect(view.onConfirmed).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(60000))
  expect(api.getOrder).toHaveBeenCalledOnce()
})
it.each([-10, 2, 10000])('bounds the retry delay requested by the server (%s)', async seconds => {
  api.getActiveSession.mockResolvedValue({ verificationOperationId: operationId })
  api.getVerification.mockResolvedValue(verification({ retryAfterSeconds: seconds }))
  mount(); await flush()
  const delay = Math.min(PAYMENT_RETURN_POLL.MAX_DELAY_SECONDS, Math.max(PAYMENT_RETURN_POLL.MIN_DELAY_SECONDS, seconds)) * 1000
  await act(() => vi.advanceTimersByTimeAsync(delay - 1))
  expect(api.getOrder).toHaveBeenCalledOnce()
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(api.getOrder).toHaveBeenCalledTimes(2)
})
it.each(['session', 'operation'])('stops automatic polling when %s requires reconciliation', async source => {
  api.getActiveSession.mockResolvedValue({ verificationOperationId: operationId, requiresReconciliation: source === 'session' })
  api.getVerification.mockResolvedValue(verification({ requiresReconciliation: true }))
  mount(); await flush()
  expect(screen.getByRole('status')).toHaveTextContent(i18n.t('paymentReturn.review'))
  await act(() => vi.advanceTimersByTimeAsync(60000))
  expect(api.getOrder).toHaveBeenCalledOnce()
  expect(api.verifySession).not.toHaveBeenCalled()
})
it('ignores malformed saved IDs and checks capability before a single verification write', async () => {
  sessionStorage.setItem(key, 'invalid')
  mount(); await flush()
  let complete
  api.getActiveSession.mockResolvedValue({ canVerify: true })
  api.verifySession.mockImplementation(() => new Promise(resolve => {
    complete = resolve
  }))
  await click()
  expect(screen.getByRole('button')).toBeDisabled()
  await click()
  expect(api.verifySession).toHaveBeenCalledExactlyOnceWith(orderId, 1, operationId)
  expect(sessionStorage.getItem(key)).toBe(operationId)
  await act(async () => complete({}))
  expect(screen.getByRole('button')).toBeEnabled()
  await click()
  expect(api.verifySession).toHaveBeenCalledOnce()
})
it.each([400, 403, 404, 409, 422, 500, undefined])('handles verification failure %s without silently replaying the POST', async status => {
  mount(); await flush()
  api.getActiveSession.mockResolvedValue({ canVerify: true })
  api.verifySession.mockRejectedValue({ response: status ? { status } : undefined })
  await click()
  expect(api.verifySession).toHaveBeenCalledOnce()
  expect(sessionStorage.getItem(key)).toBe([400, 403, 404, 409, 422].includes(status) ? null : operationId)
  await act(() => vi.advanceTimersByTimeAsync(60000))
  expect(api.verifySession).toHaveBeenCalledOnce()
})
it('uses a server operation discovered by an explicit check and does not create another one', async () => {
  mount(); await flush()
  api.getActiveSession.mockResolvedValue({ canVerify: true, verificationOperationId: operationId })
  await click()
  expect(api.verifySession).not.toHaveBeenCalled()
  expect(api.getVerification).toHaveBeenCalledWith(operationId, expect.any(AbortSignal))
})
it('keeps a reconciliation warning on explicit check without submitting', async () => {
  mount(); await flush()
  api.getActiveSession.mockResolvedValue({ canVerify: true, requiresReconciliation: true })
  await click()
  expect(screen.getByRole('status')).toHaveTextContent(i18n.t('paymentReturn.review'))
  expect(api.verifySession).not.toHaveBeenCalled()
})
it('offers manual recovery after a read failure and rejects another order', async () => {
  api.getOrder.mockResolvedValueOnce({ id: 'wrong', paymentStatus: PAYMENT_STATUSES.PAID })
  const view = mount(); await flush()
  expect(screen.getByRole('alert')).toBeVisible()
  expect(view.onConfirmed).not.toHaveBeenCalled()
  await click()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
it.each(['order', 'session', 'verification', 'check'])('aborts pending %s work on unmount without confirming or writing later', async stage => {
  let complete
  const pending = () => new Promise(resolve => {
    complete = resolve
  })
  if (stage === 'order') {
    api.getOrder.mockImplementation(pending)
  }
  if (stage === 'session') {
    api.getActiveSession.mockImplementation(pending)
  }
  if (stage === 'verification') {
    sessionStorage.setItem(key, operationId); api.getVerification.mockImplementation(pending)
  }
  const view = mount(); await flush()
  if (stage === 'check') {
    api.getActiveSession.mockImplementation(pending); await click()
  }
  const signal = api.getOrder.mock.calls[0][1]
  view.unmount()
  await act(async () => complete(stage === 'order' ? { id: orderId, paymentStatus: PAYMENT_STATUSES.PAID } : stage === 'verification' ? verification() : { canVerify: true }))
  expect(signal.aborted).toBe(true)
  expect(view.onConfirmed).not.toHaveBeenCalled()
  expect(api.verifySession).not.toHaveBeenCalled()
})
