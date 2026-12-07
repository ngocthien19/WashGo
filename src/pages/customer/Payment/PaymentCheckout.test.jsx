import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { customerPaymentApi } from '~/apis/customer/customerPaymentApi'
import { formatCurrency } from '~/utils/format/formats'
import PaymentCheckout from './PaymentCheckout'

vi.mock('react-redux', () => ({ useSelector: selector => selector({ auth: { user: { id: 'points-test' } } }) }))
vi.mock('~/apis/customer/customerPaymentApi', () => ({ customerPaymentApi: { getSummary: vi.fn(), checkout: vi.fn() } }))

const summary = points => ({
  orderId: 'order-1', outstanding: 185000, settled: false,
  obligations: [{ purpose: 1, due: 185000, paid: 0, outstanding: 185000 }],
  quote: { maximumPoints: 800, pointsToRedeem: points, cashAmount: 185000 - points, canCreate: true, quoteToken: `quote-${points}`, methods: [{ paymentMethod: 2, enabled: true }, { paymentMethod: 3, enabled: true }] }
})

beforeEach(async () => {
  vi.clearAllMocks()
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
