import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import i18n from '~/i18n'
import { formatCurrency } from '~/utils/format/formats'
import { paymentOverviewFixture } from '~/test/fixtures/paymentOverview'
import { orderPaymentOverviewApi } from '~/apis/orders/orderPaymentOverviewApi'
import OrderPaymentOverview, { OrderPaymentOverviewContent } from './OrderPaymentOverview'
import OrderPaymentBalance from './OrderPaymentBalance'

vi.mock('~/apis/orders/orderPaymentOverviewApi', async importOriginal => ({ ...await importOriginal(), orderPaymentOverviewApi: { get: vi.fn() } }))
const id = '10000000-0000-4000-8000-000000000001'
it('shows the staff estimate and discount before obligations are recorded without a false zero balance', async () => {
  await i18n.changeLanguage('en')
  const value = paymentOverviewFixture(id, { serviceValueBeforePoints: 74400, servicePricingState: 'Provisional', heldPointsApplicable: 0, points: { netRedeemed: 0 } })
  value.obligations = value.obligations.map(row => ({ ...row, applicability: 'NotYetPayable', due: 0, paid: 0, outstanding: 0 }))
  Object.assign(value.totals, { grossOutstanding: 0, cashOutstandingAfterPoints: 0, cashPaid: 0, cashTargetTotal: 0 })
  render(<OrderPaymentOverviewContent
    order={{ status: 1, totalAmount: 80000, discountAmount: 5600, finalAmount: 74400 }}
    value={value}
  />)
  expect(screen.getByText('Service price').closest('div')).toHaveTextContent(formatCurrency(80000))
  expect(screen.getByText('Discount', { exact: true }).closest('div')).toHaveTextContent(formatCurrency(5600))
  expect(screen.getByText('Estimated total').closest('div')).toHaveTextContent(formatCurrency(74400))
  expect(screen.queryByText('Reward points applied')).not.toBeInTheDocument()
  expect(screen.queryByText('Storage fee', { exact: true })).not.toBeInTheDocument()
  expect(screen.queryByText('Total outstanding')).not.toBeInTheDocument()
  expect(screen.getByText(/Estimated amount; subject to change/)).toBeVisible()
})

it('keeps confirmed staff balances and net points beside the shared order price breakdown', () => {
  const value = paymentOverviewFixture(id)
  render(<OrderPaymentOverviewContent
    order={{ status: 8, totalAmount: 250000, discountAmount: 10000, finalAmount: 240000 }}
    value={value}
  />)
  expect(screen.getByText('Discount', { exact: true }).closest('div')).toHaveTextContent(formatCurrency(10000))
  expect(screen.getByText('Reward points applied').closest('div')).toHaveTextContent(formatCurrency(800))
  expect(screen.queryByText('Service total after discounts and points')).not.toBeInTheDocument()
  expect(screen.getByText('Total outstanding').parentElement).toHaveTextContent(formatCurrency(239200))
})

