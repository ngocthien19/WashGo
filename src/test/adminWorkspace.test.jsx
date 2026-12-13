import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import i18n from '~/i18n'
import { fixtureTransport } from '~/test/fixtureTransport'
import { setupAdmin } from '../../tests/e2e/helpers/adminSession'
import HomePage from '~/pages/admin/Home/HomePage'
import ProfilePage from '~/pages/admin/Profile/ProfilePage'
let transport
beforeEach(async () => {
  await i18n.changeLanguage('en'); transport = fixtureTransport(); vi.stubGlobal('IntersectionObserver', class {
    observe() {} unobserve() {} disconnect() {}
  })
})
afterEach(() => transport.restore())
const mount = Page => {
  const context = { profile: { data: null, retry: vi.fn() }, logout: vi.fn(), logoutPending: false }
  const store = configureStore({ reducer: { auth: () => ({ user: { id: 'merchant-test', fullName: 'WashGo Admin', role: 'Admin' } }) } })
  render(<Provider store={store}>
    <MemoryRouter>
      <Routes>
        <Route element={<Outlet context={context} />}>
          <Route
            path="/"
            element={<Page />}
          />
        </Route>
      </Routes>
    </MemoryRouter>
  </Provider>)
  return context
}
it.each([false, true])('shows dashboard data with an empty dataset=%s and refreshes without writing', async empty => {
  const state = await setupAdmin(transport.page); state.empty = empty
  mount(HomePage)
  if (!empty) {
    expect(await screen.findByText('WG-ADMIN-02')).toBeInTheDocument()
  } else {
    await waitFor(() => expect(screen.queryAllByRole('alert')).toHaveLength(0))
  }
  const refresh = screen.getByRole('button', { name: i18n.t('customer.orders.refresh') })
  await waitFor(() => expect(refresh).toBeEnabled())
  const before = transport.calls.length; fireEvent.click(refresh)
  await waitFor(() => expect(transport.calls.length).toBeGreaterThan(before))
  expect(transport.calls.some(call => ['PUT', 'DELETE'].includes(call.method))).toBe(false)
})
it('keeps independent panels usable when revenue fails and recovers on refresh', async () => {
  const state = await setupAdmin(transport.page); state.revenueError = true
  mount(HomePage)
  expect(await screen.findByText('WG-ADMIN-02')).toBeInTheDocument()
  expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)
  state.revenueError = false
  fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.orders.refresh') }))
  await waitFor(() => expect(screen.queryAllByRole('alert')).toHaveLength(0))
})
it('loads the admin profile and opens editing without changing the saved profile', async () => {
  const state = await setupAdmin(transport.page)
  const context = mount(ProfilePage)
  expect((await screen.findAllByText('WashGo Admin')).length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: i18n.t('admin.profile.edit') }))
  const dialog = await screen.findByRole('dialog')
  expect(dialog).toHaveTextContent(i18n.t('admin.profile.edit'))
  expect(state.saves).toBe(0)
  fireEvent.click(screen.getAllByRole('button', { name: i18n.t('common.close') }).at(-1))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.orders.refresh') }))
  await waitFor(() => expect(context.profile.retry).toHaveBeenCalledOnce())
})
