import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import i18n from '~/i18n'
import auth from '~/redux/auth/authSlice'
import { adminAccountApi as api } from '~/apis/admin/adminAccountApi'
import AccountsPage from './AccountsPage'
const state = vi.hoisted(() => ({
  pending: []
}))
vi.mock('~/apis/admin/adminAccountApi', () => ({
  adminAccountApi: {
    list: vi.fn(),
    summary: vi.fn(),
    detail: vi.fn()
  },
  accountOperations: {
    subscribe: () => () => {},
    snapshot: () => state.pending,
    blocked: () => false,
    check: vi.fn()
  }
}))
vi.mock('./AccountEditor', () => ({
  default: ({
    account,
    onSaved,
    onClose
  }) => (
    <div>
      <button onClick={() => onSaved({
        ...account,
        id: account?.id || 'new',
        fullName: 'Updated account'
      })}
      >
        Save editor
      </button>
      <button onClick={onClose}>Close editor</button>
    </div>
  )
}))
vi.mock('./AccountDetails', () => ({
  default: ({
    account,
    onClose
  }) => (
    <button onClick={onClose}>
      {`Close details ${account.fullName}`}
    </button>
  )
}))
vi.mock('./AccountActionDialog', () => ({
  default: ({
    account,
    ids,
    onSaved,
    onClose
  }) => (
    <div>
      <button onClick={() => onSaved(ids ? {
        totals: {
          failed: 1,
          skipped: 0
        },
        items: [{
          id: 'one',
          fullName: 'First user',
          succeeded: false,
          outcome: 'Failed'
        }]
      } : {
        ...account
      })}
      >
        Save action
      </button>
      <button onClick={onClose}>Close action</button>
    </div>
  )
}))
vi.mock('./AccountEmailDialog', () => ({
  default: ({
    account,
    onSaved
  }) => (
    <button onClick={() => onSaved({
      ...account,
      email: 'updated@example.test'
    })}
    >
      Save email
    </button>
  )
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn()
  }
}))
const caps = {
    canEdit: true,
    canChangeEmail: true,
    canLock: true,
    canUnlock: true,
    canDelete: true,
    canRestore: true,
    canManagePermissions: true
  },
  row = {
    id: 'one',
    fullName: 'First user',
    email: 'first@example.test',
    role: 'Customer',
    isActive: true,
    isDeleted: false,
    revision: 1,
    capabilities: caps
  },
  rows = [row, {
    ...row,
    id: 'two',
    fullName: 'Second user',
    email: 'second@example.test'
  }]
beforeEach(async () => {
  vi.resetAllMocks()
  state.pending = []
  await i18n.changeLanguage('en')
  api.list.mockResolvedValue({
    items: rows,
    total: 2,
    page: 1,
    take: 20
  })
  api.summary.mockResolvedValue({
    total: 2,
    active: 2,
    locked: 0,
    deleted: 0
  })
  api.detail.mockImplementation(async id => ({
    ...row,
    id,
    permissions: ['Accounts.ManageAdmins', 'Accounts.ReadDeleted', 'Accounts.Restore']
  }))
})
const open = async () => {
  const store = configureStore({
    reducer: {
      auth
    },
    preloadedState: {
      auth: {
        user: {
          id: 'one',
          role: 'Admin',
          fullName: 'First user'
        },
        accessToken: 'access'
      }
    }
  })
  const profile = {
    data: {
      id: 'admin'
    },
    retry: vi.fn()
  }
  render(<Provider store={store}>
    <MemoryRouter>
      <Routes>
        <Route element={(
          <Outlet context={{
            profile
          }}
          />
        )}
        >
          <Route
            path="*"
            element={<AccountsPage />}
          />
        </Route>
      </Routes>
    </MemoryRouter>
  </Provider>)
  await screen.findByText('first@example.test')
  return store
}
const menu = async action => {
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('accounts.actionsFor', {
      name: 'First user'
    })
  }))
  fireEvent.click(await screen.findByRole('menuitem', {
    name: i18n.t(`accounts.actions.${action}`),
    exact: true
  }))
}
it('opens an account record and returns to the unchanged list', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', {
    name: 'First user',
    exact: true
  }))
  fireEvent.click(await screen.findByRole('button', {
    name: 'Close details First user'
  }))
  expect(screen.getByText('first@example.test')).toBeInTheDocument()
})
it.each(['Edit', 'ChangeEmail', 'Lock', 'Unlock', 'SoftDelete', 'Restore', 'Permissions'])('opens %s only after fetching current capabilities, then refreshes on save', async action => {
  const store = await open()
  await menu(action)
  const label = action === 'Edit' ? 'Save editor' : action === 'ChangeEmail' ? 'Save email' : 'Save action'
  fireEvent.click(await screen.findByRole('button', {
    name: label
  }))
  await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2))
  if (action === 'Edit') {
    expect(store.getState().auth.user.fullName).toBe('Updated account')
  }
})
it('blocks a modal when its capability has been revoked after rendering the row', async () => {
  await open()
  api.detail.mockResolvedValue({
    ...row,
    capabilities: {
      ...caps,
      canLock: false
    }
  })
  await menu('Lock')
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('accounts.actionUnavailable'))
  expect(screen.queryByRole('button', {
    name: 'Save action'
  })).not.toBeInTheDocument()
})
it('selects all rows, clears selection and displays partial batch results after save', async () => {
  await open()
  fireEvent.click(screen.getByRole('checkbox', {
    name: i18n.t('accounts.selectPage')
  }))
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('accounts.clearSelection')
  }))
  expect(screen.getByRole('checkbox', {
    name: i18n.t('accounts.selectPage')
  })).not.toBeChecked()
  fireEvent.click(screen.getByRole('checkbox', {
    name: i18n.t('accounts.selectPage')
  }))
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('accounts.bulk'),
    exact: true
  }))
  fireEvent.click(await screen.findByRole('button', {
    name: 'Save action'
  }))
  await screen.findByText(i18n.t('accounts.batchDone'))
  expect(api.list).toHaveBeenCalledTimes(2)
})
it('opens a create form and reloads records only after it reports success', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('accounts.create'),
    exact: true
  }))
  fireEvent.click(await screen.findByRole('button', {
    name: 'Save editor'
  }))
  await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2))
})
