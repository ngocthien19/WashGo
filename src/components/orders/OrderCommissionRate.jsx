import { formatNumber } from '~/utils/format/formats'

export default function OrderCommissionRate({ order }) {
  const snapshot = order.merchantFinance?.commissionSnapshot
  const value = snapshot ? snapshot.status === 'Locked' ? snapshot.rate : null : order.commissionStatus !== 'Missing' ? order.commissionRateApplied : null
  return Number.isFinite(value) && value >= 0 && value <= 100 ? `${formatNumber(value)}%` : '\u2014'
}
