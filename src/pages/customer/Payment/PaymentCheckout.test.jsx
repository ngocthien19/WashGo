import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { customerPaymentApi } from '~/apis/customer/customerPaymentApi'
import { formatCurrency } from '~/utils/format/formats'
import { useOrderChangedSinceOpen } from '~/hooks/useOrderRealtime'
import PaymentCheckout from './PaymentCheckout'

vi.mock('react-redux', () => ({ useSelector: selector => selector({ auth: { user: { id: 'points-test' } } }) }))
vi.mock('~/hooks/useOrderRealtime', () => ({ useOrderChangedSinceOpen: vi.fn() }))
vi.mock('~/apis/customer/customerPaymentApi', () => ({ customerPaymentApi: { getSummary: vi.fn(), checkout: vi.fn(), verifySession: vi.fn() } }))

const summary = points => ({
  orderId: 'order-1', outstanding: 185000, settled: false,
  obligations: [{ purpose: 1, due: 185000, paid: 0, outstanding: 185000 }],
  quote: { maximumPoints: 800, pointsToRedeem: points, cashAmount: 185000 - points, canCreate: true, quoteToken: `quote-${points}`, methods: [{ paymentMethod: 2, enabled: true }, { paymentMethod: 3, enabled: true }] }
})

beforeEach(async () => {
  vi.clearAllMocks()
  useOrderChangedSinceOpen.mockReturnValue(false)
  await i18n.changeLanguage('en')
})

it('defaults to VNPay instead of an old MoMo choice and cannot select MoMo', async () => {
  const user = userEvent.setup()
  customerPaymentApi.getSummary.mockResolvedValue(summary(0))
  render(<PaymentCheckout
    order={{ id: 'order-1' }}
    initialMethod={3}
    pendingRequests={{ current: new Set() }}
  />)
  const momo = await screen.findByRole('radio', { name: 'MoMo' })
  expect(momo).toBeDisabled()
  await user.click(momo)
  expect(screen.getByRole('radio', { name: 'VNPay' })).toBeChecked()
  await user.hover(momo.closest('label'))
  expect(await screen.findByRole('tooltip')).toHaveTextContent('MoMo is temporarily unavailable')
  expect(customerPaymentApi.checkout).not.toHaveBeenCalled()
})

it('does not resume an existing MoMo session or silently switch its gateway', async () => {
  const value = summary(0)
  value.quote.activeSession = { paymentMethod: 3, canContinue: true, purpose: 4, amount: 185000, pointsToRedeem: 0 }
  customerPaymentApi.getSummary.mockResolvedValue(value)
  render(<PaymentCheckout
    order={{ id: 'order-1' }}
    pendingRequests={{ current: new Set() }}
  />)
  const pay = await screen.findByRole('button', { name: /^Continue/ })
  expect(pay).toBeDisabled()
  expect(screen.getByRole('status')).toHaveTextContent('MoMo is temporarily unavailable')
  await userEvent.setup().click(pay)
  expect(customerPaymentApi.checkout).not.toHaveBeenCalled()
})

it('keeps the payment form mounted while applying and removing points and blocks stale checkout', async () => {
  const user = userEvent.setup()
  const refresh = vi.fn()
  let resolveQuote
  customerPaymentApi.getSummary.mockResolvedValueOnce(summary(0))
    .mockImplementation(() => new Promise(resolve => {
      resolveQuote = resolve
    }))
  render(<PaymentCheckout
    order={{ id: 'order-1', orderCode: 'WG-1' }}
    pendingRequests={{ current: new Set() }}
    refresh={refresh}
  />)
  const toggle = await screen.findByRole('checkbox', { name: /Use reward points/ })
  const method = screen.getByRole('radio', { name: 'VNPay' })
  await user.click(method)
  for (const points of [800, 0]) {
    await user.click(toggle)
    await waitFor(() => expect(customerPaymentApi.getSummary).toHaveBeenLastCalledWith('order-1', points, expect.any(AbortSignal)))
    expect(screen.getByRole('checkbox')).toBe(toggle)
    expect(screen.getByRole('radio', { name: 'VNPay' })).toBe(method)
    expect(method).toBeChecked()
    expect(toggle.checked).toBe(points > 0)
    const pay = screen.getByRole('button', { name: /^Pay / })
    expect(pay).toBeDisabled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    await user.click(pay)
    expect(customerPaymentApi.checkout).not.toHaveBeenCalled()
    await act(async () => resolveQuote(summary(points)))
    await waitFor(() => expect(toggle).toBeEnabled())
    expect(screen.getByRole('button', { name: /^Pay / })).toHaveTextContent(formatCurrency(185000 - points))
    const total = screen.getByText('Total outstanding', { exact: true }).closest('div')
    expect(total).toHaveTextContent(formatCurrency(185000 - points))
    if (points > 0) {
      const redeemed = screen.getByText(`Reward points used (${points.toLocaleString('en-US')} points)`).closest('div')
      expect(redeemed).toHaveTextContent(`−${formatCurrency(points)}`)
    } else {
      expect(screen.queryByText(/Reward points used/)).not.toBeInTheDocument()
    }
  }
  customerPaymentApi.getSummary.mockRejectedValueOnce(new Error('customer.payment.invalidResponse'))
  await user.click(toggle)
  expect(await screen.findByRole('alert')).toBeVisible()
  expect(screen.getByRole('button', { name: /^Pay / })).toBeDisabled()
  expect(customerPaymentApi.checkout).not.toHaveBeenCalled()
  expect(refresh).not.toHaveBeenCalled()
})

