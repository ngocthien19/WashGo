import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import auth, { updateCustomerIdentity } from '~/redux/auth/authSlice'
import { customerProfileApi } from '~/apis/customer/customerProfileApi'
import i18n from '~/i18n'
import ProfileCompletionReminder from './ProfileCompletionReminder'

vi.mock('~/apis/customer/customerProfileApi', () => ({ customerProfileApi: { getProfile: vi.fn() } }))
const profile = { id: 'customer-1', fullName: 'Alex', phone: '', address: '', city: '' }
const complete = { ...profile, phone: '0901234567', address: '123 Street', city: 'HCM' }
beforeEach(async () => {
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
  customerProfileApi.getProfile.mockResolvedValue(profile)
})
function setup(overrides = {}, blocked = false) {
  const store = configureStore({ reducer: { auth }, preloadedState: { auth: { user: { id: profile.id, role: 'Customer' }, accessToken: 'access', customerProfileReminder: true, ...overrides } } })
  const view = render(<Provider store={store}>
    <MemoryRouter>
      <ProfileCompletionReminder blocked={blocked} />
      <Routes>
        <Route
          path="/"
          element={null}
        />
        <Route
          path="/profile"
          element={<h1>Profile destination</h1>}
        />
      </Routes>
    </MemoryRouter>
  </Provider>)
  return { ...view, store }
}
it('offers a dismissible prompt, keeps the floating action and navigates to Profile', async () => {
  const { store } = setup()
  expect(await screen.findByRole('dialog')).toHaveTextContent('phone number, address, city/province')
  fireEvent.click(screen.getByRole('button', { name: 'Later', exact: true }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(store.getState().auth.customerProfileReminderDismissed).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Update profile', exact: true }))
  expect(await screen.findByRole('heading', { name: 'Profile destination' })).toBeVisible()
})
it('removes the reminder only when the saved profile is complete', async () => {
  const { store } = setup({ customerProfileReminderDismissed: true })
  const action = await screen.findByRole('button', { name: 'Update profile', exact: true })
  act(() => store.dispatch(updateCustomerIdentity({ ...complete, city: '' })))
  expect(action).toBeInTheDocument()
  act(() => store.dispatch(updateCustomerIdentity(complete)))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Update profile' })).not.toBeInTheDocument())
  expect(JSON.stringify(store.getState().auth)).not.toContain('123 Street')
})
it.each([
  { customerProfileReminder: false },
  { user: { id: 'merchant-1', role: 'Merchant' } }
])('does not request customer data for an ineligible session', async overrides => {
  setup(overrides)
  await act(async () => {})
  expect(customerProfileApi.getProfile).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
it.each([complete, { ...profile, id: 'other-customer' }])('does not prompt for a complete or mismatched profile', async value => {
  customerProfileApi.getProfile.mockResolvedValue(value)
  setup()
  await waitFor(() => expect(customerProfileApi.getProfile).toHaveBeenCalledOnce())
  await act(async () => {})
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Update profile' })).not.toBeInTheDocument()
})
it('does not treat a failed profile read as missing information', async () => {
  customerProfileApi.getProfile.mockRejectedValue(new Error('Offline'))
  setup()
  await act(async () => {})
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
it('does not overlay the policy dialog', async () => {
  setup({}, true)
  await act(async () => {})
  expect(customerProfileApi.getProfile).toHaveBeenCalledOnce()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Update profile' })).not.toBeInTheDocument()
})
