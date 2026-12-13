import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import auth from '~/redux/auth/authSlice'
import { authApi } from '~/apis/auth/authApi'
import { notify } from '~/utils/notifications/notifications'
import CustomerHeader from './CustomerHeader'
vi.mock('~/apis/auth/authApi', () => ({
  authApi: {
    logout: vi.fn()
  }
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    error: vi.fn()
  }
}))
vi.mock('~/components/notifications/NotificationBell', () => ({
  default: () => null
}))
vi.mock('~/hooks/useTheme', () => ({
  useTheme: () => ({
    theme: 'light',
    setTheme: vi.fn()
  })
}))
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  authApi.logout.mockResolvedValue({})
  window.scrollTo = vi.fn()
})
const mount = logged => {
  const store = configureStore({
    reducer: {
      auth
    },
    preloadedState: {
      auth: {
        user: logged ? {
          id: 'customer',
          role: 'Customer',
          fullName: 'Test Customer'
        } : null,
        accessToken: logged ? 'access' : null,
        refreshToken: 'refresh'
      }
    }
  })
  render(<Provider store={store}>
    <MemoryRouter initialEntries={['/orders/one']}>
      <CustomerHeader />
    </MemoryRouter>
  </Provider>)
  return store
}
it('offers guest sign-in and navigation without an account menu', () => {
  mount(false)
  expect(screen.getAllByRole('button', {
    name: i18n.t('auth.signIn')
  }).length).toBeGreaterThan(0)
  expect(screen.queryByRole('button', {
    name: i18n.t('customer.openAccountMenu')
  })).not.toBeInTheDocument()
  fireEvent.click(within(screen.getByRole('navigation', {
    name: i18n.t('customer.mainNavigation')
  })).getByRole('link', {
    name: i18n.t('common.home'),
    exact: true
  }))
  expect(window.scrollTo).toHaveBeenCalledWith({
    top: 0,
    behavior: 'instant'
  })
})
it.each([true, false])('logs out only after the server confirms, success=%s', async success => {
  if (!success) {
    authApi.logout.mockRejectedValue(new Error('common.somethingWentWrongPleaseTryAgain'))
  }
  const store = mount(true)
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('customer.openAccountMenu')
  }))
  fireEvent.click(await screen.findByRole('menuitem', {
    name: i18n.t('common.signOut')
  }))
  await waitFor(() => expect(authApi.logout).toHaveBeenCalledWith('refresh'))
  if (success) {
    await waitFor(() => expect(store.getState().auth.user).toBeNull())
  } else {
    await waitFor(() => expect(notify.error).toHaveBeenCalled())
    expect(store.getState().auth.user).not.toBeNull()
  }
})
it('opens mobile navigation and closes it after selecting a destination', async () => {
  mount(false)
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('customer.openNavigationMenu')
  }))
  const nav = await screen.findByRole('navigation', {
    name: i18n.t('customer.mobileNavigation')
  })
  fireEvent.click(within(nav).getByRole('link', {
    name: i18n.t('common.home'),
    exact: true
  }))
  await waitFor(() => expect(screen.queryByRole('navigation', {
    name: i18n.t('customer.mobileNavigation')
  })).not.toBeInTheDocument())
})
