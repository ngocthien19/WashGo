import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { adminPromotionApi as api } from '~/apis/admin/adminPromotionApi'
import PromotionEditor from './PromotionEditor'
import PromotionDialog from './PromotionDialog'
vi.mock('~/apis/admin/adminPromotionApi', () => ({
  adminPromotionApi: {
    detail: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    toggle: vi.fn(),
    statistics: vi.fn(),
    usages: vi.fn(),
    export: vi.fn()
  }
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn()
  }
}))
const value = {
  id: 'promotion',
  version: 3,
  code: 'TEST20',
  description: 'Test discount',
  discountType: 1,
  discountValue: 20,
  minOrderAmount: 0,
  maxDiscountAmount: 50000,
  usageLimit: 100,
  usageLimitPerCustomer: 1,
  usedCount: 2,
  isActive: true,
  canDelete: true,
  startAt: '2026-12-01T00:00:00Z',
  endAt: '2027-01-01T00:00:00Z',
  status: 1
}
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  api.detail.mockResolvedValue(value)
  for (const name of ['create', 'update', 'remove', 'toggle']) {
    api[name].mockResolvedValue({})
  }
  api.statistics.mockResolvedValue({
    usedCount: 2,
    totalDiscountAmount: 10000,
    revenue: 80000,
    paidRevenue: 80000,
    totalOrderAmount: 90000,
    daily: []
  })
  api.usages.mockResolvedValue({
    items: [],
    total: 0,
    currentPage: 1,
    totalPages: 0
  })
})
const editor = props => {
  const cb = {
    onClose: vi.fn(),
    onSaved: vi.fn()
  }
  render(<PromotionEditor
    {...cb}
    {...props}
  />)
  return cb
}
const submit = () => fireEvent.submit(document.querySelector('form'))
const change = (name, text) => fireEvent.change(document.querySelector(`input[name="${name}"]`), {
  target: {
    value: text
  }
})
it('creates a promotion only after valid code, price and dates are provided', async () => {
  const cb = editor()
  submit()
  await screen.findAllByRole('alert')
  expect(api.create).not.toHaveBeenCalled()
  for (const [key, text] of Object.entries({
    code: 'SAVE20',
    discountValue: '20',
    minOrderAmount: '0',
    startAt: '2026-12-01T07:00',
    endAt: '2027-01-01T07:00'
  })) {
    change(key, text)
  }
  submit()
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api.create).toHaveBeenCalledWith(expect.objectContaining({
    code: 'SAVE20',
    discountValue: 20,
    startAt: '2026-12-01T00:00:00.000Z'
  }))
})
it.each(['ok', 'stale', 'used', 'unknown', 'conflict'])('edits a promotion safely for outcome %s', async outcome => {
  if (outcome === 'stale') {
    api.detail.mockResolvedValue({
      ...value,
      version: 4
    })
  }
  if (outcome === 'unknown') {
    api.update.mockRejectedValue(new Error('offline'))
  }
  if (outcome === 'conflict') {
    api.update.mockRejectedValue({
      response: {
        status: 409
      }
    })
  }
  const cb = editor({
    value
  })
  change('description', 'Reviewed discount')
  if (outcome === 'used') {
    change('usageLimit', '1')
  }
  submit()
  if (outcome === 'ok') {
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
    expect(api.update).toHaveBeenCalledWith(expect.objectContaining({
      id: 'promotion',
      expectedVersion: 3,
      description: 'Reviewed discount'
    }))
  } else {
    await screen.findAllByRole('alert')
    expect(cb.onSaved).not.toHaveBeenCalled()
    if (['stale', 'used'].includes(outcome)) {
      expect(api.update).not.toHaveBeenCalled()
    }
  }
})
const dialog = async (kind, patch = {}) => {
  api.detail.mockResolvedValue({
    ...value,
    ...patch
  })
  const cb = {
    onClose: vi.fn(),
    onSaved: vi.fn()
  }
  render(<MemoryRouter>
    <PromotionDialog
      id="promotion"
      kind={kind}
      {...cb}
    />
  </MemoryRouter>)
  await screen.findByText(value.code)
  return cb
}
it.each(['delete', 'toggle'])('requires confirmation for promotion %s', async kind => {
  const cb = await dialog(kind, {
    usedCount: 0
  })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('admin.promotions.confirm'),
    exact: true
  }))
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api[kind === 'delete' ? 'remove' : 'toggle']).toHaveBeenCalledOnce()
})
it('prevents deleting a promotion already used by customers', async () => {
  await dialog('delete')
  expect(screen.getByRole('button', {
    name: i18n.t('admin.promotions.confirm'),
    exact: true
  })).toBeDisabled()
  expect(api.remove).not.toHaveBeenCalled()
})
it('loads promotion statistics only after selecting that tab', async () => {
  await dialog('detail')
  expect(api.statistics).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('tab', {
    name: i18n.t('admin.promotions.statistics')
  }))
  await waitFor(() => expect(api.statistics).toHaveBeenCalledOnce())
  expect(await screen.findByText(i18n.t('admin.promotions.revenueHint'))).toBeInTheDocument()
})
