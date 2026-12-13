import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { merchantOrderApi as api } from '~/apis/merchant/merchantOrderApi'
import { ORDER_STATUSES } from '~/utils/config/constants'
import ShipperAssignment from './ShipperAssignment'
vi.mock('~/apis/merchant/merchantOrderApi', () => ({
  merchantOrderApi: {
    list: vi.fn(),
    detail: vi.fn()
  }
}))
vi.mock('../../Orders/components/OrderActionDialog', () => ({
  default: ({
    order,
    onSaved
  }) => (
    <button onClick={onSaved}>
      {`Assign ${order.orderCode}`}
    </button>
  )
}))
const row = {
  id: 'order80',
  orderCode: 'WG80',
  lockerName: 'Locker80',
  status: ORDER_STATUSES.MERCHANT_ASSIGNED,
  allowedActions: {
    canAssignShipper: true,
    assignTaskType: 1
  }
}
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  api.list.mockResolvedValue({
    list: [row],
    total: 1,
    currentPage: 1,
    totalPages: 1
  })
  api.detail.mockResolvedValue(row)
})
it('reads current order before opening assignment and closes after confirmation', async () => {
  const close = vi.fn()
  render(<ShipperAssignment onClose={close} />)
  fireEvent.click(await screen.findByRole('button', {
    name: /WG80/
  }))
  const button = await screen.findByRole('button', {
    name: 'Assign WG80'
  })
  expect(api.detail).toHaveBeenCalledWith('order80', expect.any(AbortSignal))
  fireEvent.click(button)
  expect(close).toHaveBeenCalledOnce()
})
it('does not offer assignment when the selected order has changed', async () => {
  api.detail.mockResolvedValue({
    ...row,
    status: ORDER_STATUSES.COMPLETED,
    allowedActions: {
      canAssignShipper: false
    }
  })
  render(<ShipperAssignment onClose={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', {
    name: /WG80/
  }))
  await screen.findByText(i18n.t('merchant.shippers.orderChanged'))
  expect(screen.queryByRole('button', {
    name: 'Assign WG80'
  })).not.toBeInTheDocument()
})
it('retries an unavailable assignment list without fabricating orders', async () => {
  api.list.mockRejectedValueOnce(new Error('common.somethingWentWrongPleaseTryAgain'))
  render(<ShipperAssignment onClose={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', {
    name: i18n.t('common.tryAgain')
  }))
  await screen.findByText('WG80')
  await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2))
})
