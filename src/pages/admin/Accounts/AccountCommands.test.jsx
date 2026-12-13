import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { accountOperations, adminAccountApi as api } from '~/apis/admin/adminAccountApi'
import AccountActionDialog from './AccountActionDialog'
import AccountEmailDialog from './AccountEmailDialog'
vi.mock('~/apis/admin/adminAccountApi', async original => {
  const actual = await original()
  return {
    ...actual,
    accountOperations: {
      ...actual.accountOperations,
      send: vi.fn()
    },
    adminAccountApi: {
      ...actual.adminAccountApi,
      preview: vi.fn(),
      emailChallenge: vi.fn()
    }
  }
})
const account = {
  id: 'account',
  fullName: 'Review User',
  email: 'old@example.test',
  role: 'Customer',
  revision: 7,
  permissions: [],
  obligations: {
    openOrders: 0
  },
  capabilities: {
    canLock: true,
    canUnlock: true,
    canDelete: true,
    canRestore: true,
    canManagePermissions: true,
    requiresReauthentication: false
  }
}
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  accountOperations.send.mockResolvedValue({})
  api.preview.mockResolvedValue({
    items: [{
      id: 'account',
      fullName: account.fullName,
      found: true,
      canApply: true,
      revision: 7,
      reasonCodes: []
    }]
  })
  api.emailChallenge.mockResolvedValue({
    newEmail: 'new@example.test',
    expiresAt: new Date(Date.now() + 120000).toISOString()
  })
})
const mount = (Component, props = {}) => {
  const cb = {
    onClose: vi.fn(),
    onSaved: vi.fn()
  }
  render(<Component
    account={account}
    {...cb}
    {...props}
  />)
  return cb
}
const submit = () => fireEvent.submit(document.querySelector('form'))
const reason = () => fireEvent.change(screen.getByRole('textbox', {
  name: i18n.t('accounts.fields.reason')
}), {
  target: {
    value: ' Reviewed evidence '
  }
})
it.each(['Lock', 'Unlock', 'SoftDelete', 'Restore', 'Permissions'])('sends the guarded %s account command', async action => {
  const cb = mount(AccountActionDialog, {
    action
  })
  await screen.findByText(account.email)
  if (!['Unlock', 'Restore'].includes(action)) {
    reason()
  }
  submit()
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(accountOperations.send).toHaveBeenCalledWith(expect.objectContaining({
    action,
    resourceId: account.id,
    body: expect.objectContaining({
      expectedRevision: 7
    })
  }))
})
it('requires a reason and explicit confirmation for open orders', async () => {
  mount(AccountActionDialog, {
    action: 'Lock',
    account: {
      ...account,
      obligations: {
        openOrders: 2
      }
    }
  })
  await screen.findByText(account.email)
  submit()
  await screen.findAllByRole('alert')
  expect(accountOperations.send).not.toHaveBeenCalled()
  reason()
  submit()
  await screen.findAllByRole('alert')
  fireEvent.click(screen.getByRole('checkbox'))
  submit()
  await waitFor(() => expect(accountOperations.send).toHaveBeenCalledOnce())
  expect(accountOperations.send.mock.calls[0][0].body.confirm).toBe(true)
})
it('rechecks confirmation when the server reports new open obligations', async () => {
  accountOperations.send.mockRejectedValueOnce({
    response: {
      status: 400,
      data: {
        meta: {
          code: 'ConfirmationRequired'
        }
      }
    }
  })
  mount(AccountActionDialog, {
    action: 'Lock'
  })
  await screen.findByText(account.email)
  reason()
  submit()
  fireEvent.click(await screen.findByRole('checkbox'))
  submit()
  await waitFor(() => expect(accountOperations.send).toHaveBeenCalledTimes(2))
})
it('submits bulk revisions only for found identities and preserves explicit intent', async () => {
  api.preview.mockResolvedValue({
    items: [{
      id: 'account',
      fullName: account.fullName,
      found: true,
      canApply: true,
      revision: 7,
      reasonCodes: [],
      openOrders: 1
    }, {
      id: 'missing',
      found: false,
      canApply: false,
      reasonCodes: ['NotFound']
    }]
  })
  const cb = mount(AccountActionDialog, {
    ids: ['account', 'missing'],
    identities: [account],
    action: 'Unlock'
  })
  await screen.findByText(account.fullName)
  submit()
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(accountOperations.send.mock.calls[0][0]).toEqual(expect.objectContaining({
    action: 'Batch',
    ids: ['account'],
    body: expect.objectContaining({
      items: [{
        id: 'account',
        expectedRevision: 7
      }],
      action: 'Unlock'
    })
  }))
})
it('disables a single action when the server capability is denied', async () => {
  mount(AccountActionDialog, {
    action: 'Lock',
    account: {
      ...account,
      capabilities: {
        ...account.capabilities,
        canLock: false
      }
    }
  })
  await screen.findByText(account.email)
  expect(screen.getByRole('button', {
    name: i18n.t('accounts.confirm'),
    exact: true
  })).toBeDisabled()
  expect(accountOperations.send).not.toHaveBeenCalled()
})
it.each([409, 500])('locks account action after failure %s', async status => {
  accountOperations.send.mockRejectedValue({
    uncertain: status === 500,
    response: {
      status,
      data: {
        meta: {
          code: 'RevisionConflict'
        }
      }
    }
  })
  mount(AccountActionDialog, {
    action: 'Unlock'
  })
  await screen.findByText(account.email)
  submit()
  await screen.findAllByRole('alert')
  expect(screen.getByRole('button', {
    name: i18n.t('accounts.confirm'),
    exact: true
  })).toBeDisabled()
  expect(accountOperations.send).toHaveBeenCalledOnce()
})
const email = async () => {
  const cb = mount(AccountEmailDialog)
  fireEvent.change(document.querySelector('input[name="newEmail"]'), {
    target: {
      value: 'new@example.test'
    }
  })
  submit()
  await screen.findByLabelText(i18n.t('accounts.fields.code'), {
    exact: false
  })
  return cb
}
it('validates email, requests a challenge and confirms only its scoped address', async () => {
  const cb = await email()
  expect(api.emailChallenge).toHaveBeenCalledWith('account', {
    expectedRevision: 7,
    newEmail: 'new@example.test'
  })
  submit()
  await screen.findAllByRole('alert')
  expect(accountOperations.send).not.toHaveBeenCalled()
  fireEvent.change(document.querySelector('input[name="code"]'), {
    target: {
      value: '123456'
    }
  })
  submit()
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(accountOperations.send).toHaveBeenCalledWith(expect.objectContaining({
    action: 'EmailChange',
    body: {
      expectedRevision: 7,
      newEmail: 'new@example.test',
      code: '123456'
    }
  }))
})
it('rejects an expired email challenge without confirming it', async () => {
  api.emailChallenge.mockResolvedValue({
    newEmail: 'new@example.test',
    expiresAt: '2020-01-01T00:00:00Z'
  })
  await email()
  fireEvent.change(document.querySelector('input[name="code"]'), {
    target: {
      value: '123456'
    }
  })
  submit()
  await screen.findAllByRole('alert')
  expect(accountOperations.send).not.toHaveBeenCalled()
})
it.each([0, 429, 400])('handles email challenge failure %s without issuing a duplicate', async status => {
  api.emailChallenge.mockRejectedValue(status ? {
    response: {
      status,
      data: {
        message: 'common.somethingWentWrongPleaseTryAgain'
      }
    }
  } : new Error('offline'))
  mount(AccountEmailDialog)
  fireEvent.change(document.querySelector('input[name="newEmail"]'), {
    target: {
      value: 'new@example.test'
    }
  })
  submit()
  await screen.findAllByRole('alert')
  expect(accountOperations.send).not.toHaveBeenCalled()
  if (!status) {
    expect(screen.getByRole('button', {
      name: i18n.t('accounts.sendCode')
    })).toBeDisabled()
    submit()
    await act(async () => {})
    expect(api.emailChallenge).toHaveBeenCalledOnce()
  }
})
