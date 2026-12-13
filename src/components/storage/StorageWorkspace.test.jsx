import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { storageApi } from '~/apis/storage/storageApi'
import { authApi } from '~/apis/auth/authApi'
import auth from '~/redux/auth/authSlice'
import StorageWorkspace from './StorageWorkspace'
import RoleHome from '~/components/RoleHome/RoleHome'
vi.mock('~/apis/storage/storageApi', () => ({
  storageApi: {
    filter: vi.fn(),
    hasPending: vi.fn()
  }
}))
vi.mock('~/apis/auth/authApi', () => ({
  authApi: {
    logout: vi.fn()
  }
}))
const row = {
  id: 'cycle80',
  orderId: 'order80',
  orderCode: 'WGSTORAGE80',
  state: 2,
  currentLocation: 'AtShop',
  storageReference: 'REF80',
  merchantName: 'Stored Laundry',
  shopAddress: 'Private shop address',
  feeTotal: 10000,
  feePaid: 0,
  feeOutstanding: 10000,
  canRecordIntake: false,
  canRequestReturn: false,
  canCancelReturn: false,
  referenceIssuedAt: '2026-12-01T00:00:00Z',
  intakeAt: '2026-12-01T00:00:00Z'
}
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  storageApi.filter.mockResolvedValue({
    list: [row],
    total: 1,
    totalPages: 1
  })
  storageApi.hasPending.mockReturnValue(false)
  authApi.logout.mockResolvedValue({})
})
it.each(['Admin', 'Merchant'])('shows scoped storage rows and their details for %s', async role => {
  render(<MemoryRouter>
    <StorageWorkspace role={role} />
  </MemoryRouter>)
  await screen.findByText('WGSTORAGE80')
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('storageList.actions', {
      code: row.orderCode
    }),
    exact: false
  }))
  fireEvent.click(await screen.findByRole('menuitem', {
    name: i18n.t('customer.orders.details'),
    exact: true
  }))
  expect(await screen.findByRole('dialog')).toHaveTextContent('Private shop address')
  fireEvent.click(screen.getAllByRole('button', {
    name: i18n.t('common.close'),
    exact: true
  }).at(-1))
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('customer.orders.refresh'),
    exact: true
  }))
  await waitFor(() => expect(storageApi.filter).toHaveBeenCalledTimes(2))
})
it('retries storage reads without rendering fictitious stock', async () => {
  storageApi.filter.mockRejectedValueOnce(new Error('common.somethingWentWrongPleaseTryAgain'))
  render(<MemoryRouter>
    <StorageWorkspace role="Admin" />
  </MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', {
    name: i18n.t('common.tryAgain')
  }))
  await screen.findByText('WGSTORAGE80')
  expect(storageApi.filter).toHaveBeenCalledTimes(2)
})
it.each([true, false])('RoleHome confirms logout before clearing identity, success=%s', async success => {
  if (!success) {
    authApi.logout.mockRejectedValue(new Error('common.somethingWentWrongPleaseTryAgain'))
  }
  const store = configureStore({
    reducer: {
      auth
    },
    preloadedState: {
      auth: {
        user: {
          id: 'user80',
          fullName: 'Test User',
          email: 'test@example.test',
          role: 'Merchant'
        },
        refreshToken: 'refresh'
      }
    }
  })
  render(<Provider store={store}>
    <RoleHome
      title="Role workspace"
      description="Test role workspace"
    >
      <p>Work content</p>
    </RoleHome>
  </Provider>)
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('common.signOut')
  }))
  await waitFor(() => expect(authApi.logout).toHaveBeenCalledWith('refresh'))
  if (success) {
    await waitFor(() => expect(store.getState().auth.user).toBeNull())
  } else {
    await screen.findByRole('alert')
    expect(store.getState().auth.user).not.toBeNull()
  }
})
