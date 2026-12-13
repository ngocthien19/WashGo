import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import i18n from '~/i18n'
import authReducer from '~/redux/auth/authSlice'
import { authApi } from '~/apis/auth/authApi'
import { accountOperations, adminAccountApi } from '~/apis/admin/adminAccountApi'
import AccountEditor from '~/pages/admin/Accounts/AccountEditor'
import AccountPage from '~/pages/auth/Account/AccountPage'
vi.mock('~/apis/admin/adminAccountApi', async original => {
  const actual = await original(); return { ...actual, accountOperations: { ...actual.accountOperations, send: vi.fn() }, adminAccountApi: { ...actual.adminAccountApi, reauthenticate: vi.fn() } }
})
vi.mock('~/apis/auth/authApi', () => ({ authApi: { getMe: vi.fn(), logout: vi.fn() } }))
const account = role => ({ id: 'account', revision: 2, role, fullName: 'Test User', email: 'test@example.test', phone: '0901234567', isActive: true, avatarUrl: null })
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); accountOperations.send.mockResolvedValue(account('Customer')); adminAccountApi.reauthenticate.mockResolvedValue({}); authApi.getMe.mockResolvedValue(account('Customer')); authApi.logout.mockResolvedValue({})
})
const editor = props => {
  const onSaved = vi.fn(); render(<AccountEditor
    {...props}
    onSaved={onSaved}
    onClose={vi.fn()}
  />); return onSaved
}
const change = (name, value) => fireEvent.change(document.querySelector(`input[name="${name}"]`), { target: { value } })
const submit = () => fireEvent.submit(document.querySelector('form'))
it('validates a new Customer account then sends only the intended identity fields', async () => {
  const onSaved = editor(); submit(); await waitFor(() => expect(document.querySelector('[aria-invalid="true"]')).not.toBeNull()); expect(accountOperations.send).not.toHaveBeenCalled(); for (const key of ['fullName', 'email', 'phone']) {
    change(key, account('Customer')[key])
  } submit(); await waitFor(() => expect(onSaved).toHaveBeenCalledOnce()); expect(accountOperations.send).toHaveBeenCalledWith(expect.objectContaining({ action: 'Create', resourceId: 'new', body: { fullName: 'Test User', email: 'test@example.test', phone: '0901234567', role: 'Customer', avatarUrl: '' } }))
})
it.each(['Customer', 'Merchant', 'Shipper'])('edits %s identity with its expected revision and preserves email/role', async role => {
  const onSaved = editor({ account: account(role) }); change('fullName', 'Updated Name'); submit(); await waitFor(() => expect(onSaved).toHaveBeenCalledOnce()); expect(accountOperations.send).toHaveBeenCalledWith(expect.objectContaining({ action: 'Update', resourceId: 'account', method: 'patch', body: { fullName: 'Updated Name', phone: '0901234567', avatarUrl: '', expectedRevision: 2 } })); expect(document.querySelector('input[name="email"]')).toBeDisabled()
})
it.each([true, false])('requires reauthentication before editing an Admin, success=%s', async success => {
  if (!success) {
    adminAccountApi.reauthenticate.mockRejectedValue(new Error('common.somethingWentWrongPleaseTryAgain'))
  }
  const onSaved = editor({ account: account('Admin') }); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(accountOperations.send).not.toHaveBeenCalled(); fireEvent.change(screen.getByLabelText(i18n.t('accounts.fields.password'), { exact: false }), { target: { value: 'SafePass123!' } }); submit(); await waitFor(() => expect(adminAccountApi.reauthenticate).toHaveBeenCalledWith('SafePass123!'))
  if (success) {
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
  } else {
    expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(accountOperations.send).not.toHaveBeenCalled()
  }
})
it.each(['RevisionConflict', 'unknown'])('locks an account command after %s instead of replaying it', async outcome => {
  accountOperations.send.mockRejectedValue(outcome === 'unknown' ? { uncertain: true } : { response: { status: 409, data: { meta: { code: 'RevisionConflict' } } } }); const onSaved = editor({ account: account('Customer') }); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(screen.getByRole('button', { name: i18n.t('accounts.save') })).toBeDisabled(); submit(); expect(accountOperations.send).toHaveBeenCalledOnce(); expect(onSaved).not.toHaveBeenCalled()
})
const accountPage = auth => {
  const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth } }); render(<Provider store={store}>
    <MemoryRouter initialEntries={['/account']}>
      <Routes>
        <Route
          path="/account"
          element={<AccountPage />}
        />
        <Route
          path="*"
          element={<p>Account destination</p>}
        />
      </Routes>
    </MemoryRouter>
  </Provider>); return store
}
it('does not read account details without a session', async () => {
  accountPage({ user: null }); expect(await screen.findByText('Account destination')).toBeInTheDocument(); expect(authApi.getMe).not.toHaveBeenCalled()
})
it('verifies an existing session before sending it to the role home', async () => {
  accountPage({ user: account('Customer'), accessToken: 'access', refreshToken: 'refresh' }); expect(await screen.findByText('Account destination')).toBeInTheDocument(); expect(authApi.getMe).toHaveBeenCalledOnce()
})
it.each([true, false])('allows explicit logout after a failed profile read, success=%s', async success => {
  authApi.getMe.mockRejectedValue(new Error('common.somethingWentWrongPleaseTryAgain')); if (!success) {
    authApi.logout.mockRejectedValue(new Error('common.somethingWentWrongPleaseTryAgain'))
  }
  const store = accountPage({ user: account('Customer'), accessToken: 'access', refreshToken: 'refresh' }); await screen.findByRole('alert'); fireEvent.click(screen.getByRole('button', { name: i18n.t('common.signOut') })); await waitFor(() => expect(authApi.logout).toHaveBeenCalledWith('refresh'))
  if (success) {
    expect(await screen.findByText('Account destination')).toBeInTheDocument(); expect(store.getState().auth.user).toBeNull()
  } else {
    expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(store.getState().auth.user).not.toBeNull()
  }
})
