import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, Route, Routes, useOutletContext } from 'react-router-dom'
import i18n from '~/i18n'
import App from '~/App'
import authReducer from '~/redux/auth/authSlice'
import themeReducer from '~/redux/theme/themeSlice'
import preferencesReducer from '~/redux/preferences/preferencesSlice'
import { authApi } from '~/apis/auth/authApi'
import { fixtureTransport } from '~/test/fixtureTransport'
import { setupAdmin } from '../../tests/e2e/helpers/adminSession'
import { setupMerchantDashboard } from '../../tests/e2e/helpers/merchantDashboardSession'
import { setupShipperDashboard } from '../../tests/e2e/helpers/shipperDashboardSession'
import AdminLayout from '~/layouts/admin/AdminLayout'
import MerchantLayout from '~/layouts/merchant/MerchantLayout'
import ShipperLayout from '~/layouts/shipper/ShipperLayout'
vi.mock('~/pages/auth/Login/LoginPage', () => ({ default: () => <h1>Sign-in destination</h1> }))
vi.mock('~/apis/auth/authApi', async original => ({ ...await original(), authApi: { ...((await original()).authApi), logout: vi.fn(async () => {}) } }))
vi.mock('@microsoft/signalr', () => ({ LogLevel: { None: 6 }, HubConnectionBuilder: class {
  withUrl() {
    return this
  } configureLogging() {
    return this
  } withAutomaticReconnect() {
    return this
  } build() {
    return { on() {}, off() {}, onreconnecting() {}, onclose() {}, onreconnected() {}, start: async () => {}, stop: async () => {} }
  }
} }))
let transport
const store = user => configureStore({ reducer: { auth: authReducer, theme: themeReducer, preferences: preferencesReducer }, preloadedState: { auth: { user: user || null, accessToken: null, refreshToken: 'fixture-refresh' } } })
beforeEach(async () => {
  await i18n.changeLanguage('en'); window.scrollTo = vi.fn(); transport = fixtureTransport(); vi.stubGlobal('IntersectionObserver', class {
    observe() {} unobserve() {} disconnect() {}
  })
})
afterEach(() => {
  transport.restore(); window.history.replaceState({}, '', '/')
})
it('renders the registration route with the real auth layout and form', async () => {
  window.history.replaceState({}, '', '/register'); render(<Provider store={store()}>
    <App />
  </Provider>); expect(await screen.findByRole('heading', { name: i18n.t('auth.createAnAccount') })).toBeInTheDocument(); expect(screen.getByRole('textbox', { name: i18n.t('auth.fullName') })).toBeInTheDocument(); expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
})
it.each(['/admin', '/merchant/orders', '/shipper/tasks', '/orders'])('redirects a guest visiting %s to authentication', async path => {
  window.history.replaceState({}, '', path); render(<Provider store={store()}>
    <App />
  </Provider>); expect(await screen.findByRole('heading', { name: 'Sign-in destination' })).toBeInTheDocument(); expect(window.location.pathname).toBe('/login')
})
it('keeps query/hash while migrating a legacy customer route and displays an unknown destination honestly', async () => {
  window.history.replaceState({}, '', '/customer/unknown-page?source=legacy#section'); render(<Provider store={store()}>
    <App />
  </Provider>); await screen.findByText('404 · WashGo'); expect(window.location.pathname).toBe('/unknown-page'); expect(window.location.search).toBe('?source=legacy'); expect(window.location.hash).toBe('#section')
})
function WorkspaceChild() {
  const context = useOutletContext(); return (
    <>
      <h1>Workspace content</h1>
      <button onClick={context.logout}>Sign out from page</button>
    </>
  )
}
it.each([['admin', AdminLayout, setupAdmin, 'merchant-test'], ['merchant', MerchantLayout, setupMerchantDashboard, 'merchant-test'], ['shipper', ShipperLayout, setupShipperDashboard, 'shipper-test']])('keeps %s navigation, collapse and logout available around the page', async (prefix, Layout, setup, id) => {
  await setup(transport.page)
  const testStore = store({ id, fullName: 'Test User', role: { admin: 'Admin', merchant: 'Merchant', shipper: 'Shipper' }[prefix] })
  render(<Provider store={testStore}>
    <MemoryRouter initialEntries={['/workspace']}>
      <Routes>
        <Route element={<Layout />}>
          <Route
            path="/workspace"
            element={<WorkspaceChild />}
          />
        </Route>
      </Routes>
    </MemoryRouter>
  </Provider>)
  expect(await screen.findByRole('heading', { name: 'Workspace content' })).toBeInTheDocument()
  expect(screen.getAllByRole('link').some(link => link.getAttribute('href')?.startsWith(`/${prefix}`))).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: i18n.t(`${prefix}.collapseNavigation`) }))
  expect(screen.getByRole('button', { name: i18n.t(`${prefix}.expandNavigation`) })).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(screen.getByRole('button', { name: 'Sign out from page' })); await waitFor(() => expect(authApi.logout).toHaveBeenCalledWith('fixture-refresh')); await waitFor(() => expect(testStore.getState().auth.user).toBeNull())
})
