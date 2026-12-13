import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { customerCatalogApi as api } from '~/apis/customer/customerCatalogApi'
import { customerReviewApi } from '~/apis/customer/customerReviewApi'
import HomePage from './HomePage'
vi.mock('~/apis/customer/customerCatalogApi', async original => ({
  ...(await original()),
  customerCatalogApi: {
    getServices: vi.fn(),
    getLockers: vi.fn()
  }
}))
vi.mock('~/apis/customer/customerReviewApi', () => ({
  customerReviewApi: {
    list: vi.fn(),
    summary: vi.fn()
  }
}))
vi.mock('~/components/customer/lockers/LockerMap', () => ({
  default: ({
    selectedId
  }) => (
    <output aria-label="Selected map locker">
      {selectedId}
    </output>
  )
}))
const reviews = [1, 2, 3].map(index => ({
  id: `review${index}`,
  overallStars: 5,
  comment: `Customer comment ${index}`,
  publishedAt: '2026-12-01T00:00:00Z',
  imageUrls: [],
  videoUrls: []
}))
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  window.scrollTo = vi.fn()
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  api.getServices.mockResolvedValue({
    list: [{
      id: 'service80',
      name: 'Featured wash80',
      unit: 'kg',
      unitPrice: 20000,
      description: 'Featured service',
      imageUrls: []
    }],
    total: 1,
    currentPage: 1,
    totalPages: 1
  })
  api.getLockers.mockResolvedValue({
    list: [{
      id: 'locker80',
      name: 'Home locker80',
      address: 'Test address',
      latitude: 10,
      longitude: 106,
      availableSlotCount: 4,
      imageUrls: []
    }],
    total: 1,
    totalPages: 1
  })
  customerReviewApi.list.mockResolvedValue({
    list: reviews,
    total: 3,
    currentPage: 1,
    totalPages: 1
  })
  customerReviewApi.summary.mockResolvedValue({
    averageStars: 5,
    total: 3
  })
})
const open = hash => render(<MemoryRouter initialEntries={['/' + (hash || '')]}>
  <main id="main-content">
    <HomePage />
  </main>
</MemoryRouter>)
it('loads services, lockers and reviews independently and starts at the top', async () => {
  open()
  await screen.findByText('Featured wash80')
  await screen.findByText('Home locker80')
  await screen.findByText('Customer comment 1')
  expect(window.scrollTo).toHaveBeenCalledWith({
    top: 0,
    behavior: 'instant'
  })
  expect(api.getServices.mock.calls[0][0]).toMatchObject({
    take: 4,
    page: 1
  })
})
it('changes the active review without losing navigation and opens the full public review list', async () => {
  open()
  await screen.findByText('Customer comment 1')
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('customerReviews.next')
  }))
  expect(screen.getByText('Customer comment 2')).toBeVisible()
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('customerReviews.previous')
  }))
  const section = document.getElementById('customer-feedback')
  fireEvent.click(within(section).getByRole('button', {
    name: i18n.t('customer.viewAll'),
    exact: true
  }))
  const dialog = await screen.findByRole('dialog')
  expect(await within(dialog).findByText('Customer comment 3')).toBeInTheDocument()
  expect(customerReviewApi.list).toHaveBeenCalledWith(expect.objectContaining({
    page: 1
  }), expect.any(AbortSignal))
})
it('selects a locker on the map from its result card', async () => {
  open()
  await screen.findByText('Home locker80')
  const section = document.getElementById('lockers')
  fireEvent.click(within(section).getByRole('button', {
    name: i18n.t('customer.showOnMap'),
    exact: false
  }))
  expect(screen.getByLabelText('Selected map locker')).toHaveTextContent('locker80')
})
it('uses hash anchors without forcing the page back to the top', async () => {
  open('#customer-feedback')
  await screen.findByText('Customer comment 1')
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  expect(window.scrollTo).not.toHaveBeenCalled()
})
it('retries unavailable reviews without discarding services or inventing testimonials', async () => {
  customerReviewApi.list.mockRejectedValueOnce(new Error('common.somethingWentWrongPleaseTryAgain'))
  open()
  await screen.findByText('Featured wash80')
  const section = document.getElementById('customer-feedback')
  fireEvent.click(await within(section).findByRole('button', {
    name: i18n.t('common.tryAgain')
  }))
  await screen.findByText('Customer comment 1')
  expect(api.getServices).toHaveBeenCalledOnce()
})