it('itemizes service, surcharge and discount while hiding zero charges and unavailable points', async () => {
  const value = summary(0)
  value.quote.maximumPoints = 0
  value.obligations.push({ purpose: 2, due: 0, paid: 0, outstanding: 0 })
  customerPaymentApi.getSummary.mockResolvedValue(value)
  render(<PaymentCheckout
    order={{ id: 'order-1', orderCode: 'WG-1', status: 8, totalAmount: 200000, weightSurchargeAmount: 5000, discountAmount: 20000, finalAmount: 185000 }}
    pendingRequests={{ current: new Set() }}
  />)
  await screen.findByText('Service price', { exact: true })
  for (const [label, amount] of [['Service price', 200000], ['Weight surcharge', 5000], ['Discount', 20000]]) {
    expect(screen.getByText(label, { exact: true }).closest('div')).toHaveTextContent(formatCurrency(amount))
  }
  expect(screen.queryByText('Service amount', { exact: true })).not.toBeInTheDocument()
  expect(screen.queryByText('Overdue/storage fees', { exact: true })).not.toBeInTheDocument()
  expect(screen.queryByText(/Reward points used/)).not.toBeInTheDocument()
  expect(screen.queryByRole('checkbox', { name: /Use reward points/ })).not.toBeInTheDocument()
  expect(screen.getAllByText('Total outstanding')).toHaveLength(1)
  expect(screen.getByRole('button', { name: /^Pay / })).toHaveTextContent(formatCurrency(185000))
})

it.each([true, false])('shows existing session amounts when canContinue is %s', async canContinue => {
  const value = summary(0)
  value.quote.activeSession = { orderId: 'order-1', purpose: 4, paymentMethod: 2, amount: 184200, pointsToRedeem: 800, canContinue }
  customerPaymentApi.getSummary.mockResolvedValue(value)
  render(<PaymentCheckout
    order={{ id: 'order-1', orderCode: 'WG-1' }}
    pendingRequests={{ current: new Set() }}
  />)
  const total = (await screen.findByText('Total outstanding', { exact: true })).closest('div')
  expect(total).toHaveTextContent(formatCurrency(184200))
  expect(screen.getByText('Reward points used (800 points)').closest('div')).toHaveTextContent(`−${formatCurrency(800)}`)
  const pay = screen.getByRole('button', { name: canContinue ? /^Continue/ : /^Pay / })
  expect(pay).toHaveTextContent(formatCurrency(184200))
  if (!canContinue) {
    expect(pay).toBeDisabled()
    await userEvent.setup().click(pay)
    expect(customerPaymentApi.checkout).not.toHaveBeenCalled()
  }
})

const heldSummary = overrides => {
  const value = summary(0)
  value.quote = {
    ...value.quote, canCreate: false, methods: value.quote.methods.map(row => ({ ...row, enabled: false })),
    activeSession: { orderId: 'order-1', sessionId: 'session-1', purpose: 4, paymentMethod: 2, amount: 185000, pointsToRedeem: 0, canContinue: false, canVerify: true, requiresReconciliation: false, reasonCode: 'PaymentExpiredRequiresVerification', ...overrides }
  }
  return value
}
const checkingSummary = () => heldSummary({ canVerify: false, reasonCode: 'PaymentVerificationInProgress', verificationState: 'Verifying', retryAfterSeconds: 3 })
const renderCheckout = (pending = new Set()) => render(<PaymentCheckout
  order={{ id: 'order-1', orderCode: 'WG-1' }}
  pendingRequests={{ current: pending }}
/>)

it('checks an expired session once and reopens payment when the server releases it', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const pending = new Set(['order-1'])
    customerPaymentApi.verifySession.mockResolvedValue({ state: 'Queued' })
    customerPaymentApi.getSummary.mockResolvedValueOnce(heldSummary()).mockResolvedValueOnce(checkingSummary()).mockResolvedValue(summary(0))
    customerPaymentApi.checkout.mockReturnValue(new Promise(() => {}))
    renderCheckout(pending)
    expect(await screen.findByText(/previous payment session has expired/)).toBeVisible()
    await waitFor(() => expect(customerPaymentApi.verifySession).toHaveBeenCalledExactlyOnceWith('order-1', 4, expect.any(String)))
    expect(screen.getByRole('button', { name: /^Pay / })).toBeDisabled()
    await waitFor(() => expect(customerPaymentApi.getSummary).toHaveBeenCalledTimes(2))
    await act(async () => vi.advanceTimersByTimeAsync(3000))
    expect(await screen.findByText(/previous payment session is closed/)).toBeVisible()
    expect(pending.size).toBe(0)
    expect(customerPaymentApi.verifySession).toHaveBeenCalledOnce()
    expect(customerPaymentApi.checkout).not.toHaveBeenCalled()
    const pay = screen.getByRole('button', { name: /^Pay / })
    await waitFor(() => expect(pay).toBeEnabled())
    await user.click(pay)
    expect(customerPaymentApi.checkout).toHaveBeenCalledExactlyOnceWith('order-1', 2, 0, 'quote-0')
  } finally {
    vi.useRealTimers()
  }
})

