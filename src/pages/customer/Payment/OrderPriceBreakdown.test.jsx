import { render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import i18n from '~/i18n'
import { formatCurrency } from '~/utils/format/formats'
import { OrderPriceBreakdownContent } from './OrderPriceBreakdown'

beforeEach(async () => {
  await i18n.changeLanguage('en')
})
const order = { paymentStatus: 1, totalAmount: 80000, discountAmount: 5600, weightSurchargeAmount: 0, finalAmount: 74400 }
const summary = patch => ({ outstanding: 0, settled: false, obligations: [], quote: {}, ...patch })
const amount = label => screen.getByText(label, { exact: true }).closest('div').querySelector('dd')

it('shows the customer order estimate before any amount is payable, without needing staff data', () => {
  render(<OrderPriceBreakdownContent
    order={order}
    paymentSnapshot={summary()}
  />)
  expect(amount('Service price')).toHaveTextContent(formatCurrency(80000))
  expect(amount('Discount')).toHaveTextContent(`−${formatCurrency(5600)}`)
  expect(amount('Estimated total')).toHaveTextContent(formatCurrency(74400))
  expect(screen.getByText(/Estimated amount; subject to change/)).toBeVisible()
  expect(screen.queryByText('Reward points applied')).not.toBeInTheDocument()
  expect(screen.queryByText('Weight surcharge')).not.toBeInTheDocument()
})

it('uses confirmed customer prices, surcharges and points from a continuable service session', () => {
  render(<OrderPriceBreakdownContent
    order={{ ...order, totalAmount: 120000, discountAmount: 8400, weightSurchargeAmount: 20000, finalAmount: 131600, actualsConfirmedAt: '2026-12-05T08:00:00Z' }}
    paymentSnapshot={summary({ outstanding: 131600, obligations: [{ purpose: 1, due: 131600, outstanding: 131600 }], quote: { activeSession: { purpose: 4, paymentMethod: 2, amount: 130800, pointsToRedeem: 800, canContinue: true } } })}
  />)
  expect(amount('Service price')).toHaveTextContent(formatCurrency(120000))
  expect(amount('Weight surcharge')).toHaveTextContent(formatCurrency(20000))
  expect(amount('Reward points applied')).toHaveTextContent(`−${formatCurrency(800)}`)
  expect(amount('Total outstanding')).toHaveTextContent(formatCurrency(130800))
  expect(screen.queryByText(/Estimated amount; subject to change/)).not.toBeInTheDocument()
})

it('gets paid points from the customer receipt instead of assuming they are cash or available balance', () => {
  render(<OrderPriceBreakdownContent
    order={{ ...order, paymentStatus: 2 }}
    paymentSnapshot={summary({ settled: true })}
    receipt={{ redeemedPoints: 800 }}
  />)
  expect(amount('Reward points applied')).toHaveTextContent(`−${formatCurrency(800)}`)
  expect(amount('Total outstanding')).toHaveTextContent(formatCurrency(73600))
})

it('does not invent a total or zero-point discount while a session needs reconciliation', () => {
  render(<OrderPriceBreakdownContent
    order={{ ...order, discountAmount: 0 }}
    paymentSnapshot={summary({ requiresReconciliation: true })}
  />)
  expect(screen.queryByText('Discount', { exact: true })).not.toBeInTheDocument()
  expect(within(amount('Estimated total')).getByText(i18n.t('orderPaymentOverview.unknown'))).toBeVisible()
  expect(screen.getByText(/awaiting confirmation/)).toBeVisible()
})
