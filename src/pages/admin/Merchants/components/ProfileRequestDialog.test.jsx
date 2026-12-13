import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { adminMerchantApi as api } from '~/apis/admin/adminMerchantApi'
import { privateDocumentApi } from '~/apis/files/privateDocumentApi'
import ProfileRequestDialog from './ProfileRequestDialog'
vi.mock('~/apis/admin/adminMerchantApi', () => ({
  adminMerchantApi: {
    request: vi.fn(),
    detail: vi.fn(),
    review: vi.fn()
  }
}))
vi.mock('~/apis/files/privateDocumentApi', () => ({
  privateDocumentApi: {
    read: vi.fn()
  }
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn()
  }
}))
const current = {
    baseMerchantVersion: 'v1',
    businessName: 'Old Laundry',
    address: 'Old address',
    phone: '0901234567',
    imageUrls: []
  },
  request = {
    id: 'request',
    version: 2,
    merchantId: 'merchant',
    merchantName: 'Old Laundry',
    status: 1,
    current,
    proposed: {
      ...current,
      businessName: 'New Laundry'
    },
    changedFields: ['businessName']
  }
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  api.request.mockResolvedValue(request)
  api.detail.mockResolvedValue({
    ...current,
    version: 'v1'
  })
  api.review.mockResolvedValue({})
  privateDocumentApi.read.mockResolvedValue({})
})
const open = async () => {
  const cb = {
    onClose: vi.fn(),
    onSaved: vi.fn()
  }
  render(<ProfileRequestDialog
    id="request"
    {...cb}
  />)
  await screen.findByText('New Laundry')
  return cb
}
it.each([true, false])('reviews a profile proposal after rechecking the captured state, approve=%s', async approve => {
  const cb = await open()
  if (!approve) {
    fireEvent.click(screen.getByRole('button', {
      name: i18n.t('admin.merchants.reject'),
      exact: true
    }))
    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'Invalid business evidence'
      }
    })
  }
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t(approve ? 'admin.merchants.approve' : 'admin.merchants.confirmReject'),
    exact: true
  }))
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api.review).toHaveBeenCalledWith('request', approve, approve ? '' : 'Invalid business evidence', 2)
})
it.each(['requestChanged', 'profileChanged', 'offline', 'conflict'])('does not approve an unsafe proposal after %s', async reason => {
  const cb = await open()
  if (reason === 'requestChanged') {
    api.request.mockResolvedValue({
      ...request,
      version: 3
    })
  }
  if (reason === 'profileChanged') {
    api.detail.mockResolvedValue({
      ...current,
      version: 'v2'
    })
  }
  if (reason === 'offline') {
    api.review.mockRejectedValue(new Error('offline'))
  }
  if (reason === 'conflict') {
    api.review.mockRejectedValue({
      response: {
        status: 409,
        data: {
          meta: {
            code: 'MerchantProfileChanged'
          }
        }
      }
    })
  }
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('admin.merchants.approve'),
    exact: true
  }))
  await screen.findByRole('alert')
  expect(cb.onSaved).not.toHaveBeenCalled()
  expect(screen.getByRole('button', {
    name: i18n.t('admin.merchants.approve'),
    exact: true
  })).toBeDisabled()
})