it.each([0, 100000])('shows the complete storage charge with %s already paid without adding it twice to the balance', paid => {
  const value = paymentOverviewFixture(id)
  Object.assign(value.obligations[1], { applicability: 'Recorded', due: 400000, paid, outstanding: 400000 - paid })
  Object.assign(value.totals, { grossOutstanding: 640000 - paid, cashOutstandingAfterPoints: 639200 - paid, cashPaid: paid, cashTargetTotal: 639200 })
  render(<OrderPaymentOverviewContent
    order={{ status: 13, totalAmount: 250000, discountAmount: 10000, finalAmount: 240000 }}
    value={value}
  />)
  expect(screen.getByText('Storage fee', { exact: true }).closest('div')).toHaveTextContent(formatCurrency(400000))
  expect(screen.queryByText('Total after discounts and points')).not.toBeInTheDocument()
  expect(screen.getAllByText('Total outstanding')).toHaveLength(1)
  expect(screen.getByText('Total outstanding').parentElement).toHaveTextContent(formatCurrency(639200 - paid))
})
it('keeps the payment panel and retry inside it when the overview is unavailable', async () => {
  await i18n.changeLanguage('en')
  orderPaymentOverviewApi.get.mockRejectedValueOnce(new Error('Temporary failure')).mockResolvedValue(paymentOverviewFixture(id))
  render(<OrderPaymentOverview order={{ id, revision: 1 }}>
    {(value, feedback) => (
      <section aria-label="Payment summary">
        <h2>Payment summary</h2>
        {value ? <OrderPaymentOverviewContent value={value} /> : feedback}
      </section>
    )}
  </OrderPaymentOverview>)
  const heading = screen.getByRole('heading', { name: 'Payment summary', exact: true })
  expect(heading).toBeVisible()
  const alert = await screen.findByRole('alert')
  expect(heading.parentElement).toContainElement(alert)
  fireEvent.click(screen.getByRole('button', { name: 'Try again', exact: true }))
  expect(await screen.findByText('Points used (800 points)')).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Payment summary', exact: true })).toBe(heading)
})
beforeEach(async () => {
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
})
it('shows held points and the same net cash target as the server without marking them paid', () => {
  render(<OrderPaymentOverviewContent value={paymentOverviewFixture(id)} />)
  expect(screen.getByText('Points used (800 points)')).toBeVisible()
  expect(screen.getByText('Total outstanding').parentElement).toHaveTextContent(formatCurrency(239200))
  expect(screen.getByText(/Paid:/)).toHaveTextContent(`${formatCurrency(0)} / ${formatCurrency(239200)}`)
  expect(screen.queryByText('All current charges are settled.')).not.toBeInTheDocument()
})
it('keeps fees outside the session in the server total rather than using the session cash amount', () => {
  const value = paymentOverviewFixture(id)
  value.obligations[1] = { ...value.obligations[1], applicability: 'Recorded', due: 400000, outstanding: 400000 }
  Object.assign(value.totals, { grossOutstanding: 640000, cashOutstandingAfterPoints: 639200, cashTargetTotal: 639200 })
  render(<OrderPaymentOverviewContent value={value} />)
  expect(screen.getByText('Total outstanding').parentElement).toHaveTextContent(formatCurrency(639200))
  expect(screen.queryByText('Overdue/storage fees')).not.toBeInTheDocument()
})
it('retains held points but uses the gross amount when the BE says held points are not applicable', () => {
  const value = paymentOverviewFixture(id, { heldPointsApplicable: 0 })
  Object.assign(value.totals, { dataStatus: 'Partial', cashOutstandingAfterPoints: 240000, cashTargetTotal: 240000 })
  render(<OrderPaymentOverviewContent value={value} />)
  expect(screen.queryByText('Points used (800 points)')).not.toBeInTheDocument()
  expect(screen.getByText('Total outstanding').parentElement).toHaveTextContent(formatCurrency(240000))
  expect(screen.getByText('Points used (0 points)')).toBeVisible()
})
it('shows review and null cash values without treating them as zero on list and detail balances', () => {
  const value = paymentOverviewFixture(id).totals
  Object.assign(value, { dataStatus: 'RequiresReview', cashOutstandingAfterPoints: null, cashPaid: null, cashTargetTotal: null })
  render(<OrderPaymentBalance
    totals={value}
    compact
  />)
  expect(screen.getAllByText(/Not confirmed/).length).toBeGreaterThan(0)
  expect(screen.queryByText(formatCurrency(0))).not.toBeInTheDocument()
  expect(screen.getByText(/Payment requires reconciliation/)).toBeVisible()
})
it('uses net redeemed points after returns and keeps the summary to three rows', () => {
  const value = paymentOverviewFixture(id, { points: { held: 0, redeemed: 800, pendingReturn: 100, returned: 200, rewardsReversed: 10, netRedeemed: 600 }, heldPointsApplicable: 0, obligationSettled: true })
  Object.assign(value.totals, { grossOutstanding: 0, cashOutstandingAfterPoints: 0, cashPaid: 239200, cashTargetTotal: 239200 })
  render(<OrderPaymentOverviewContent value={value} />)
  expect(screen.getByText('Points used (600 points)')).toBeVisible()
  expect(screen.getByText('Total outstanding').parentElement).toHaveTextContent(formatCurrency(0))
  expect(screen.getByText(/Paid:/)).toHaveTextContent(`${formatCurrency(239200)} / ${formatCurrency(239200)}`)
  expect(document.querySelector('details')).toBeNull()
  expect(screen.getAllByRole('term')).toHaveLength(2)
})
it('retries only the overview and refreshes payment data even when the parent order revision is unchanged', async () => {
  orderPaymentOverviewApi.get.mockRejectedValueOnce(new Error('Temporary failure')).mockResolvedValue(paymentOverviewFixture(id))
  const { rerender } = render(<OrderPaymentOverview order={{ id, revision: 1 }} />)
  expect(await screen.findByRole('alert')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('Points used (800 points)')).toBeVisible()
  const next = paymentOverviewFixture(id)
  Object.assign(next.totals, { cashOutstandingAfterPoints: 240000, cashTargetTotal: 240000 })
  orderPaymentOverviewApi.get.mockResolvedValue(next)
  rerender(<OrderPaymentOverview order={{ id, revision: 1 }} />)
  await waitFor(() => expect(screen.getByText('Total outstanding').parentElement).toHaveTextContent(formatCurrency(240000)))
  expect(orderPaymentOverviewApi.get).toHaveBeenCalledTimes(3)
})
