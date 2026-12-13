import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import CategoriesPage from '~/pages/admin/Categories/CategoriesPage'
import ServicesPage from '~/pages/admin/Services/ServicesPage'
import PromotionsPage from '~/pages/admin/Promotions/PromotionsPage'
import { adminCategoryApi as categories } from '~/apis/admin/adminCategoryApi'
import { adminServiceApi as services } from '~/apis/admin/adminServiceApi'
import { adminPromotionApi as promotions } from '~/apis/admin/adminPromotionApi'
vi.mock('~/apis/admin/adminCategoryApi', () => ({
  adminCategoryApi: {
    filter: vi.fn(),
    summary: vi.fn(),
    pending: vi.fn()
  }
}))
vi.mock('~/apis/admin/adminServiceApi', () => ({
  adminServiceApi: {
    catalog: vi.fn(),
    summary: vi.fn(),
    detail: vi.fn(),
    service: vi.fn(),
    merchants: vi.fn()
  }
}))
vi.mock('~/apis/admin/adminPromotionApi', () => ({
  adminPromotionApi: {
    list: vi.fn(),
    summary: vi.fn(),
    detail: vi.fn()
  }
}))
vi.mock('~/apis/categories/categoryLookupApi', () => ({
  categoryLookup: vi.fn(async () => [])
}))
vi.mock('~/pages/admin/Categories/CategoryDialog', () => ({
  default: ({
    onSaved,
    onClose
  }) => (
    <div>
      <button onClick={onSaved}>Save child</button>
      <button onClick={onClose}>Close child</button>
    </div>
  )
}))
vi.mock('~/pages/admin/Services/components/ServiceEditor', () => ({
  default: ({
    onSaved,
    onClose
  }) => (
    <div>
      <button onClick={onSaved}>Save child</button>
      <button onClick={onClose}>Close child</button>
    </div>
  )
}))
vi.mock('~/pages/admin/Services/components/ServiceRecordDialog', () => ({
  default: ({
    onSaved,
    onClose
  }) => (
    <div>
      <button onClick={onSaved}>Save child</button>
      <button onClick={onClose}>Close child</button>
    </div>
  )
}))
vi.mock('~/pages/admin/Services/components/ServiceBulkDialog', () => ({
  default: ({
    onSaved,
    onClose
  }) => (
    <div>
      <button onClick={onSaved}>Save child</button>
      <button onClick={onClose}>Close child</button>
    </div>
  )
}))
vi.mock('~/pages/admin/Promotions/components/PromotionEditor', () => ({
  default: ({
    onSaved,
    onClose
  }) => (
    <div>
      <button onClick={onSaved}>Save child</button>
      <button onClick={onClose}>Close child</button>
    </div>
  )
}))
vi.mock('~/pages/admin/Promotions/components/PromotionDialog', () => ({
  default: ({
    onSaved,
    onClose
  }) => (
    <div>
      <button onClick={onSaved}>Save child</button>
      <button onClick={onClose}>Close child</button>
    </div>
  )
}))
vi.mock('~/pages/admin/Promotions/components/PromotionBulkDialog', () => ({
  default: ({
    onSaved,
    onClose
  }) => (
    <div>
      <button onClick={onSaved}>Save child</button>
      <button onClick={onClose}>Close child</button>
    </div>
  )
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn()
  }
}))
const row = {
  id: '11111111-1111-4111-8111-111111111111',
  version: 'v1',
  code: 'TEST80',
  name: 'Test catalog80',
  isActive: true,
  canEdit: true,
  canChangeStatus: true,
  canDelete: true,
  canChangeAvailability: true,
  approvalStatus: 2,
  categoryIsActive: true,
  categoryName: 'Test category',
  unit: 'kg',
  unitPrice: 20000,
  estimatedDurationHours: 24,
  imageUrls: [],
  usedCount: 0,
  discountType: 1,
  discountValue: 20,
  minOrderAmount: 0,
  status: 1,
  serviceCount: 1,
  pendingProposalCount: 0
}
const cases = [['category', CategoriesPage, categories, 'filter', 'categories'], ['service', ServicesPage, services, 'catalog', 'admin.services'], ['promotion', PromotionsPage, promotions, 'list', 'admin.promotions']]
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  categories.pending.mockReturnValue([])
  for (const [,, api, method] of cases) {
    api[method].mockResolvedValue({
      list: [row],
      total: 1,
      currentPage: 1,
      totalPages: 1
    })
    api.summary.mockResolvedValue({
      total: 1,
      active: 1,
      inactive: 0,
      pending: 0,
      approved: 1,
      rejected: 0
    })
    api.detail?.mockResolvedValue(row)
  }
  services.merchants.mockResolvedValue([])
  services.service.mockResolvedValue(row)
})
const open = async (Page, kind) => {
  render(<MemoryRouter>
    <Page />
  </MemoryRouter>)
  await screen.findByText(kind === 'promotion' ? row.code : row.name)
}
it.each(cases)('%s create can be closed without a reload, and saving refreshes records', async (kind, Page, api, method, prefix) => {
  await open(Page, kind)
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t(`${prefix}.create`),
    exact: true
  }))
  fireEvent.click(await screen.findByRole('button', {
    name: 'Close child'
  }))
  expect(api[method]).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t(`${prefix}.create`),
    exact: true
  }))
  fireEvent.click(await screen.findByRole('button', {
    name: 'Save child'
  }))
  await waitFor(() => expect(api[method]).toHaveBeenCalledTimes(2))
})
it.each(cases)('%s edit reads its current record before opening the editor', async (kind, Page, api, method, prefix) => {
  await open(Page, kind)
  const actionKey = kind === 'category' ? 'categories.rowActions' : `${prefix}.actionsFor`
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t(actionKey, {
      name: row.name,
      code: row.code
    })
  }))
  fireEvent.click(await screen.findByRole('menuitem', {
    name: i18n.t(`${prefix}.edit`),
    exact: true
  }))
  fireEvent.click(await screen.findByRole('button', {
    name: 'Save child'
  }))
  await waitFor(() => expect(api[method]).toHaveBeenCalledTimes(2))
  if (kind !== 'category') {
    expect(api[kind === 'service' ? 'service' : 'detail']).toHaveBeenCalledWith(row.id)
  }
})
it.each(cases)('%s selection is cleared and batch save refreshes the current result', async (kind, Page, api, method, prefix) => {
  await open(Page, kind)
  const selectKey = kind === 'promotion' ? `${prefix}.bulk.selectPage` : `${prefix}.selectPage`,
    clearKey = kind === 'promotion' ? `${prefix}.bulk.clear` : `${prefix}.clearSelection`
  fireEvent.click(screen.getByRole('checkbox', {
    name: i18n.t(selectKey)
  }))
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t(clearKey)
  }))
  expect(screen.getByRole('checkbox', {
    name: i18n.t(selectKey)
  })).not.toBeChecked()
  fireEvent.click(screen.getByRole('checkbox', {
    name: i18n.t(selectKey)
  }))
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t(kind === 'promotion' ? `${prefix}.bulk.title` : `${prefix}.bulk`),
    exact: true
  }))
  fireEvent.click(await screen.findByRole('button', {
    name: 'Save child'
  }))
  await waitFor(() => expect(api[method]).toHaveBeenCalledTimes(2))
})
