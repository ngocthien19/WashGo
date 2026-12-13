import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { customerOrderApi as api } from '~/apis/customer/customerOrderApi'
import { useOrderChangedSinceOpen } from '~/hooks/useOrderRealtime'
import CancelOrderDialog from './CancelOrderDialog'
vi.mock('~/apis/customer/customerOrderApi', () => ({ customerOrderApi: { cancellationQuote: vi.fn(), cancel: vi.fn() } }))
vi.mock('~/hooks/useOrderRealtime', () => ({ useOrderChangedSinceOpen: vi.fn() }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn() } }))
vi.mock('~/components/customer/payments/FeePaymentAction', () => ({ default: ({ autoStart, onClose }) => (
  <button onClick={onClose}>
    {`Payment handoff ${String(autoStart)}`}
  </button>
) }))
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); useOrderChangedSinceOpen.mockReturnValue(false)
  api.cancellationQuote.mockResolvedValue({ canCancel: true, feeAmount: 20000, refundAmount: 0, feeOutstanding: 20000, refundPoints: 5 })
  api.cancel.mockResolvedValue({ id: 'order', cancellationFeeOutstanding: 0 })
})
const mount = async (props = {}) => {
  const cb = { onClose: vi.fn(), onCancelled: vi.fn() }
  const view = render(<CancelOrderDialog
    orderId="order"
    {...cb}
    {...props}
  />)
  await screen.findByRole('textbox'); return { ...cb, ...view }
}
const submit = (reason = '  Changed plans  ') => {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: reason } }); fireEvent.submit(document.querySelector('form'))
}
it('requires a reason and submits trimmed text exactly once', async () => {
  const cb = await mount(); submit(' '); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(api.cancel).not.toHaveBeenCalled()
  submit(); await waitFor(() => expect(cb.onCancelled).toHaveBeenCalledOnce()); expect(api.cancel).toHaveBeenCalledExactlyOnceWith('order', 'Changed plans')
})
it.each([false, true])('prevents cancellation with revoked permission or stale order, stale=%s', async stale => {
  useOrderChangedSinceOpen.mockReturnValue(stale); if (!stale) {
    api.cancellationQuote.mockResolvedValue({ canCancel: false, reason: 'Cancellation denied' })
  }
  await mount(); expect(screen.getByRole('button', { name: i18n.t('customer.orders.cancel.confirm'), exact: true })).toBeDisabled(); submit(); await act(async () => {}); expect(api.cancel).not.toHaveBeenCalled()
})
it.each([400, 409, 500, 0])('handles failure %s without repeating an uncertain cancellation', async status => {
  api.cancel.mockRejectedValue(status ? { response: { status, data: { message: 'common.somethingWentWrongPleaseTryAgain' } } } : new Error('offline'))
  const cb = await mount(); submit(); await screen.findByRole('alert'); expect(cb.onCancelled).not.toHaveBeenCalled()
  if (!status || status >= 500) {
    submit(); await act(async () => {}); expect(api.cancel).toHaveBeenCalledOnce(); expect(screen.getByRole('textbox')).toBeDisabled()
  }
})
it('retries a failed quote before permitting a cancellation', async () => {
  api.cancellationQuote.mockRejectedValueOnce(new Error('offline')); render(<CancelOrderDialog
    orderId="order"
    onClose={vi.fn()}
    onCancelled={vi.fn()}
  />)
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('common.tryAgain') })); await screen.findByRole('textbox'); expect(api.cancellationQuote).toHaveBeenCalledTimes(2)
})
it.each([20000, 25000])('hands cancellation fee %s to payment and auto-starts only an unchanged quote', async amount => {
  api.cancel.mockResolvedValue({ id: 'order', cancellationFeeOutstanding: amount }); const cb = await mount({ payImmediately: true }); submit()
  const handoff = await screen.findByRole('button', { name: `Payment handoff ${amount === 20000}` }); expect(cb.onCancelled).not.toHaveBeenCalled(); fireEvent.click(handoff); expect(cb.onCancelled).toHaveBeenCalledOnce()
})
it('keeps close and submit locked while cancellation is pending', async () => {
  let resolve; api.cancel.mockImplementation(() => new Promise(done => {
    resolve = done
  })); const cb = await mount(); submit(); await waitFor(() => expect(api.cancel).toHaveBeenCalledOnce())
  expect(document.querySelector('form button[type="button"]')).toBeDisabled(); fireEvent.submit(document.querySelector('form')); await act(async () => resolve({ id: 'order' })); expect(api.cancel).toHaveBeenCalledOnce(); expect(cb.onCancelled).toHaveBeenCalledOnce()
})
