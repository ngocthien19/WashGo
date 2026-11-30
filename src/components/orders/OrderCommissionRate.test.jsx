import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import OrderCommissionRate from './OrderCommissionRate'

it('prefers a locked financial rate and does not show an old configured rate for legacy snapshots', () => {
  const order = { commissionRateApplied: 25, commissionStatus: 'Locked', merchantFinance: { commissionSnapshot: { status: 'Locked', rate: 20 } } }
  const view = render(<span data-testid="rate">
    <OrderCommissionRate order={order} />
  </span>)
  expect(screen.getByTestId('rate')).toHaveTextContent('20%')
  order.merchantFinance.commissionSnapshot = { status: 'Legacy', rate: null }
  view.rerender(<span data-testid="rate">
    <OrderCommissionRate order={order} />
  </span>)
  expect(screen.getByTestId('rate')).toHaveTextContent('\u2014')
})