it.each([['rejected', () => Promise.reject(new Error('offline'))], ['unresolved', () => Promise.resolve({ state: 'NeedsReview' })]])('offers a manual check when the request is %s, without looping', async (_, answer) => {
  const user = userEvent.setup()
  customerPaymentApi.verifySession.mockImplementation(answer)
  customerPaymentApi.getSummary.mockImplementation(async () => heldSummary({ verificationState: 'NeedsReview' }))
  renderCheckout()
  const again = await screen.findByRole('button', { name: 'Check again' })
  expect(customerPaymentApi.verifySession).toHaveBeenCalledOnce()
  expect(screen.getByRole('button', { name: /^Pay / })).toBeDisabled()
  await user.click(again)
  await waitFor(() => expect(customerPaymentApi.verifySession).toHaveBeenCalledTimes(2))
  expect(customerPaymentApi.checkout).not.toHaveBeenCalled()
})

it.each([
  ['usable', { canContinue: true, reasonCode: 'PaymentSessionReady' }],
  ['under reconciliation', { requiresReconciliation: true, canVerify: false, reasonCode: 'PaymentRequiresReview' }],
  ['still being created', { canVerify: false, reasonCode: 'PaymentInitializing' }]
])('does not check a session that is %s', async (_, overrides) => {
  customerPaymentApi.getSummary.mockResolvedValue(heldSummary(overrides))
  renderCheckout()
  await screen.findByText('Total outstanding', { exact: true })
  expect(customerPaymentApi.verifySession).not.toHaveBeenCalled()
  expect(screen.queryByText(/previous payment session/)).not.toBeInTheDocument()
})

it('stops waiting when a running check ends without a result', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    customerPaymentApi.verifySession.mockResolvedValue({ state: 'Queued' })
    customerPaymentApi.getSummary.mockResolvedValueOnce(heldSummary()).mockResolvedValueOnce(checkingSummary())
      .mockResolvedValue(heldSummary({ reasonCode: 'PaymentVerificationRequired', verificationState: 'NeedsReview' }))
    renderCheckout()
    await waitFor(() => expect(customerPaymentApi.getSummary).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('button', { name: 'Check again' })).not.toBeInTheDocument()
    await act(async () => vi.advanceTimersByTimeAsync(3000))
    expect(await screen.findByRole('button', { name: 'Check again' })).toBeVisible()
    expect(screen.queryByText(/previous payment session has expired/)).not.toBeInTheDocument()
    expect(customerPaymentApi.verifySession).toHaveBeenCalledOnce()
  } finally {
    vi.useRealTimers()
  }
})

it('reloads the order once after its own session check instead of asking for a review', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const refresh = vi.fn()
    useOrderChangedSinceOpen.mockReturnValue(true)
    customerPaymentApi.verifySession.mockResolvedValue({ state: 'Queued' })
    customerPaymentApi.getSummary.mockResolvedValueOnce(heldSummary()).mockResolvedValueOnce(checkingSummary()).mockResolvedValue(summary(0))
    render(<PaymentCheckout
      order={{ id: 'order-1', orderCode: 'WG-1' }}
      pendingRequests={{ current: new Set() }}
      refresh={refresh}
    />)
    await waitFor(() => expect(customerPaymentApi.getSummary).toHaveBeenCalledTimes(2))
    expect(await screen.findByText(/previous payment session has expired/)).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(refresh).not.toHaveBeenCalled()
    await act(async () => vi.advanceTimersByTimeAsync(3000))
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
  } finally {
    vi.useRealTimers()
  }
})

it('still asks for a review when the order changes without a session check', async () => {
  const refresh = vi.fn()
  useOrderChangedSinceOpen.mockReturnValue(true)
  customerPaymentApi.getSummary.mockResolvedValue(summary(0))
  render(<PaymentCheckout
    order={{ id: 'order-1', orderCode: 'WG-1' }}
    pendingRequests={{ current: new Set() }}
    refresh={refresh}
  />)
  expect(await screen.findByRole('alert')).toBeVisible()
  expect(screen.getByRole('button', { name: /^Pay / })).toBeDisabled()
  expect(refresh).not.toHaveBeenCalled()
})
