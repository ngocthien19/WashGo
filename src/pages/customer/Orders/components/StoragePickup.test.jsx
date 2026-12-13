import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { storageApi } from '~/apis/storage/storageApi'
import { customerPaymentApi } from '~/apis/customer/customerPaymentApi'
import { customerCatalogApi } from '~/apis/customer/customerCatalogApi'
import { ORDER_STATUSES } from '~/utils/config/constants'
import StoragePickup from './StoragePickup'
vi.mock('~/apis/storage/storageApi', () => ({
  storageApi: {
    cycles: vi.fn(),
    quote: vi.fn(),
    hasPending: vi.fn()
  }
}))
vi.mock('~/apis/customer/customerPaymentApi', () => ({
  customerPaymentApi: {
    getSummary: vi.fn()
  }
}))
vi.mock('~/apis/customer/customerCatalogApi', async original => ({
  ...(await original()),
  customerCatalogApi: {
    getLocker: vi.fn()
  }
}))
vi.mock('~/components/storage/StorageActionDialog', () => ({
  default: ({
    action,
    onSaved
  }) => (
    <button onClick={onSaved}>
      {`Finish ${action}`}
    </button>
  )
}))
const order = {
    id: 'storage80',
    revision: 2,
    status: ORDER_STATUSES.MOVED_TO_STORAGE,
    storageWorkflowVersion: 1
  },
  cycle = {
    id: 'cycle80',
    state: 2,
    isCurrent: true,
    canRequestReturn: true,
    orderRevision: 2
  }
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  storageApi.cycles.mockResolvedValue({
    list: [cycle],
    totalPages: 1
  })
  storageApi.quote.mockResolvedValue({
    feeOutstanding: 0
  })
  storageApi.hasPending.mockReturnValue(false)
  customerPaymentApi.getSummary.mockResolvedValue({
    orderId: order.id,
    outstanding: 0,
    settled: true,
    obligations: [],
    quote: {
      cashAmount: 0,
      pointsToRedeem: 0
    },
    canRequestStorageReturn: true,
    returnLockerId: 'target'
  })
  customerCatalogApi.getLocker.mockResolvedValue({
    id: 'target',
    name: 'Return locker80',
    address: 'Return address',
    imageUrls: []
  })
})
const open = () => {
  const onUpdated = vi.fn()
  render(<MemoryRouter>
    <StoragePickup
      order={order}
      onUpdated={onUpdated}
    />
  </MemoryRouter>)
  return onUpdated
}
it('loads the current storage cycle and server return quote before enabling a request', async () => {
  const updated = open()
  await screen.findByText('Return locker80')
  const button = await screen.findByRole('button', {
    name: i18n.t('storage.actions.return-request')
  })
  await waitFor(() => expect(button).toBeEnabled())
  expect(storageApi.quote).toHaveBeenCalledWith(order.id, 'target', expect.any(AbortSignal))
  fireEvent.click(button)
  fireEvent.click(await screen.findByRole('button', {
    name: 'Finish return-request'
  }))
  await waitFor(() => expect(updated).toHaveBeenCalledOnce())
  expect(storageApi.cycles).toHaveBeenCalledTimes(2)
})
it('exposes only recovery when an earlier return request is unresolved', async () => {
  storageApi.hasPending.mockReturnValue(true)
  open()
  fireEvent.click(await screen.findByRole('button', {
    name: i18n.t('admin.sync.checkResult')
  }))
  expect(await screen.findByRole('button', {
    name: 'Finish return-request'
  })).toBeInTheDocument()
})
it('allows cancellation of an existing return request without quoting a new one', async () => {
  storageApi.cycles.mockResolvedValue({
    list: [{
      ...cycle,
      canRequestReturn: false,
      canCancelReturn: true
    }],
    totalPages: 1
  })
  open()
  fireEvent.click(await screen.findByRole('button', {
    name: i18n.t('storage.actions.cancel-return')
  }))
  expect(await screen.findByRole('button', {
    name: 'Finish cancel-return'
  })).toBeInTheDocument()
  expect(storageApi.quote).not.toHaveBeenCalled()
})
it('keeps historical empty storage honest and does not render outside storage', async () => {
  storageApi.cycles.mockResolvedValue({
    list: [],
    totalPages: 1
  })
  const view = render(<MemoryRouter>
    <StoragePickup
      order={order}
      onUpdated={vi.fn()}
    />
  </MemoryRouter>)
  await screen.findByText(i18n.t('storage.noCycles'))
  view.rerender(<MemoryRouter>
    <StoragePickup
      order={{
        ...order,
        status: ORDER_STATUSES.COMPLETED
      }}
      onUpdated={vi.fn()}
    />
  </MemoryRouter>)
  expect(screen.queryByText(i18n.t('storage.noCycles'))).not.toBeInTheDocument()
})
