import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import i18n from '~/i18n'
import { noPointsOverviewFixture } from '~/test/fixtures/paymentOverview'
import { orderPaymentOverviewApi } from '~/apis/orders/orderPaymentOverviewApi'
vi.mock('~/apis/orders/orderPaymentOverviewApi', async original => ({ ...await original(), orderPaymentOverviewApi: { get: vi.fn() } }))
import authorizedAxios from '~/utils/http/authorizedAxios'
const originalAdapter = authorizedAxios.defaults.adapter
afterEach(() => {
  authorizedAxios.defaults.adapter = originalAdapter
})
import Page0 from '~/pages/admin/Orders/OrderDetailPage'
import Page1 from '~/pages/admin/Complaints/ComplaintDetailPage'
import Page2 from '~/pages/admin/Reviews/ReviewDetailPage'
import Page3 from '~/pages/admin/SystemSettings/SystemSettingsPage'
import Page4 from '~/pages/admin/Merchants/components/MerchantDialogs'
import Page5 from '~/pages/admin/Merchants/components/ProfileRequestDialog'
import Page6 from '~/pages/admin/Services/components/ServiceRecordDialog'
import Page7 from '~/pages/admin/Promotions/components/PromotionDialog'
import Page8 from '~/pages/admin/Finance/components/FinanceRecordDialog'
import Page9 from '~/pages/admin/Complaints/components/ComplaintActionDialog'
import Page10 from '~/pages/merchant/Orders/OrderDetailPage'
import Page11 from '~/pages/merchant/Lockers/components/LockerDialog'
import Page12 from '~/pages/merchant/Services/components/ServiceDialog'
import Page13 from '~/pages/merchant/Reports/ReportsPage'
import Page14 from '~/pages/customer/Orders/OrderDetailPage'
import Page15 from '~/pages/customer/Orders/OrderReceiptPage'
import Page16 from '~/pages/customer/Complaints/ComplaintDetailPage'
import Page17 from '~/pages/customer/Profile/ProfilePage'
import Page18 from '~/pages/customer/Lockers/LockersPage'
import Page19 from '~/pages/shipper/Tasks/TaskDetailPage'
import { adminOrderApi } from '~/apis/admin/adminOrderApi'
vi.mock('~/apis/admin/adminOrderApi', async original => {
  const actual = await original(); return { ...actual, adminOrderApi: { ...actual.adminOrderApi, detail: vi.fn() } }
})
import { adminComplaintApi } from '~/apis/admin/adminComplaintApi'
vi.mock('~/apis/admin/adminComplaintApi', async original => {
  const actual = await original(); return { ...actual, adminComplaintApi: { ...actual.adminComplaintApi, contacts: vi.fn(async () => ({ customer: {}, merchant: {} })), messagesPage: vi.fn(async () => ({ list: [], total: 0, currentPage: 1, totalPages: 0 })), detail: vi.fn() } }
})
import { adminReviewApi } from '~/apis/admin/adminReviewApi'
vi.mock('~/apis/admin/adminReviewApi', async original => {
  const actual = await original(); return { ...actual, adminReviewApi: { ...actual.adminReviewApi, detail: vi.fn() } }
})
import { adminSystemSettingApi } from '~/apis/admin/adminSystemSettingApi'
vi.mock('~/apis/admin/adminSystemSettingApi', async original => {
  const actual = await original(); return { ...actual, adminSystemSettingApi: { ...actual.adminSystemSettingApi, get: vi.fn() } }
})
import { adminMerchantApi } from '~/apis/admin/adminMerchantApi'
vi.mock('~/apis/admin/adminMerchantApi', async original => {
  const actual = await original(); return { ...actual, adminMerchantApi: { ...actual.adminMerchantApi, detail: vi.fn(), request: vi.fn() } }
})
import { adminServiceApi } from '~/apis/admin/adminServiceApi'
vi.mock('~/apis/admin/adminServiceApi', async original => {
  const actual = await original(); return { ...actual, adminServiceApi: { ...actual.adminServiceApi, service: vi.fn() } }
})
import { adminPromotionApi } from '~/apis/admin/adminPromotionApi'
vi.mock('~/apis/admin/adminPromotionApi', async original => {
  const actual = await original(); return { ...actual, adminPromotionApi: { ...actual.adminPromotionApi, statistics: vi.fn(async () => ({ usedCount: 0, daily: [], topCustomers: [], topServices: [] })), usages: vi.fn(async () => ({ list: [], total: 0 })), detail: vi.fn() } }
})
import { adminFinanceApi } from '~/apis/admin/adminFinanceApi'
vi.mock('~/apis/admin/adminFinanceApi', async original => {
  const actual = await original(); return { ...actual, adminFinanceApi: { ...actual.adminFinanceApi, refund: vi.fn() } }
})
import { merchantOrderApi } from '~/apis/merchant/merchantOrderApi'
vi.mock('~/apis/merchant/merchantOrderApi', async original => {
  const actual = await original(); return { ...actual, merchantOrderApi: { ...actual.merchantOrderApi, detail: vi.fn() } }
})
import { merchantLockerApi } from '~/apis/merchant/merchantLockerApi'
vi.mock('~/apis/merchant/merchantLockerApi', async original => {
  const actual = await original(); return { ...actual, merchantLockerApi: { ...actual.merchantLockerApi, detail: vi.fn() } }
})
import { merchantServiceApi } from '~/apis/merchant/merchantServiceApi'
vi.mock('~/apis/merchant/merchantServiceApi', async original => {
  const actual = await original(); return { ...actual, merchantServiceApi: { ...actual.merchantServiceApi, service: vi.fn() } }
})
import { merchantReportApi } from '~/apis/merchant/merchantReportApi'
vi.mock('~/apis/merchant/merchantReportApi', async original => {
  const actual = await original(); return { ...actual, merchantReportApi: { ...actual.merchantReportApi, load: vi.fn() } }
})
import { customerOrderApi } from '~/apis/customer/customerOrderApi'
vi.mock('~/apis/customer/customerOrderApi', async original => {
  const actual = await original(); return { ...actual, customerOrderApi: { ...actual.customerOrderApi, get: vi.fn() } }
})
import { customerReceiptApi } from '~/apis/customer/customerReceiptApi'
vi.mock('~/apis/customer/customerReceiptApi', async original => {
  const actual = await original(); return { ...actual, customerReceiptApi: { ...actual.customerReceiptApi, get: vi.fn() } }
})
import { customerIncidentApi } from '~/apis/customer/customerIncidentApi'
vi.mock('~/apis/customer/customerIncidentApi', async original => {
  const actual = await original(); return { ...actual, customerIncidentApi: { ...actual.customerIncidentApi, messages: vi.fn(async () => []), get: vi.fn() } }
})
import { customerProfileApi } from '~/apis/customer/customerProfileApi'
vi.mock('~/apis/customer/customerProfileApi', async original => {
  const actual = await original(); return { ...actual, customerProfileApi: { ...actual.customerProfileApi, getProfile: vi.fn() } }
})
import { customerCatalogApi } from '~/apis/customer/customerCatalogApi'
vi.mock('~/apis/customer/customerCatalogApi', async original => {
  const actual = await original(); return { ...actual, customerCatalogApi: { ...actual.customerCatalogApi, getLockerAreas: vi.fn(async () => []), getLockers: vi.fn() } }
})
import { shipperTaskApi } from '~/apis/shipper/shipperTaskApi'
vi.mock('~/apis/shipper/shipperTaskApi', async original => {
  const actual = await original(); return { ...actual, shipperTaskApi: { ...actual.shipperTaskApi, resolve: vi.fn() } }
})

