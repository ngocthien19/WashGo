import { render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import i18n from '~/i18n'
import { formatCurrency } from '~/utils/format/formats'
import { merchantFinanceFixture, paymentOverviewFixture } from '~/test/fixtures/paymentOverview'
import OrderCommission from './OrderCommission'
import { OrderPaymentOverviewContent } from './OrderPaymentOverview'

beforeEach(() => i18n.changeLanguage('en'))
const amount = label => screen.getByText(label, { exact: true }).parentElement
it('uses the locked whole-order basis and recorded payout including shop storage', () => {
  render(<OrderCommission finance={merchantFinanceFixture()} />)
  expect(amount('Commission basis')).toHaveTextContent(formatCurrency(545000))
  expect(amount('Value after commission')).toHaveTextContent(formatCurrency(436000))
  expect(amount('Merchant share')).toHaveTextContent(formatCurrency(436000))
  expect(amount('Recorded Merchant share')).toHaveTextContent(formatCurrency(400000))
})
it('keeps the paid service snapshot while showing later storage allocations separately', () => {
  const finance = merchantFinanceFixture({ commission: 15200, payout: 60800, commissionSnapshot: { status: 'Locked', base: 56000, rate: 20, commission: 11200, afterCommission: 44800, lockedAt: null }, storageShare: { grossQuoted: 20000, merchantQuoted: 16000, grossCollected: 20000, platformCommissionCollected: 4000, merchantCollected: 16000, merchantSettled: 0 } })
  render(<OrderCommission finance={finance} />)
  expect(amount('Commission basis')).toHaveTextContent(formatCurrency(56000))
  expect(amount('Merchant share')).toHaveTextContent(formatCurrency(60800))
  expect(amount('Recorded Merchant share')).toHaveTextContent(formatCurrency(16000))
})
it.each(['Provisional', 'Legacy'])('labels %s without substituting an old service-based commission', status => {
  render(<OrderCommission finance={merchantFinanceFixture({ commissionSnapshot: { status, base: null, rate: null, commission: null, afterCommission: null, lockedAt: null } })} />)
  expect(amount('Commission basis')).toHaveTextContent('\u2014')
  expect(screen.getByText(status === 'Legacy' ? 'Legacy data \u2014 commission basis needs review' : 'Provisional \u2014 not locked')).toBeVisible()
})
it('renders cancellation shares separately and never invents a split for review-required history', () => {
  const finance = merchantFinanceFixture({ cancellationShare: { eligibility: 'RequiresReview', fee: 50000, paid: 10000, outstanding: 40000, rate: null, merchantQuoted: null, platformQuoted: null, platformCollected: null, merchantCollected: 0, merchantSettled: 0 } })
  render(<OrderCommission finance={finance} />)
  const section = screen.getByText('Cancellation fee allocation').parentElement
  expect(within(section).getByText('Insufficient evidence to determine the allocation; review required.')).toBeVisible()
  expect(within(section).getByText('Quoted Merchant share').parentElement).toHaveTextContent('\u2014')
})
it('hides customer balance and points in a prior Merchant ledger projection', () => {
  const value = paymentOverviewFixture('id')
  value.totals.dataStatus = 'MerchantLedgerOnly'
  render(<OrderPaymentOverviewContent value={value} />)
  expect(screen.getByText('Only financial entries recorded for your shop are available.')).toBeVisible()
  expect(screen.queryByText('Total outstanding')).not.toBeInTheDocument()
  expect(screen.queryByText(/Points used/)).not.toBeInTheDocument()
})

it.each(['Eligible', 'NotReceived', 'NotConfirmed'])('shows the BE cancellation split for %s without recalculating it', eligibility => {
  const eligible = eligibility === 'Eligible'
  render(<OrderCommission finance={merchantFinanceFixture({ cancellationShare: { eligibility, fee: 50000, paid: 50000, outstanding: 0, rate: eligible ? 20 : null, merchantQuoted: eligible ? 40000 : 0, platformQuoted: eligible ? 10000 : 50000, platformCollected: eligible ? 10000 : 50000, merchantCollected: eligible ? 40000 : 0, merchantSettled: 0 } })} />)
  const section = screen.getByText('Cancellation fee allocation').parentElement
  expect(within(section).getByText('Quoted Merchant share').parentElement).toHaveTextContent(formatCurrency(eligible ? 40000 : 0))
})
