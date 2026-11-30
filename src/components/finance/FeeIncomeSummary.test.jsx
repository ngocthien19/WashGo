import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import i18n from '~/i18n'
import FeeIncomeSummary from './FeeIncomeSummary'
import { formatCurrency } from '~/utils/format/formats'
beforeEach(() => i18n.changeLanguage('en'))
it('shows the supplied fee income without deriving a payout or assuming missing fees are zero', () => {
  render(<FeeIncomeSummary value={{ storageFeeIncome: 16000, cancellationFeeIncome: 40000, payoutAmount: 60800 }} />)
  expect(screen.getByText('Storage fee income').parentElement).toHaveTextContent(formatCurrency(16000))
  expect(screen.getByText('Cancellation fee income').parentElement).toHaveTextContent(formatCurrency(40000))
  expect(screen.queryByText(formatCurrency(116800))).not.toBeInTheDocument()
})
it('keeps total storage fees distinct from the platform share and supports adjustment values', () => {
  render(<FeeIncomeSummary
    platform
    value={{ storageFeeRevenue: 500000, storageFeeCommission: -1000, storageFeePlatformRevenue: 99000 }}
  />)
  expect(screen.getByText('Storage fee commission').parentElement).toHaveTextContent(formatCurrency(-1000))
  expect(screen.getByText('WashGo storage fee revenue').parentElement).toHaveTextContent(formatCurrency(99000))
  expect(screen.queryByText(formatCurrency(500000))).not.toBeInTheDocument()
})
it('does not fabricate zero income for old responses', () => {
  const { container } = render(<FeeIncomeSummary value={{}} />)
  expect(container).toBeEmptyDOMElement()
})
