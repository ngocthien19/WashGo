import { render, screen, fireEvent } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { customerReceiptApi } from '~/apis/customer/customerReceiptApi'
import { formatCurrency } from '~/utils/format/formats'
import PaymentResultSummary from './PaymentResultSummary'

vi.mock('~/apis/customer/customerReceiptApi', () => ({ customerReceiptApi: { get: vi.fn() } }))
const receipt = { servicesAmount: 160000, weightSurchargeAmount: 10000, discountAmount: 20000, laundryAmount: 149200, redeemedPoints: 800 }
const result = { orderId: 'order-1', summary: { outstanding: 0, obligations: [{ purpose: 1, due: 150000, paid: 150000, outstanding: 0 }, { purpose: 2, due: 100000, paid: 100000, outstanding: 0 }] } }
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
})
it('shows each confirmed charge and adjustment once while retaining the server balance', async () => {
  customerReceiptApi.get.mockResolvedValue(receipt)
  render(<PaymentResultSummary result={result} />)
  await screen.findByText('Service price')
  for (const [label, amount] of [['Service price', 160000], ['Weight surcharge', 10000], ['Discount', 20000], ['Reward points applied', 800]]) {
    expect(screen.getByText(label, { exact: true }).closest('div')).toHaveTextContent(formatCurrency(amount))
  }
  expect(screen.queryByText('Service amount', { exact: true })).not.toBeInTheDocument()
  expect(screen.queryByText('Service total after discounts and points')).not.toBeInTheDocument()
  expect(screen.getAllByText('Total outstanding')).toHaveLength(1)
  expect(screen.getByText('Overdue/storage fees', { exact: true }).closest('div')).toHaveTextContent(formatCurrency(100000))
  expect(screen.getByText('Total outstanding').closest('div')).toHaveTextContent(formatCurrency(0))
  expect(screen.getByText(/^Paid:/)).toHaveTextContent(`${formatCurrency(249200)} / ${formatCurrency(249200)}`)
})
it('shows zero discount and points explicitly and retries failed details without losing the paid balance', async () => {
  customerReceiptApi.get.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValue({ ...receipt, discountAmount: 0, redeemedPoints: 0 })
  render(<PaymentResultSummary result={result} />)
  await screen.findByRole('alert')
  expect(screen.getByText('Total outstanding')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Try again', exact: true }))
  expect((await screen.findByText('Discount', { exact: true })).closest('div')).toHaveTextContent(formatCurrency(0))
  expect(screen.getByText('Reward points applied').closest('div')).toHaveTextContent(formatCurrency(0))
})
