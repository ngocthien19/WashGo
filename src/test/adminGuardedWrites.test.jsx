import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { adminOrderApi } from '~/apis/admin/adminOrderApi'
import { adminMerchantApi } from '~/apis/admin/adminMerchantApi'
import CancelExpiredDialog from '~/pages/admin/Orders/components/CancelExpiredDialog'
import MerchantDialog from '~/pages/admin/Merchants/components/MerchantDialogs'
vi.mock('~/apis/admin/adminOrderApi', () => ({
  adminOrderApi: {
    cancellationQuote: vi.fn(),
    cancelExpired: vi.fn()
  }
}))
vi.mock('~/apis/admin/adminMerchantApi', () => ({
  adminMerchantApi: {
    detail: vi.fn(),
    status: vi.fn()
  }
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn()
  }
}))
const quote = {
    orderId: 'order80',
    revision: 2,
    status: 1,
    canCancel: true,
    paidAmount: 80000,
    feeAmount: 0,
    refundAmount: 80000,
    refundPoints: 100,
    feeOutstanding: 0,
    depositDeadline: '2026-12-01T00:00:00Z'
  },
  merchant = {
    id: 'merchant80',
    version: 'v1',
    businessName: 'Test Laundry80',
    email: 'merchant@example.test',
    status: 1,
    unfinishedOrders: 2,
    imageUrls: []
  }
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  adminOrderApi.cancellationQuote.mockResolvedValue(quote)
  adminOrderApi.cancelExpired.mockResolvedValue({})
  adminMerchantApi.detail.mockResolvedValue(merchant)
  adminMerchantApi.status.mockResolvedValue({})
})
const openCancel = async () => {
  const saved = vi.fn()
  render(<CancelExpiredDialog
    id="order80"
    onClose={vi.fn()}
    onSaved={saved}
  />)
  await screen.findByRole('textbox')
  return saved
}
const fillCancel = () => {
  fireEvent.change(screen.getByRole('textbox'), {
    target: {
      value: ' Deposit deadline exceeded '
    }
  })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.submit(document.querySelector('form'))
}
it('requires a reason and checked confirmation before cancelling an expired deposit', async () => {
  const saved = await openCancel()
  fireEvent.submit(document.querySelector('form'))
  await screen.findAllByRole('alert')
  expect(adminOrderApi.cancelExpired).not.toHaveBeenCalled()
  fillCancel()
  await waitFor(() => expect(saved).toHaveBeenCalledOnce())
  expect(adminOrderApi.cancelExpired).toHaveBeenCalledWith(quote, 'Deposit deadline exceeded')
})
it.each(['revision', 'amount', 'permission'])('does not cancel when the current quote changes: %s', async type => {
  await openCancel()
  adminOrderApi.cancellationQuote.mockResolvedValue({
    ...quote,
    ...(type === 'revision' ? {
      revision: 3
    } : type === 'amount' ? {
      refundAmount: 70000
    } : {
      canCancel: false
    })
  })
  fillCancel()
  await screen.findAllByRole('alert')
  expect(adminOrderApi.cancelExpired).not.toHaveBeenCalled()
  expect(screen.getByRole('button', {
    name: i18n.t('admin.sync.cancelExpired'),
    exact: true
  })).toBeDisabled()
})
it.each([400, 409, 500])('reports expired-cancellation failure %s and blocks unknown results', async status => {
  adminOrderApi.cancelExpired.mockRejectedValue({
    response: {
      status,
      data: {
        message: 'common.somethingWentWrongPleaseTryAgain'
      }
    }
  })
  const saved = await openCancel()
  fillCancel()
  await screen.findAllByRole('alert')
  expect(saved).not.toHaveBeenCalled()
  if (status !== 400) {
    expect(screen.getByRole('button', {
      name: i18n.t('admin.sync.cancelExpired'),
      exact: true
    })).toBeDisabled()
  }
})
const openMerchant = async patch => {
  adminMerchantApi.detail.mockResolvedValue({
    ...merchant,
    ...patch
  })
  const saved = vi.fn()
  render(<MerchantDialog
    kind="status"
    id="merchant80"
    onClose={vi.fn()}
    onSaved={saved}
  />)
  await screen.findByText(merchant.email)
  return saved
}
it.each([true, false])('locks or unlocks the Merchant with its reviewed version, locking=%s', async locking => {
  const saved = await openMerchant({
    status: locking ? 1 : 3
  })
  if (locking) {
    fireEvent.submit(document.querySelector('form'))
    await act(async () => {})
    expect(adminMerchantApi.status).not.toHaveBeenCalled()
    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'Reviewed account violation'
      }
    })
    fireEvent.click(screen.getByRole('checkbox'))
  }
  fireEvent.submit(document.querySelector('form'))
  await waitFor(() => expect(saved).toHaveBeenCalledOnce())
  expect(adminMerchantApi.status).toHaveBeenCalledWith('merchant80', locking ? 3 : 1, locking ? 'Reviewed account violation' : null, locking, 'v1')
})
it.each(['stale', 'conflict', 'offline'])('preserves Merchant status when %s invalidates the command', async type => {
  const saved = await openMerchant({
    status: 3
  })
  if (type === 'stale') {
    adminMerchantApi.detail.mockResolvedValue({
      ...merchant,
      status: 3,
      version: 'v2'
    })
  } else {
    adminMerchantApi.status.mockRejectedValue(type === 'offline' ? new Error('offline') : {
      response: {
        status: 409
      }
    })
  }
  fireEvent.submit(document.querySelector('form'))
  await screen.findByRole('alert')
  expect(saved).not.toHaveBeenCalled()
  expect(screen.getByRole('button', {
    name: i18n.t('admin.merchants.confirm'),
    exact: true
  })).toBeDisabled()
})
