import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { adminFinanceApi as api } from '~/apis/admin/adminFinanceApi'
import { adminOperation } from '~/apis/admin/adminWrite'
import CommissionReview from './CommissionReview'
vi.mock('~/apis/admin/adminFinanceApi', () => ({
  adminFinanceApi: {
    commissionReview: vi.fn(),
    reconcile: vi.fn()
  }
}))
vi.mock('~/apis/admin/adminWrite', async original => ({
  ...(await original()),
  adminOperation: vi.fn()
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    success: vi.fn()
  }
}))
const row = {
  orderId: 'order',
  orderCode: 'WG-REVIEW',
  merchantName: 'Review Laundry',
  appliedRate: null,
  collectedLaundryAmount: 100000,
  reason: 'MissingSnapshot',
  inSettlement: false
}
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  api.commissionReview.mockResolvedValue({
    items: [row],
    total: 1
  })
  api.reconcile.mockResolvedValue({
    data: {
      succeeded: true,
      data: {
        orderId: 'order'
      }
    }
  })
})
const open = async () => {
  render(<MemoryRouter>
    <CommissionReview merchantId="merchant" />
  </MemoryRouter>)
  await screen.findByText('WG-REVIEW')
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('admin.reconcile.title'),
    exact: true
  }))
  return within(screen.getByRole('dialog'))
}
const confirm = dialog => fireEvent.click(dialog.getByRole('button', {
  name: i18n.t('common.confirm'),
  exact: true
}))
const fill = dialog => {
  fireEvent.change(dialog.getByRole('spinbutton'), {
    target: {
      value: '0'
    }
  })
  fireEvent.change(dialog.getByRole('textbox'), {
    target: {
      value: ' Signed contract confirms zero commission '
    }
  })
  fireEvent.click(dialog.getByRole('checkbox'))
}
it('requires evidence and confirmation, accepts zero commission and reloads after success', async () => {
  const d = await open()
  confirm(d)
  await waitFor(() => expect(document.querySelector('[aria-invalid="true"]')).not.toBeNull())
  expect(api.reconcile).not.toHaveBeenCalled()
  fill(d)
  confirm(d)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(api.reconcile).toHaveBeenCalledWith('order', expect.objectContaining({
    rate: 0,
    evidence: 'Signed contract confirms zero commission',
    expectedRate: null,
    expectedMissing: true,
    operationId: expect.any(String)
  }))
  expect(api.commissionReview).toHaveBeenCalledTimes(2)
})
it.each([400, 409, 500])('handles reconcile error %s and preserves uncertain-operation lookup', async status => {
  api.reconcile.mockRejectedValue({
    response: {
      status,
      data: {
        message: 'common.somethingWentWrongPleaseTryAgain'
      }
    }
  })
  const d = await open()
  fill(d)
  confirm(d)
  await screen.findByRole('alert')
  if (status === 500) {
    expect(d.getByRole('button', {
      name: i18n.t('admin.sync.checkResult')
    })).toBeEnabled()
    expect(api.reconcile).toHaveBeenCalledOnce()
  } else if (status === 409) {
    expect(d.getByRole('button', {
      name: i18n.t('common.confirm'),
      exact: true
    })).toBeDisabled()
  }
})
it.each([true, false])('recovers only a completed operation scoped to the same order, matching=%s', async matching => {
  api.reconcile.mockRejectedValue(new Error('offline'))
  adminOperation.mockResolvedValue({
    state: 'Completed',
    action: 'ReconcileCommission',
    resourceId: matching ? 'order' : 'other',
    result: {
      succeeded: true,
      data: {
        orderId: 'order'
      }
    }
  })
  const d = await open()
  fill(d)
  confirm(d)
  fireEvent.click(await d.findByRole('button', {
    name: i18n.t('admin.sync.checkResult')
  }))
  await waitFor(() => expect(adminOperation).toHaveBeenCalledOnce())
  if (matching) {
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  } else {
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  }
  expect(api.reconcile).toHaveBeenCalledOnce()
})
it('does not enable reconciliation for orders already included in settlement', async () => {
  api.commissionReview.mockResolvedValue({
    items: [{
      ...row,
      inSettlement: true
    }],
    total: 1
  })
  render(<MemoryRouter>
    <CommissionReview />
  </MemoryRouter>)
  expect(await screen.findByRole('button', {
    name: i18n.t('admin.reconcile.locked')
  })).toBeDisabled()
})
