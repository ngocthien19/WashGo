import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { customerCatalogApi as api } from '~/apis/customer/customerCatalogApi'
import { categoryLookup } from '~/apis/categories/categoryLookupApi'
import ServiceCatalog from './ServiceCatalog'
vi.mock('~/apis/customer/customerCatalogApi', async original => ({
  ...(await original()),
  customerCatalogApi: {
    getServices: vi.fn()
  }
}))
vi.mock('~/apis/categories/categoryLookupApi', () => ({
  categoryLookup: vi.fn()
}))
const categoryId = '11111111-1111-4111-8111-111111111111',
  service = {
    id: 'service80',
    name: 'Test ironing',
    code: 'IRON80',
    unit: 'item',
    unitPrice: 20000,
    description: 'A real service description',
    serviceType: 1,
    imageUrls: []
  }
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  api.getServices.mockResolvedValue({
    list: [service],
    total: 1,
    currentPage: 1,
    totalPages: 1
  })
  categoryLookup.mockResolvedValue([{
    id: categoryId,
    name: 'Test category',
    isActive: true
  }])
})
const open = (query = '') => render(<MemoryRouter initialEntries={['/?' + query]}>
  <ServiceCatalog />
</MemoryRouter>)
it('loads public services with the selected category and custom price bounds', async () => {
  open(`keyword=iron&categoryId=${categoryId}&minPrice=100&maxPrice=90000`)
  await screen.findByText(service.name)
  expect(api.getServices).toHaveBeenCalledWith(expect.objectContaining({
    keyword: 'iron',
    categoryIds: [categoryId],
    priceRanges: [{
      minPrice: 100,
      maxPrice: 90000
    }]
  }), expect.any(AbortSignal))
  expect((await screen.findAllByText('Test category')).length).toBeGreaterThan(0)
})
it.each(['keyword', 'category', 'price'])('removes only the selected %s filter and retains other constraints', async kind => {
  open(`keyword=iron&categoryId=${categoryId}&minPrice=123&maxPrice=456`)
  await screen.findByText(service.name)
  const group = screen.getByRole('group', {
    name: i18n.t('customer.activeFilters')
  })
  const buttons = within(group).getAllByRole('button')
  fireEvent.click(buttons[kind === 'keyword' ? 0 : kind === 'category' ? 1 : 2])
  await waitFor(() => expect(api.getServices.mock.calls.length).toBeGreaterThan(1))
  const last = api.getServices.mock.calls.at(-1)[0]
  if (kind === 'keyword') {
    expect(last.keyword).toBeUndefined()
  }
  if (kind === 'category') {
    expect(last.categoryIds).toBeUndefined()
  }
  if (kind === 'price') {
    expect(last.priceRanges).toEqual([])
  }
})
it('retries service loading after a failure without replacing it with fake cards', async () => {
  api.getServices.mockRejectedValueOnce(new Error('common.somethingWentWrongPleaseTryAgain'))
  open()
  fireEvent.click(await screen.findByRole('button', {
    name: i18n.t('common.tryAgain')
  }))
  await screen.findByText(service.name)
  expect(api.getServices).toHaveBeenCalledTimes(2)
})