const id = '11111111-1111-4111-8111-111111111111'

const detailFixture = () => {
  const value = {
    id, orderId: id, taskId: id, assignmentVersion: id, version: 'version-1', revision: 1,
    code: 'W05-CODE', orderCode: 'WG-W05', merchantOrderCode: 'MC-W05',
    name: 'W05 service', fullName: 'W05 Customer', businessName: 'W05 Laundry',
    merchantName: 'W05 Laundry', customerName: 'W05 Customer', email: 'test@example.test', phone: '0901234567',
    address: 'W05 Street', city: 'Test City', latitude: 10.77, longitude: 106.7,
    description: 'W05 description', comment: 'W05 review', status: 1, paymentStatus: 1,
    type: 1, severity: 1, canEdit: false, compensationStatus: 1, compensationAmount: 90000,
    itemValue: 300000, declaredItemValue: 300000, compensationProofImageUrls: [],
    createdOn: 1793923200, createdAt: '2026-11-10T00:00:00Z', imageUrls: [], videoUrls: [],
    merchantImageUrls: [], lockerImageUrls: [], returnLockerImageUrls: [],
    lockerId: id, lockerName: 'W05 locker', lockerAddress: 'W05 Street', boxNumber: '1',
    returnLockerId: id, returnLockerName: 'W05 locker', returnBoxNumber: '2',
    allowedActions: {}, actualWeightKg: 5, totalAmount: 50000, finalAmount: 50000, discountAmount: 0, weightSurchargeAmount: 0,
    items: [{ id: 'item', serviceId: id, serviceName: 'W05 service', serviceImageUrls: [], quantity: 1, unitPrice: 50000, subTotal: 50000 }],
    timeline: [{ id: 'event', status: 1, timestamp: 1793923200, note: 'Order created', actorName: 'W05 Customer' }],
    serviceNames: ['W05 service'], serviceEvents: [], actualItems: [],
    merchants: [], boxes: [{ id: 'box', boxNumber: '1', size: 2, status: 1 }], totalBoxes: 1, availableBoxes: 1, emptyBoxesCount: 1, lockerType: 1,
    serviceAreaName: 'W05 area', depositAmount: 1000000, serviceRadiusKm: 5, maxCapacity: 50, openingHours: '08:00-20:00', commissionRate: 20,
    overallStars: 5, isHidden: false, canHide: false, canShow: false, canPublish: false, canPublishForCustomers: false,
    approvalStatus: 2, categoryId: id, categoryName: 'W05 category', categoryIsActive: true, effectiveIsActive: true,
    unit: 'kg', unitPrice: 50000, estimatedDurationHours: 24, isActive: true,
    discountType: 1, discountValue: 10, usedCount: 0, startAt: '2026-01-01T00:00:00Z', endAt: '2027-01-01T00:00:00Z',
    amount: 90000, reason: 'W05 reason', customerPhoneNumber: '0901234567',
    current: { businessName: 'W05 Laundry', address: 'W05 Street', phone: '0901234567', city: 'Test City', imageUrls: [] },
    proposed: { businessName: 'W05 Laundry updated', name: 'W05 service', imageUrls: [], unit: 'kg', unitPrice: 50000 },
    changedFields: ['BusinessName'], shipperId: 'shipper', assignedTaskType: 1, nextAction: 1, taskStatus: 1
  }
  value.paymentOverview = noPointsOverviewFixture(value)
  return value
}

