import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import i18n from '~/i18n'
import { customerPaymentApi as api } from '~/apis/customer/customerPaymentApi'
import { PAYMENT_RETURN_POLL } from '~/utils/config/constants'
import PaymentResultPage from './PaymentResultPage'
vi.mock('react-redux', () => ({ useSelector: fn => fn({ auth: { user: { id: 'customer' } } }) }))
vi.mock('~/apis/customer/customerPaymentApi', () => ({ customerPaymentApi: { getResult: vi.fn() } }))
vi.mock('~/apis/customer/customerReceiptApi', () => ({ customerReceiptApi: { get: vi.fn(async () => ({ servicesAmount: 80000, weightSurchargeAmount: 0, discountAmount: 0, laundryAmount: 80000, redeemedPoints: 3800 })) } }))
const orderId = '11111111-1111-4111-8111-111111111111'
const query = `orderId=${orderId}&purpose=1`
const result = (status, patch = {}) => ({ orderId, purpose: 1, orderCode: 'WG-RESULT', status, resultPage: { Succeeded: 'success', Cancelled: 'cancelled', Failed: 'failed' }[status] || null, amount: 76200, capabilities: { canViewOrder: true, canRetry: status !== 'Succeeded', canContinue: false }, ...patch })
const mount = (props = {}, search = query) => render(<MemoryRouter initialEntries={[`/payment/pending?${search}`]}>
  <Routes>
    <Route
      path="/payment/*"
      element={<PaymentResultPage {...props} />}
    />
    <Route
      path="/orders"
      element={<p>Order list destination</p>}
    />
    <Route
      path="/orders/:id"
      element={<p>Order detail destination</p>}
    />
  </Routes>
</MemoryRouter>)
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en')
})
afterEach(() => vi.useRealTimers())
it.each(['Succeeded', 'Failed', 'Cancelled'])('displays only the verified %s outcome and offers the corresponding links', async status => {
  api.getResult.mockResolvedValue(result(status)); mount()
  expect(await screen.findByRole('heading', { name: i18n.t(`paymentResult.status.${status}`) })).toBeInTheDocument()
  expect(screen.getByText('WG-RESULT')).toBeInTheDocument(); expect(screen.getByRole('button', { name: i18n.t('paymentResult.order'), exact: true })).toHaveAttribute('href', `/orders/${orderId}`)
  if (status === 'Succeeded') {
    expect(screen.queryByRole('button', { name: i18n.t('paymentResult.continue') })).not.toBeInTheDocument()
  } else {
    expect(screen.getByRole('button', { name: i18n.t('paymentResult.continue') })).toHaveAttribute('href', `/orders/${orderId}`)
  }
  // The title is set in an effect after the heading renders; wait for it instead of racing it on slow CI runners.
  await waitFor(() => expect(document.title).toContain(i18n.t(`paymentResult.status.${status}`)))
})
it('hides retry and order links when the server does not grant those capabilities', async () => {
  api.getResult.mockResolvedValue(result('Failed', { capabilities: {} })); mount(); await screen.findByRole('heading'); expect(screen.queryByRole('button', { name: i18n.t('paymentResult.order'), exact: true })).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: i18n.t('paymentResult.continue') })).not.toBeInTheDocument()
})
it('redirects an invalid return context to the order list without querying a payment', async () => {
  mount({}, 'orderId=invalid&purpose=1'); expect(await screen.findByText('Order list destination')).toBeInTheDocument(); expect(api.getResult).not.toHaveBeenCalled()
})
it('does not embed a result belonging to another order', () => {
  mount({ embedded: true, orderId: 'other' }); expect(api.getResult).not.toHaveBeenCalled(); expect(screen.queryByRole('heading')).not.toBeInTheDocument()
})
it('renders the matching embedded outcome', async () => {
  api.getResult.mockResolvedValue(result('Cancelled')); mount({ embedded: true, orderId }); expect(await screen.findByRole('heading', { name: i18n.t('paymentResult.status.Cancelled') })).toBeInTheDocument()
})
it('shows a read failure without inventing a final payment outcome', async () => {
  api.getResult.mockRejectedValue(new Error('common.somethingWentWrongPleaseTryAgain')); mount(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(screen.queryByRole('heading')).not.toBeInTheDocument()
})
it('returns a non-pending result without a dedicated page to its order detail', async () => {
  api.getResult.mockResolvedValue(result('RequiresReview')); mount(); expect(await screen.findByText('Order detail destination')).toBeInTheDocument()
})
it.each([-10, 10000, undefined])('bounds pending polling (%s) and stops after the configured read limit', async retryAfterSeconds => {
  vi.useFakeTimers(); api.getResult.mockResolvedValue(result('Pending', { retryAfterSeconds })); mount(); await act(async () => {})
  const delay = Number.isFinite(retryAfterSeconds) ? Math.max(2, Math.min(120, retryAfterSeconds)) : 3
  await act(() => vi.advanceTimersByTimeAsync(delay * 1000 * PAYMENT_RETURN_POLL.MAX_READS))
  expect(api.getResult).toHaveBeenCalledTimes(PAYMENT_RETURN_POLL.MAX_READS); expect(screen.getByRole('alert')).toHaveTextContent(i18n.t('combined.unavailable'))
})
it('aborts a pending result read when leaving the page', async () => {
  let complete; api.getResult.mockImplementation(() => new Promise(resolve => {
    complete = resolve
  })); const view = mount(); await act(async () => {}); const signal = api.getResult.mock.calls[0][1]; view.unmount(); await act(async () => complete(result('Succeeded'))); expect(signal.aborted).toBe(true); expect(screen.queryByRole('heading')).not.toBeInTheDocument()
})
