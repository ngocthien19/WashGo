import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { merchantShipperApi } from '~/apis/merchant/merchantShipperApi'
import { merchantLockerApi } from '~/apis/merchant/merchantLockerApi'
import { adminPaymentApi } from '~/apis/admin/adminPaymentApi'
import { adminFinanceApi } from '~/apis/admin/adminFinanceApi'
import { adminPromotionApi } from '~/apis/admin/adminPromotionApi'
import ShipperHistory from '~/pages/merchant/Shippers/components/ShipperHistory'
import LockerUsage from '~/pages/merchant/Lockers/components/LockerUsage'
import PaymentReconciliations from '~/pages/admin/Finance/components/PaymentReconciliations'
import SettlementLines from '~/pages/admin/Finance/components/SettlementLines'
import PromotionUsages from '~/pages/admin/Promotions/components/PromotionUsages'
vi.mock('~/apis/merchant/merchantShipperApi', () => ({
  merchantShipperApi: {
    tasks: vi.fn(),
    audits: vi.fn()
  }
}))
vi.mock('~/apis/merchant/merchantLockerApi', () => ({
  merchantLockerApi: {
    history: vi.fn()
  }
}))
vi.mock('~/apis/admin/adminPaymentApi', () => ({
  adminPaymentApi: {
    reconciliations: vi.fn()
  }
}))
vi.mock('~/apis/admin/adminFinanceApi', () => ({
  adminFinanceApi: {
    lines: vi.fn()
  }
}))
vi.mock('~/apis/admin/adminPromotionApi', () => ({
  adminPromotionApi: {
    usages: vi.fn()
  }
}))
const row = {
  id: 'row80',
  orderId: 'order80',
  orderCode: 'WGHISTORY80',
  merchantOrderCode: 'WGHISTORY80',
  taskId: 'task80',
  usageId: 'usage80',
  usageType: 1,
  boxNumber: 1,
  orderStatus: 10,
  status: 1,
  taskType: 1,
  lockerName: 'Test locker',
  transactionReference: 'TX80',
  amount: 80000,
  paymentMethod: 2,
  purpose: 4,
  sessionState: 1,
  discountAmount: 10000,
  isReverted: false,
  customerName: 'Test Customer',
  commissionRate: 20
}
const page = {
  list: [row],
  total: 25,
  totalPages: 3,
  currentPage: 1,
  take: 12,
  isSnapshot: true
}
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  for (const api of [merchantShipperApi, merchantLockerApi, adminPaymentApi, adminFinanceApi, adminPromotionApi]) {
    for (const method of Object.values(api)) {
      method.mockResolvedValue(page)
    }
  }
  merchantShipperApi.audits.mockResolvedValue([{
    id: 'audit80',
    action: 1,
    actorName: 'Test Admin',
    reason: 'Confirmed audit evidence',
    createdAt: '2026-12-01T00:00:00Z'
  }])
})
const cases = [['locker', LockerUsage, merchantLockerApi.history, {
  locker: {
    id: 'locker80',
    boxes: [{
      id: 'box80',
      boxNumber: 1
    }]
  }
}], ['payment', PaymentReconciliations, adminPaymentApi.reconciliations, {}], ['settlement', SettlementLines, adminFinanceApi.lines, {
  id: 'settlement80'
}], ['promotion', PromotionUsages, adminPromotionApi.usages, {
  id: 'promotion80'
}]]
it.each(cases)('%s history displays authoritative records and loads another page on request', async (kind, Component, method, props) => {
  render(<MemoryRouter>
    <Component {...props} />
  </MemoryRouter>)
  await screen.findByText(kind === 'payment' ? 'TX80' : 'WGHISTORY80')
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('common.page', {
      item: 2
    }),
    exact: true
  }))
  await waitFor(() => expect(method).toHaveBeenCalledTimes(2))
  if (['payment', 'settlement'].includes(kind)) {
    expect(method.mock.calls.at(-1)).toContain(2)
  } else {
    expect(method.mock.calls.at(-1)[1].page).toBe(2)
  }
})
it.each(cases)('%s history retries a failed read without claiming success', async (kind, Component, method, props) => {
  method.mockRejectedValueOnce(new Error('common.somethingWentWrongPleaseTryAgain'))
  render(<MemoryRouter>
    <Component {...props} />
  </MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', {
    name: i18n.t('common.tryAgain')
  }))
  await screen.findByText(kind === 'payment' ? 'TX80' : 'WGHISTORY80')
  expect(method).toHaveBeenCalledTimes(2)
})
it('does not load shipper history until its section opens and keeps audits separate', async () => {
  const view = render(<MemoryRouter>
    <ShipperHistory id="shipper80" />
  </MemoryRouter>)
  expect(merchantShipperApi.tasks).not.toHaveBeenCalled()
  const sections = view.container.querySelectorAll('details')
  sections[0].open = true
  fireEvent(sections[0], new Event('toggle'))
  await screen.findByText('WGHISTORY80')
  expect(merchantShipperApi.audits).not.toHaveBeenCalled()
  sections[1].open = true
  fireEvent(sections[1], new Event('toggle'))
  await screen.findByText('Confirmed audit evidence')
  expect(merchantShipperApi.tasks).toHaveBeenCalledOnce()
  expect(merchantShipperApi.audits).toHaveBeenCalledWith('shipper80', expect.any(AbortSignal))
})
it('loads resolved payment reconciliations only after the reviewer opts in', async () => {
  render(<MemoryRouter>
    <PaymentReconciliations />
  </MemoryRouter>)
  await screen.findByText('TX80')
  fireEvent.click(screen.getByRole('checkbox'))
  await waitFor(() => expect(adminPaymentApi.reconciliations).toHaveBeenCalledWith(1, true, expect.any(AbortSignal)))
})
it('promotion history shows the customer avatar next to the customer name', async () => {
  adminPromotionApi.usages.mockResolvedValue({
    ...page,
    list: [{ ...row, customerAvatarUrl: 'https://img.test/customer.png' }]
  })
  const view = render(<MemoryRouter>
    <PromotionUsages id="promotion80" />
  </MemoryRouter>)
  await screen.findByText('Test Customer')
  expect(view.container.querySelector('img[src="https://img.test/customer.png"]')).not.toBeNull()
})
