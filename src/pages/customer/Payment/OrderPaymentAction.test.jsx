import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { customerPaymentApi } from '~/apis/customer/customerPaymentApi'
import { OrderRealtimeContext } from '~/hooks/useOrderRealtime'
import { createOrderRealtimeStore } from '~/utils/orders/orderRealtime'
import { formatCurrency } from '~/utils/format/formats'
import OrderPaymentAction from './OrderPaymentAction'
import { customerReceiptApi } from '~/apis/customer/customerReceiptApi'

vi.mock('~/apis/customer/customerPaymentApi', () => ({ customerPaymentApi: { getSummary: vi.fn() } }))
vi.mock('~/apis/customer/customerReceiptApi', () => ({ customerReceiptApi: { get: vi.fn() } }))
beforeEach(() => vi.resetAllMocks())

it.each([false, true])('shows the provisional order cost immediately, then refreshes after weighing (compact=%s)', async compact => {
  await i18n.changeLanguage('en')
  const order = { id: 'new-order', revision: 1, status: 1, totalAmount: 80000, discountAmount: 5600, finalAmount: 74400, weightSurchargeAmount: 0 }
  customerPaymentApi.getSummary.mockResolvedValue({ outstanding: 0, settled: false, obligations: [], quote: {} })
  const view = render(<OrderPaymentAction
    order={order}
    compact={compact}
  />)
  expect(await screen.findByText('Estimated total')).toBeVisible()
  expect(screen.getByText(formatCurrency(74400))).toBeVisible()
  expect(screen.queryByText('Total outstanding', { exact: true })).not.toBeInTheDocument()
  expect(screen.queryByText(/^Paid:/)).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Pay now' })).not.toBeInTheDocument()
  const weighed = { ...order, revision: 2, status: 8, totalAmount: 100000, discountAmount: 7000, finalAmount: 93000 }
  customerPaymentApi.getSummary.mockResolvedValue({ outstanding: 93000, settled: false, obligations: [{ purpose: 1, due: 93000, paid: 0, outstanding: 93000 }], quote: {} })
  view.rerender(<OrderPaymentAction
    order={weighed}
    compact={compact}
  />)
  expect(await screen.findByText('Total outstanding')).toBeVisible()
  expect(screen.queryByText('Estimated total')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Pay now', exact: true })).toBeEnabled()
  expect(screen.getByText(formatCurrency(93000))).toBeVisible()
  if (!compact) {
    expect(screen.getByText('Discount', { exact: true }).closest('div')).toHaveTextContent(formatCurrency(7000))
  }
  expect(customerReceiptApi.get).not.toHaveBeenCalled()
})

it.each([
  { status: 99, paymentStatus: 1 },
  { status: 12, paymentStatus: 2 },
  { status: 99, paymentStatus: 3 },
  { status: 8, actualsConfirmedAt: '2026-12-05T08:00:00Z' }
])('does not restore an estimate for a settled, cancelled or confirmed order: %j', async fields => {
  await i18n.changeLanguage('en')
  customerPaymentApi.getSummary.mockResolvedValue({ outstanding: 0, settled: fields.paymentStatus === 2, obligations: [], quote: {} })
  render(<OrderPaymentAction
    order={{ id: 'not-provisional', totalAmount: 80000, discountAmount: 5600, finalAmount: 74400, ...fields }}
    compact
  />)
  expect(await screen.findByText('Total outstanding')).toBeVisible()
  expect(screen.getByText(formatCurrency(0))).toBeVisible()
  expect(screen.queryByText('Estimated total')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Pay now' })).not.toBeInTheDocument()
})

it.each([true, false])('shows active reward points and net outstanding on compact=%s', async compact => {
  await i18n.changeLanguage('en')
  customerPaymentApi.getSummary.mockResolvedValue({
    outstanding: 240000, settled: false,
    obligations: [{ purpose: 1, due: 240000, paid: 0, outstanding: 240000 }],
    quote: { activeSession: { purpose: 4, paymentMethod: 2, amount: 239200, pointsToRedeem: 800, canContinue: false } }
  })
  render(<OrderPaymentAction
    order={{ id: 'order-points', revision: 1 }}
    compact={compact}
  />)
  expect(await screen.findByText(formatCurrency(239200))).toBeVisible()
  if (compact) {
    expect(screen.queryByText(/Reward points used/)).not.toBeInTheDocument()
  } else {
    expect(screen.getByText(/Reward points used \(800 points\)/)).toBeVisible()
  }
  expect(screen.getByRole('button', { name: 'Pay now', exact: true })).toBeEnabled()
})

it('retains the amount and actions during background resync and applies the fresh server amount', async () => {
  await i18n.changeLanguage('en')
  const store = createOrderRealtimeStore()
  let finish
  customerPaymentApi.getSummary.mockResolvedValueOnce({ outstanding: 185000, quote: {} })
    .mockImplementationOnce(() => new Promise(resolve => {
      finish = resolve
    }))
  const view = render(<OrderRealtimeContext.Provider value={store}>
    <OrderPaymentAction
      order={{ id: 'order-1', revision: 1 }}
      compact
      secondaryAction={<button type="button">Details</button>}
    />
  </OrderRealtimeContext.Provider>)
  const amount = await screen.findByText(formatCurrency(185000))
  const pay = screen.getByRole('button', { name: i18n.t('customer.orders.pay'), exact: true })
  const details = screen.getByRole('button', { name: 'Details' })
  act(() => store.revalidate())
  await waitFor(() => expect(customerPaymentApi.getSummary).toHaveBeenCalledTimes(2))
  expect(screen.getByText(formatCurrency(185000))).toBe(amount)
  expect(screen.getByRole('button', { name: i18n.t('customer.orders.pay'), exact: true })).toBe(pay)
  expect(pay).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Details' })).toBe(details)
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  await act(async () => finish({ outstanding: 180000, quote: {} }))
  expect(await screen.findByText(formatCurrency(180000))).toBe(amount)
  expect(screen.queryByText(formatCurrency(185000))).not.toBeInTheDocument()
  view.unmount()
  store.dispose()
})
