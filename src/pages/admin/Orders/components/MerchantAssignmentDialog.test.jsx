import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { ORDER_STATUSES } from '~/utils/config/constants'
import { adminOrderApi as api } from '~/apis/admin/adminOrderApi'
import MerchantAssignmentDialog from './MerchantAssignmentDialog'
vi.mock('~/apis/admin/adminOrderApi', () => ({
  adminOrderApi: {
    detail: vi.fn(),
    candidates: vi.fn(),
    suggest: vi.fn(),
    assignMerchant: vi.fn(),
    autoAssign: vi.fn()
  }
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn()
  }
}))
const order = {
    id: 'order',
    orderCode: 'WGTEST',
    revision: 1,
    status: ORDER_STATUSES.DEPOSITED,
    merchantId: null
  },
  merchant = {
    merchantId: 'merchant',
    businessName: 'Test Laundry',
    currentLoad: 1,
    maxCapacity: 5,
    commissionRate: 20,
    priority: 1,
    score: 10,
    distanceKm: 2
  }
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  api.detail.mockResolvedValue(order)
  api.candidates.mockResolvedValue({
    order,
    merchants: [merchant]
  })
  api.suggest.mockResolvedValue([{
    orderId: 'order',
    orderCode: 'WGTEST',
    suggested: merchant
  }])
  api.assignMerchant.mockResolvedValue({})
  api.autoAssign.mockResolvedValue({})
})
const mount = async (bulk = false) => {
  const cb = {
    onClose: vi.fn(),
    onSaved: vi.fn()
  }
  render(<MerchantAssignmentDialog
    {...bulk ? {
      ids: ['order']
    } : {
      id: 'order'
    }}
    {...cb}
  />)
  await screen.findByText('Test Laundry')
  if (!bulk) {
    fireEvent.click(screen.getByRole('radio'))
  }
  return cb
}
const send = bulk => fireEvent.click(screen.getByRole('button', {
  name: i18n.t(bulk ? 'admin.orderManagement.confirmBatch' : 'admin.orderManagement.confirmAssign', {
    count: 1
  }),
  exact: true
}))
it.each([false, true])('assigns the reviewed commission and revision, bulk=%s', async bulk => {
  const cb = await mount(bulk)
  send(bulk)
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  if (bulk) {
    expect(api.autoAssign).toHaveBeenCalledWith([{
      orderId: 'order',
      merchantId: 'merchant',
      expectedRevision: 1,
      expectedCommissionRate: 20
    }])
  } else {
    expect(api.assignMerchant).toHaveBeenCalledWith('order', 'merchant', expect.objectContaining({
      expectedRevision: 1,
      expectedCommissionRate: 20
    }))
  }
})
it.each(['revision', 'capacity', 'commission', 'missing'])('blocks assignment when %s changes after review', async reason => {
  await mount()
  if (reason === 'revision') {
    api.detail.mockResolvedValue({
      ...order,
      revision: 2
    })
  } else {
    api.candidates.mockResolvedValue({
      merchants: reason === 'missing' ? [] : [{
        ...merchant,
        ...(reason === 'capacity' ? {
          currentLoad: 5
        } : {
          commissionRate: 30
        })
      }]
    })
  }
  send(false)
  await screen.findByRole('alert')
  expect(api.assignMerchant).not.toHaveBeenCalled()
})
it.each([400, 409, 500])('handles assignment failure %s without claiming success', async status => {
  api.assignMerchant.mockRejectedValue({
    response: {
      status,
      data: {
        message: 'common.somethingWentWrongPleaseTryAgain'
      }
    }
  })
  const cb = await mount()
  send(false)
  await screen.findByRole('alert')
  expect(cb.onSaved).not.toHaveBeenCalled()
  if (status >= 409) {
    expect(screen.getByRole('button', {
      name: i18n.t('admin.orderManagement.confirmAssign', {
        count: 1
      }),
      exact: true
    })).toBeDisabled()
  }
})
it('shows empty candidates without enabling assignment', async () => {
  api.candidates.mockResolvedValue({
    merchants: []
  })
  render(<MerchantAssignmentDialog
    id="order"
    onClose={vi.fn()}
    onSaved={vi.fn()}
  />)
  await screen.findByText(i18n.t('admin.orderManagement.noCandidate'))
  expect(api.assignMerchant).not.toHaveBeenCalled()
})