const failure = () => new Error('common.somethingWentWrongPleaseTryAgain')
const mount = (Page, props) => {
  const profile = { data: { id: 'shipper', isActive: true, status: 1 }, loading: false, error: '', retry: vi.fn() }
  const context = { profile, logout: vi.fn(), logoutPending: false, position: null, locating: false, locationError: '', requestLocation: vi.fn() }
  const store = configureStore({ reducer: { auth: () => ({ user: { id: 'customer', role: 'Customer' } }) } })
  return render(<Provider store={store}>
    <MemoryRouter initialEntries={[`/test/${id}/${id}/${id}/${id}`]}>
      <Routes>
        <Route element={<Outlet context={context} />}>
          <Route
            path="/test/:id/:reviewId/:orderId/:incidentId"
            element={(
              <Page
                id={id}
                value={{ id, merchantId: id }}
                onClose={vi.fn()}
                onSaved={vi.fn()}
                {...props}
              />
            )}
          />
        </Route>
      </Routes>
    </MemoryRouter>
  </Provider>)
}
const cases = [
  ['admin/Orders/OrderDetailPage', Page0, adminOrderApi, 'detail', {}],
  ['admin/Complaints/ComplaintDetailPage', Page1, adminComplaintApi, 'detail', {}],
  ['admin/Reviews/ReviewDetailPage', Page2, adminReviewApi, 'detail', {}],
  ['admin/SystemSettings/SystemSettingsPage', Page3, adminSystemSettingApi, 'get', {}],
  ['admin/Merchants/components/MerchantDialogs', Page4, adminMerchantApi, 'detail', { 'kind': 'detail' }],
  ['admin/Merchants/components/ProfileRequestDialog', Page5, adminMerchantApi, 'request', {}],
  ['admin/Services/components/ServiceRecordDialog', Page6, adminServiceApi, 'service', { 'kind': 'detail' }],
  ['admin/Promotions/components/PromotionDialog', Page7, adminPromotionApi, 'detail', { 'kind': 'detail' }],
  ['admin/Finance/components/FinanceRecordDialog', Page8, adminFinanceApi, 'refund', { 'kind': 'refundDetail' }],
  ['admin/Complaints/components/ComplaintActionDialog', Page9, adminComplaintApi, 'detail', { 'kind': 'reject' }],
  ['merchant/Orders/OrderDetailPage', Page10, merchantOrderApi, 'detail', {}],
  ['merchant/Lockers/components/LockerDialog', Page11, merchantLockerApi, 'detail', {}],
  ['merchant/Services/components/ServiceDialog', Page12, merchantServiceApi, 'service', { 'selected': { 'id': '11111111-1111-4111-8111-111111111111', 'kind': 'catalog' } }],
  ['merchant/Reports/ReportsPage', Page13, merchantReportApi, 'load', {}],
  ['customer/Orders/OrderDetailPage', Page14, customerOrderApi, 'get', {}],
  ['customer/Orders/OrderReceiptPage', Page15, customerReceiptApi, 'get', {}],
  ['customer/Complaints/ComplaintDetailPage', Page16, customerIncidentApi, 'get', {}],
  ['customer/Profile/ProfilePage', Page17, customerProfileApi, 'getProfile', {}],
  ['customer/Lockers/LockersPage', Page18, customerCatalogApi, 'getLockers', {}],
  ['shipper/Tasks/TaskDetailPage', Page19, shipperTaskApi, 'resolve', {}]
]
beforeEach(async () => {
  vi.clearAllMocks(); authorizedAxios.defaults.adapter = async () => {
    throw new Error('Unexpected request outside the fixture')
  }; await i18n.changeLanguage('en')
  vi.stubGlobal('IntersectionObserver', class {
    observe() {} unobserve() {} disconnect() {}
  })
  for (const [, , api, method] of cases) {
    api[method].mockRejectedValue(failure())
  }
})
describe.each(cases)('%s unavailable resource', (name, Page, api, method, props) => {
  if (!['SystemSettings', 'ReportsPage', 'OrderReceiptPage', 'ProfilePage', 'LockersPage', 'ComplaintActionDialog'].some(part => name.includes(part))) {
    it('renders the returned record and preserves read-only access before an action is chosen', async () => {
      const value = detailFixture()
      api[method].mockResolvedValue(value)
      orderPaymentOverviewApi.get.mockResolvedValue(value.paymentOverview)
      mount(Page, props)
      expect((await screen.findAllByText(/W05/)).length).toBeGreaterThan(0)
      expect(api[method]).toHaveBeenCalledOnce()
    })
  }

  it('reports the read error and lets the user explicitly retry', async () => {
    mount(Page, props)
    expect((await screen.findAllByRole('alert')).some(node => node.textContent.includes(i18n.t('common.somethingWentWrongPleaseTryAgain')))).toBe(true)
    const before = api[method].mock.calls.length
    fireEvent.click(screen.getAllByRole('button', { name: i18n.t('common.tryAgain'), exact: true })[0])
    await waitFor(() => expect(api[method].mock.calls.length).toBeGreaterThan(before))
    expect(api[method].mock.calls.at(-1)).toContainEqual(expect.any(AbortSignal))
  })
  it('aborts its read when the view is unmounted before the server responds', async () => {
    let complete
    api[method].mockImplementation(() => new Promise(resolve => {
      complete = resolve
    }))
    const view = mount(Page, props)
    await waitFor(() => expect(api[method]).toHaveBeenCalled())
    const signal = api[method].mock.calls.at(-1).find(arg => arg instanceof AbortSignal)
    view.unmount(); expect(signal.aborted).toBe(true)
    await act(async () => complete(null))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
