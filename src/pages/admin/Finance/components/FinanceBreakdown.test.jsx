import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import '~/i18n'
import FinanceBreakdown from './FinanceBreakdown'

const value = { merchantName: 'Giặt Sấy An Nhiên', grossRevenue: 0, refundedAmount: 0, netRevenue: 0, commissionAmount: 0, payoutAmount: 0, commissionRate: 20, paidOrderCount: 0 }

it('shows the Merchant shop image, preferring the record over the lookup', () => {
  const { rerender } = render(<FinanceBreakdown
    value={value}
    imageUrls={['https://img.test/lookup.png']}
  />)
  expect(screen.getByRole('img', { name: value.merchantName })).toHaveAttribute('src', 'https://img.test/lookup.png')
  rerender(<FinanceBreakdown
    value={{ ...value, imageUrls: ['https://img.test/record.png'] }}
    imageUrls={['https://img.test/lookup.png']}
  />)
  expect(screen.getByRole('img', { name: value.merchantName })).toHaveAttribute('src', 'https://img.test/record.png')
})

it('keeps the shop icon when the Merchant has no image', () => {
  render(<FinanceBreakdown value={value} />)
  expect(screen.queryByRole('img', { name: value.merchantName })).toBeNull()
  expect(screen.getByText(value.merchantName)).toBeInTheDocument()
})
