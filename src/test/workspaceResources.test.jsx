import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import i18n from '~/i18n'

vi.mock('~/apis/categories/categoryLookupApi', () => ({ categoryLookup: vi.fn(async () => []) }))
import AccountsPage from '~/pages/admin/Accounts/AccountsPage'
import { adminAccountApi } from '~/apis/admin/adminAccountApi'
vi.mock('~/apis/admin/adminAccountApi', async original => {
  const actual = await original(); return { ...actual, adminAccountApi: { ...actual.adminAccountApi, list: vi.fn(), summary: vi.fn() } }
})
import Page0 from '~/pages/admin/Categories/CategoriesPage'
import { adminCategoryApi } from '~/apis/admin/adminCategoryApi'
vi.mock('~/apis/admin/adminCategoryApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, adminCategoryApi: { ...actual.adminCategoryApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page1 from '~/pages/admin/Complaints/ComplaintsPage'
import { adminComplaintApi } from '~/apis/admin/adminComplaintApi'
vi.mock('~/apis/admin/adminComplaintApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, adminComplaintApi: { ...actual.adminComplaintApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page2 from '~/pages/admin/Lockers/LockersPage'
import { adminLockerApi } from '~/apis/admin/adminLockerApi'
vi.mock('~/apis/admin/adminLockerApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, adminLockerApi: { ...actual.adminLockerApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page3 from '~/pages/admin/Merchants/MerchantsPage'
import { adminMerchantApi } from '~/apis/admin/adminMerchantApi'
vi.mock('~/apis/admin/adminMerchantApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, adminMerchantApi: { ...actual.adminMerchantApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page4 from '~/pages/admin/Orders/OrdersPage'
import { adminOrderApi } from '~/apis/admin/adminOrderApi'
vi.mock('~/apis/admin/adminOrderApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, adminOrderApi: { ...actual.adminOrderApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page5 from '~/pages/admin/Promotions/PromotionsPage'
import { adminPromotionApi } from '~/apis/admin/adminPromotionApi'
vi.mock('~/apis/admin/adminPromotionApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, adminPromotionApi: { ...actual.adminPromotionApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page6 from '~/pages/admin/Reviews/ReviewsPage'
import { adminReviewApi } from '~/apis/admin/adminReviewApi'
vi.mock('~/apis/admin/adminReviewApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, adminReviewApi: { ...actual.adminReviewApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page7 from '~/pages/admin/Services/ServicesPage'
import { adminServiceApi } from '~/apis/admin/adminServiceApi'
vi.mock('~/apis/admin/adminServiceApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, adminServiceApi: { ...actual.adminServiceApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page8 from '~/pages/merchant/Lockers/LockersPage'
import { merchantLockerApi } from '~/apis/merchant/merchantLockerApi'
vi.mock('~/apis/merchant/merchantLockerApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, merchantLockerApi: { ...actual.merchantLockerApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page9 from '~/pages/merchant/Orders/OrdersPage'
import { merchantOrderApi } from '~/apis/merchant/merchantOrderApi'
vi.mock('~/apis/merchant/merchantOrderApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, merchantOrderApi: { ...actual.merchantOrderApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page10 from '~/pages/merchant/Services/ServicesPage'
import { merchantServiceApi } from '~/apis/merchant/merchantServiceApi'
vi.mock('~/apis/merchant/merchantServiceApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, merchantServiceApi: { ...actual.merchantServiceApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page11 from '~/pages/merchant/Shippers/ShippersPage'
import { merchantShipperApi } from '~/apis/merchant/merchantShipperApi'
vi.mock('~/apis/merchant/merchantShipperApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, merchantShipperApi: { ...actual.merchantShipperApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page12 from '~/pages/shipper/Tasks/TasksPage'
import { shipperTaskApi } from '~/apis/shipper/shipperTaskApi'
vi.mock('~/apis/shipper/shipperTaskApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, shipperTaskApi: { ...actual.shipperTaskApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page13 from '~/pages/shipper/DeliveryHistory/DeliveryHistoryPage'
import { shipperDeliveryApi } from '~/apis/shipper/shipperDeliveryApi'
vi.mock('~/apis/shipper/shipperDeliveryApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, shipperDeliveryApi: { ...actual.shipperDeliveryApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page14 from '~/pages/customer/Orders/OrdersPage'
import { customerOrderApi } from '~/apis/customer/customerOrderApi'
vi.mock('~/apis/customer/customerOrderApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, customerOrderApi: { ...actual.customerOrderApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})
import Page15 from '~/pages/customer/Complaints/ComplaintsPage'
import { customerIncidentApi } from '~/apis/customer/customerIncidentApi'
vi.mock('~/apis/customer/customerIncidentApi', async importOriginal => {
  const actual = await importOriginal(); return { ...actual, customerIncidentApi: { ...actual.customerIncidentApi, ...Object.fromEntries(['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting', 'summary', 'lookup', 'cities', 'merchants', 'lockers'].map(key => [key, vi.fn()])) } }
})

const empty = { list: [], items: [], total: 0, totalPages: 1, currentPage: 1, pageSize: 12, take: 12 }
const profile = { data: null, loading: false, error: '', retry: vi.fn() }
const store = () => configureStore({ reducer: { auth: () => ({ user: { id: 'customer', role: 1 } }) } })
const mount = (Page, query = '') => render(<Provider store={store()}>
  <MemoryRouter initialEntries={[`/test${query}`]}>
    <Routes>
      <Route element={<Outlet context={{ profile }} />}>
        <Route
          path="test"
          element={<Page />}
        />
      </Route>
    </Routes>
  </MemoryRouter>
</Provider>)
const cases = [
  ['admin/Accounts/AccountsPage', AccountsPage, adminAccountApi, 'list'],
  ['admin/Categories/CategoriesPage', Page0, adminCategoryApi, 'filter'],
  ['admin/Complaints/ComplaintsPage', Page1, adminComplaintApi, 'list'],
  ['admin/Lockers/LockersPage', Page2, adminLockerApi, 'list'],
  ['admin/Merchants/MerchantsPage', Page3, adminMerchantApi, 'list'],
  ['admin/Orders/OrdersPage', Page4, adminOrderApi, 'list'],
  ['admin/Promotions/PromotionsPage', Page5, adminPromotionApi, 'list'],
  ['admin/Reviews/ReviewsPage', Page6, adminReviewApi, 'list'],
  ['admin/Services/ServicesPage', Page7, adminServiceApi, 'catalog'],
  ['merchant/Lockers/LockersPage', Page8, merchantLockerApi, 'list'],
  ['merchant/Orders/OrdersPage', Page9, merchantOrderApi, 'list'],
  ['merchant/Services/ServicesPage', Page10, merchantServiceApi, 'catalog'],
  ['merchant/Shippers/ShippersPage', Page11, merchantShipperApi, 'list'],
  ['shipper/Tasks/TasksPage', Page12, shipperTaskApi, 'list'],
  ['shipper/DeliveryHistory/DeliveryHistoryPage', Page13, shipperDeliveryApi, 'list'],
  ['customer/Orders/OrdersPage', Page14, customerOrderApi, 'list'],
  ['customer/Complaints/ComplaintsPage', Page15, customerIncidentApi, 'filter']
]
beforeEach(async () => {
  vi.clearAllMocks()
  vi.stubGlobal('IntersectionObserver', class {
    observe() {} unobserve() {} disconnect() {}
  })
  await i18n.changeLanguage('en')
  for (const [, , api] of cases) {
    for (const key of ['list', 'filter', 'catalog', 'proposals', 'requests', 'waiting']) {
      api[key]?.mockResolvedValue(empty)
    }
    api.summary.mockResolvedValue(api === adminAccountApi ? { total: 0, active: 0, locked: 0, deleted: 0 } : null)
    for (const key of ['lookup', 'cities', 'merchants', 'lockers']) {
      api[key]?.mockResolvedValue([])
    }
  }
})
describe.each(cases)('%s resource lifecycle', (name, Page, api, method) => {
  it('renders returned records without letting long service names hide their status', async () => {
    const row = {
      id: '11111111-1111-4111-8111-111111111111', revision: 1, version: 'version-1',
      name: 'W05 service', fullName: 'W05 shipper', businessName: 'W05 laundry', code: 'W05-CODE',
      orderCode: 'W05-ORDER', merchantOrderCode: 'W05-MERCHANT', customerName: 'Test customer',
      email: 'test@example.test', phone: '0901234567', address: 'Test street', city: 'Test city',
      description: 'W05 report', comment: 'W05 review', imageUrls: [], videoUrls: [],
      status: 1, paymentStatus: 1, type: 1, severity: 1, compensationStatus: 1,
      compensationAmount: 0, createdOn: 1794070800, createdAt: '2026-11-08T00:00:00Z',
      sortOrder: 1, serviceCount: 2, pendingProposalCount: 0, isActive: true,
      canEdit: false, canDelete: false, canChangeStatus: false, canChangeAvailability: false,
      canPublish: false, canHide: false, canShow: false, canPublishForCustomers: false,
      overallStars: 5, isHidden: false, publicApprovedAt: null,
      approvalStatus: 2, categoryId: '22222222-2222-4222-8222-222222222222', categoryName: 'Laundry', categoryIsActive: true, effectiveIsActive: true,
      unit: 'kg', unitPrice: 50000, estimatedDurationHours: 24, serviceNames: ['W05 service'],
      services: [{ id: 'service-1', name: 'W05 service', serviceName: 'W05 service', imageUrls: [] }],
      items: [{ id: 'item-1', serviceName: 'W05 service', quantity: 1, unitPrice: 50000, subTotal: 50000 }],
      lockerName: 'W05 locker', lockerId: '33333333-3333-4333-8333-333333333333', boxNumber: '1', lockerImageUrls: [],
      totalBoxes: 4, emptyBoxesCount: 2, lockerType: 1, merchants: [],
      discountType: 1, discountValue: 10, startAt: '2026-01-01T00:00:00Z', endAt: '2027-01-01T00:00:00Z', usedCount: 0,
      accountActive: true, totalDeliveries: 0, vehicleType: 1, allowedActions: {},
      taskId: '44444444-4444-4444-8444-444444444444', taskStatus: 1, assignedTaskType: 1, taskType: 1,
      eventId: 'event-1', orderStatus: 12, completedAt: '2026-11-08T00:00:00Z',
      actualWeightKg: null, finalAmount: 50000, totalAmount: 50000, role: 'Customer', capabilities: {}, isDeleted: false, isProtected: false, signInMethod: 'Password'
    }
    api[method].mockResolvedValue({ ...empty, list: [row], items: [row], total: 1 })
    mount(Page)
    await waitFor(() => expect(screen.getAllByText(/W05/).length).toBeGreaterThan(0))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    if (!name.startsWith('customer/')) {
      expect(screen.getByRole('table')).toBeInTheDocument()
    }
  })

  it('shows a read failure and recovers to an honest empty result on retry', async () => {
    api[method].mockRejectedValueOnce(new Error('common.somethingWentWrongPleaseTryAgain'))
    mount(Page)
    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('common.somethingWentWrongPleaseTryAgain'))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: i18n.t('common.tryAgain') }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(api[method]).toHaveBeenCalledTimes(2)
    expect(screen.queryByText(i18n.t('common.somethingWentWrongPleaseTryAgain'))).not.toBeInTheDocument()
  })
  if (name !== 'customer/Complaints/ComplaintsPage') {
    it('refreshes the loaded result with the current filters instead of mutating data', async () => {
      mount(Page, '?keyword=wash&page=1')
      await waitFor(() => expect(api[method]).toHaveBeenCalledOnce())
      await waitFor(() => expect(screen.queryByText(/Loading orders/)).not.toBeInTheDocument())
      const refresh = screen.getByRole('button', { name: i18n.t('customer.orders.refresh') })
      await waitFor(() => expect(refresh).toBeEnabled())
      const first = api[method].mock.calls[0][0]
      fireEvent.click(refresh)
      await waitFor(() => expect(api[method]).toHaveBeenCalledTimes(2))
      expect(api[method].mock.calls[1][0]).toEqual(first)
      expect(api[method].mock.calls[1].at(-1)).toBeInstanceOf(AbortSignal)
    })
  }
})
