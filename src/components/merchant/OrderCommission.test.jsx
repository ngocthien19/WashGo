import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import i18n from '~/i18n'
import { formatCurrency } from '~/utils/format/formats'
import OrderCommission from './OrderCommission'
import { merchantFinanceFixture } from '~/test/fixtures/paymentOverview'

beforeEach(async () => {
  await i18n.changeLanguage('en')
})
it('never substitutes the current merchant rate for an unknown legacy order rate', () => {
  render(<OrderCommission finance={merchantFinanceFixture({ commission: null, payout: null, storageShare: null, commissionSnapshot: { status: 'Legacy', base: null, rate: null, commission: null, afterCommission: null } })} />)
  expect(screen.getByText('Legacy data \u2014 commission basis needs review')).toBeVisible()
  expect(screen.queryByText('25%')).not.toBeInTheDocument()
  expect(screen.queryByText(formatCurrency(100000))).not.toBeInTheDocument()
})
it('accepts a locked zero rate and keeps actual collections separate from the final-price estimate', () => {
  render(<OrderCommission finance={merchantFinanceFixture({ cashCollected: 60000, cashRefunded: 10000, commission: 0, payout: 50000, settlementStatus: 'Adjusted', storageShare: null, commissionSnapshot: { status: 'Locked', base: 100000, rate: 0, commission: 0, afterCommission: 100000 } })} />)
  expect(screen.getByText('0%')).toBeVisible()
  expect(screen.getByText(formatCurrency(50000))).toBeVisible()
  expect(screen.getByText('Adjusted for refunds')).toBeVisible()
  expect(screen.queryByText('Legacy data \u2014 commission basis needs review')).not.toBeInTheDocument()
})
it('displays amounts supplied by the server without recalculating them from the final price', () => {
  render(<OrderCommission finance={merchantFinanceFixture({ commission: 9000, payout: 36000, storageShare: null, commissionSnapshot: { status: 'Locked', base: 100000, rate: 20, commission: 20000, afterCommission: 80000 } })} />)
  expect(screen.getByText('20%')).toBeVisible()
  expect(screen.getByText(formatCurrency(20000))).toBeVisible()
  expect(screen.getByText(formatCurrency(80000))).toBeVisible()
  expect(screen.getByText('Merchant share').parentElement).toHaveTextContent(formatCurrency(36000))
})
