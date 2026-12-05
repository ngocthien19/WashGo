import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import i18n from '~/i18n'
import { formatCurrency } from '~/utils/format/formats'
import PaymentSummary from './PaymentSummary'

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

it.each([0, 3800, 80000])('excludes %s already redeemed points from both sides of the cash paid line', paidPoints => {
  render(<PaymentSummary
    summary={{ outstanding: 0, obligations: [{ purpose: 1, due: 80000, paid: 80000, outstanding: 0 }] }}
    paidPoints={paidPoints}
  />)
  expect(screen.getByText(/^Paid:/)).toHaveTextContent(`${formatCurrency(80000 - paidPoints)} / ${formatCurrency(80000 - paidPoints)}`)
  expect(screen.getByText('Total outstanding').closest('div').querySelector('dd')).toHaveTextContent(formatCurrency(0))
})

it('preserves cash storage payments and new fees when the service was paid with points', () => {
  render(<PaymentSummary
    summary={{ outstanding: 80000, obligations: [{ purpose: 1, due: 80000, paid: 80000, outstanding: 0 }, { purpose: 2, due: 100000, paid: 20000, outstanding: 80000 }] }}
    paidPoints={3800}
  />)
  expect(screen.getByText(/^Paid:/)).toHaveTextContent(`${formatCurrency(96200)} / ${formatCurrency(176200)}`)
  expect(screen.getByText('Total outstanding').closest('div').querySelector('dd')).toHaveTextContent(formatCurrency(80000))
})

it('does not claim gross credits are cash while redeemed points are unknown', () => {
  render(<PaymentSummary
    summary={{ outstanding: 0, obligations: [{ purpose: 1, due: 80000, paid: 80000, outstanding: 0 }] }}
    paidPoints={null}
  />)
  expect(screen.getByText(/^Paid:/)).not.toHaveTextContent(formatCurrency(80000))
  expect(screen.getByText(/^Paid:/)).toHaveTextContent('Not confirmed / Not confirmed')
})

it('keeps fees and paid progress when the service price is already shown in the order breakdown', () => {
  render(<PaymentSummary
    hideServiceLine
    hidePointsLine
    amounts={{ pointsToRedeem: 100, cashAmount: 44900 }}
    summary={{ outstanding: 45000, obligations: [{ purpose: 1, due: 80000, paid: 40000, outstanding: 40000 }, { purpose: 2, due: 5000, paid: 0, outstanding: 5000 }] }}
  />)
  expect(screen.queryByText('Service amount', { exact: true })).not.toBeInTheDocument()
  expect(screen.getByText('Total outstanding', { exact: true }).closest('div')).toHaveTextContent(formatCurrency(44900))
  expect(screen.getByText(/^Paid:/)).toHaveTextContent(`${formatCurrency(40000)} / ${formatCurrency(84900)}`)
  expect(screen.queryByText(/Reward points used/)).not.toBeInTheDocument()
  expect(screen.getByText(formatCurrency(5000))).toBeVisible()
})

it.each([false, true])('deducts points from paid progress with checkout=%s', checkout => {
  const summary = {
    outstanding: 240000,
    obligations: [{ purpose: 1, due: 240000, paid: 0, outstanding: 240000 }],
    quote: { cashAmount: 239200, pointsToRedeem: 800 }
  }
  const view = render(<PaymentSummary
    summary={summary}
    checkout={checkout}
    amounts={checkout ? undefined : summary.quote}
  />)
  expect(screen.getByText(/^Paid:/)).toHaveTextContent(`${formatCurrency(0)} / ${formatCurrency(239200)}`)
  expect(screen.getByText('Total outstanding', { exact: true }).closest('div').querySelector('dd')).toHaveTextContent(formatCurrency(239200))
  view.rerender(<PaymentSummary summary={summary} />)
  expect(screen.getByText(/^Paid:/)).toHaveTextContent(`${formatCurrency(0)} / ${formatCurrency(240000)}`)
})

it.each([0, 45000])('shows one aggregate paid line below the total when paid is %s', paid => {
  render(<PaymentSummary summary={{
    outstanding: 445000 - paid,
    obligations: [
      { purpose: 1, due: 45000, paid, outstanding: 45000 - paid },
      { purpose: 2, due: 400000, paid: 0, outstanding: 400000 }
    ]
  }}
  />)
  const line = screen.getByText(/^Paid:/)
  expect(line).toHaveTextContent(`${formatCurrency(paid)} / ${formatCurrency(445000)}`)
  const total = screen.getByText('Total outstanding', { exact: true }).closest('div')
  expect(total).toContainElement(line)
  expect(total.querySelector('dd')).toHaveTextContent(formatCurrency(445000 - paid))
  expect(screen.getAllByText(/^Paid:/)).toHaveLength(1)
  expect(screen.getByText('Service amount', { exact: true }).closest('div')).not.toContainElement(line)
})
