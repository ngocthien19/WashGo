import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import i18n from '~/i18n'
import { fixtureTransport } from '~/test/fixtureTransport'
import { setupAdminFinance } from '../../tests/e2e/helpers/adminFinanceSession'
import { setupMerchantDashboard } from '../../tests/e2e/helpers/merchantDashboardSession'
import { setupShipperDashboard } from '../../tests/e2e/helpers/shipperDashboardSession'
import { setupAdminSettings } from '../../tests/e2e/helpers/adminSettingsSession'
import { merchantDashboardApi } from '~/apis/merchant/merchantDashboardApi'
import { shipperWorkspaceApi } from '~/apis/shipper/shipperWorkspaceApi'
import FinancePage from '~/pages/admin/Finance/FinancePage'
import SettingsPage from '~/pages/admin/SystemSettings/SystemSettingsPage'
import MerchantHome from '~/pages/merchant/Home/HomePage'
import MerchantProfile from '~/pages/merchant/Profile/ProfilePage'
import ShipperHome from '~/pages/shipper/Home/HomePage'
import ShipperProfile from '~/pages/shipper/Profile/ProfilePage'
import EditMerchant from '~/pages/merchant/Profile/components/EditProfileDialog'
import EditShipper from '~/pages/shipper/Profile/ProfileEditor'
let transport
beforeEach(async () => {
  await i18n.changeLanguage('en'); transport = fixtureTransport(); vi.stubGlobal('IntersectionObserver', class {
    observe() {} unobserve() {} disconnect() {}
  })
})
afterEach(() => transport.restore())
const mount = (Page, data = {}, query = '', props = {}) => {
  const context = { profile: { data, loading: false, error: '', retry: vi.fn() }, logout: vi.fn(), logoutPending: false }
  const store = configureStore({ reducer: { auth: () => ({ user: { id: data.id || 'admin', fullName: data.fullName || data.businessName || 'Admin', role: 'Admin' } }) } })
  render(<Provider store={store}>
    <MemoryRouter initialEntries={[`/${query}`]}>
      <Routes>
        <Route element={<Outlet context={context} />}>
          <Route
            path="/"
            element={<Page {...props} />}
          />
        </Route>
      </Routes>
    </MemoryRouter>
  </Provider>)
  return context
}
it.each(['revenue', 'commissions', 'settlements', 'refunds'])('loads the %s finance tab and refreshes its current scope without a write', async tab => {
  const state = await setupAdminFinance(transport.page); mount(FinancePage, {}, `?tab=${tab}`)
  await waitFor(() => expect(screen.queryAllByRole('alert')).toHaveLength(0))
  await waitFor(() => expect(screen.getByRole('button', { name: i18n.t('customer.orders.refresh') })).toBeEnabled())
  expect((await screen.findAllByText(tab === 'refunds' ? 'WG26110801' : 'Central Laundry')).length).toBeGreaterThan(0)
  const before = transport.calls.length; fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.orders.refresh') })); await waitFor(() => expect(transport.calls.length).toBeGreaterThan(before)); expect(state.writes).toHaveLength(0)
})
it('loads system setting groups and changes tabs without writing settings', async () => {
  const state = await setupAdminSettings(transport.page); mount(SettingsPage)
  await waitFor(() => expect(screen.getAllByRole('spinbutton').length).toBeGreaterThan(0))
  for (const group of ['commission', 'penalty', 'loyalty', 'sla']) {
    fireEvent.click(screen.getByRole('tab', { name: i18n.t(`admin.settings.groups.${group}`), exact: true }))
    expect(screen.getAllByRole('spinbutton').length).toBeGreaterThan(0)
  }
  expect(state.writes).toHaveLength(0)
})
it.each([false, true])('loads Merchant dashboard including empty=%s and preserves its read-only state', async empty => {
  const state = await setupMerchantDashboard(transport.page); state.empty = empty
  const shop = await merchantDashboardApi.profile(); mount(MerchantHome, shop)
  await waitFor(() => expect(screen.getByRole('button', { name: i18n.t('customer.orders.refresh') })).toBeEnabled())
  expect(screen.getByRole('heading', { name: i18n.t('merchant.overview'), exact: true })).toBeInTheDocument()
  expect(screen.getByText(shop.businessName)).toBeInTheDocument()
  expect(state.updates).toBe(0)
})
it('loads the Merchant profile and opens its approval-based editor', async () => {
  const state = await setupMerchantDashboard(transport.page); const shop = await merchantDashboardApi.profile(); mount(MerchantProfile, shop)
  expect(screen.getAllByText(shop.businessName).length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: i18n.t('merchant.shop.edit'), exact: true })); expect(await screen.findByRole('dialog')).toBeInTheDocument(); expect(state.updates).toBe(0)
})
it.each([MerchantHome, ShipperHome])('refreshes a role dashboard and its layout profile together', async Page => {
  const merchant = Page === MerchantHome
  const state = await (merchant ? setupMerchantDashboard : setupShipperDashboard)(transport.page)
  const data = merchant ? await merchantDashboardApi.profile() : await shipperWorkspaceApi.profile()
  const context = mount(Page, data)
  const refresh = screen.getByRole('button', { name: i18n.t('customer.orders.refresh') }); await waitFor(() => expect(refresh).toBeEnabled()); fireEvent.click(refresh); expect(context.profile.retry).toHaveBeenCalledOnce()
  expect(merchant ? state.updates : state.writes.length).toBe(0)
})
it('loads the Shipper profile without issuing an account mutation', async () => {
  const state = await setupShipperDashboard(transport.page); const data = await shipperWorkspaceApi.profile(); mount(ShipperProfile, data)
  expect(screen.getAllByText(data.fullName).length).toBeGreaterThan(0); expect(state.writes).toHaveLength(0)
})
it.each([['merchant', EditMerchant], ['shipper', EditShipper]])('edits the %s profile through its revision-protected API', async (kind, Editor) => {
  const merchant = kind === 'merchant'; const state = await (merchant ? setupMerchantDashboard : setupShipperDashboard)(transport.page)
  const data = merchant ? await merchantDashboardApi.profile() : await shipperWorkspaceApi.profile()
  const onSaved = vi.fn(), onSubmitted = vi.fn()
  mount(Editor, data, '', { ...(merchant ? { shop: data } : { profile: data }), onSaved, onSubmitted, onClose: vi.fn() })
  const field = merchant ? screen.getByRole('textbox', { name: new RegExp(i18n.t('merchant.shop.businessName')) }) : screen.getByRole('textbox', { name: new RegExp(i18n.t('merchant.shippers.fullName')) })
  fireEvent.change(field, { target: { value: 'Updated profile name' } }); fireEvent.submit(field.closest('form'))
  await waitFor(() => expect(merchant ? onSubmitted : onSaved).toHaveBeenCalledOnce())
  expect(merchant ? state.updates : state.writes.length).toBe(1)
})
