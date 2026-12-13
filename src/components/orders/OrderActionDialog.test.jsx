import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { orderManagementApi as api } from '~/apis/orders/orderManagementApi'
import { ORDER_STATUSES } from '~/utils/config/constants'
import OrderActionDialog from './OrderActionDialog'
vi.mock('~/apis/orders/orderManagementApi', () => ({ orderManagementApi: { detail: vi.fn(), shippers: vi.fn(), weigh: vi.fn(), status: vi.fn(), assign: vi.fn(), returnReady: vi.fn(), unassign: vi.fn(), operation: vi.fn() } }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn() } }))
const order = { id: 'order', revision: 1, orderCode: 'WG-TEST', status: ORDER_STATUSES.COLLECTED, actualWeightKg: 5, finalAmount: 50000, paymentStatus: 1, allowedActions: { canUpdateWeight: true, canAssignShipper: true, assignTaskType: 1, allowedNextStatuses: [ORDER_STATUSES.WASHING], canConfirmReturnReady: true, canUnassignShipper: true } }
const shipper = { id: 'shipper', fullName: 'Available Shipper', activeTaskCount: 1, maxActiveTasks: 5, remainingTaskCapacity: 4, canAssign: true }
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); api.detail.mockResolvedValue(structuredClone(order)); api.shippers.mockResolvedValue([shipper]); for (const method of ['weigh', 'status', 'assign', 'returnReady', 'unassign']) {
    api[method].mockResolvedValue({})
  }
})
const mount = (action, value = order) => {
  const cb = { onClose: vi.fn(), onSaved: vi.fn() }; const view = render(<OrderActionDialog
    action={action}
    order={value}
    {...cb}
  />); return { ...cb, ...view }
}
const prepare = async action => {
  if (action === 'assign') {
    fireEvent.click(await screen.findByRole('radio', { name: shipper.fullName }))
  } if (['returnReady', 'unassign'].includes(action)) {
    fireEvent.click(screen.getByRole('checkbox'))
  }
}
const submit = () => fireEvent.submit(document.querySelector('form'))
it.each(['weigh', 'process', 'assign', 'returnReady', 'unassign'])('submits %s once after a fresh read with a revision and operation guard', async action => {
  const cb = mount(action); await prepare(action); submit()
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  const method = { process: 'status' }[action] || action
  expect(api[method]).toHaveBeenCalledOnce()
  expect(api[method].mock.calls[0].at(-1)).toMatchObject({ expectedRevision: 1, expectedStatus: order.status, operationId: expect.any(String) })
  expect(api.detail).toHaveBeenCalledWith(order.id)
})
it.each(['', '0', '-1', '1001', '1.234'])('rejects invalid actual weight %j before reading or writing', async value => {
  mount('weigh'); fireEvent.change(screen.getByLabelText(i18n.t('merchant.orders.weightInput')), { target: { value } }); submit()
  expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(api.detail).not.toHaveBeenCalled(); expect(api.weigh).not.toHaveBeenCalled()
})
it.each(['returnReady', 'unassign'])('requires explicit confirmation for %s', async action => {
  mount(action); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(api.detail).not.toHaveBeenCalled()
})
it.each(['weigh', 'process', 'returnReady', 'unassign'])('blocks stale %s writes after the current revision changes', async action => {
  api.detail.mockResolvedValue({ ...order, revision: 2 })
  const cb = mount(action); await prepare(action); submit()
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('merchant.orders.changed'))
  expect(cb.onSaved).not.toHaveBeenCalled()
  expect(api[{ process: 'status' }[action] || action]).not.toHaveBeenCalled()
})
it.each([400, 409, 500])('handles write failure %s without announcing success', async status => {
  api.weigh.mockRejectedValue({ response: { status, data: { message: 'common.somethingWentWrongPleaseTryAgain' } } })
  const cb = mount('weigh'); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(cb.onSaved).not.toHaveBeenCalled()
  if (status >= 500) {
    expect(screen.getByRole('button', { name: i18n.t('merchant.orderSync.checkResult') })).toBeEnabled()
  }
  if (status === 409) {
    expect(screen.getByRole('button', { name: i18n.t('merchant.orders.confirm') })).toBeDisabled()
  }
})
it.each([true, false, 'failure'])('checks an uncertain write and handles recorded=%s without changing its operation', async result => {
  api.weigh.mockRejectedValueOnce(new Error('offline'))
  if (result === 'failure') {
    api.operation.mockRejectedValue(new Error('offline'))
  } else {
    api.operation.mockResolvedValue(result ? {} : null)
  }
  const cb = mount('weigh'); submit()
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('merchant.orderSync.checkResult') }))
  if (result === true) {
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  } else if (result === false) {
    fireEvent.click(await screen.findByRole('button', { name: i18n.t('merchant.orderSync.retrySame') }))
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
    expect(api.weigh.mock.calls[1]).toEqual(api.weigh.mock.calls[0])
    expect(api.detail).toHaveBeenCalledOnce()
  } else {
    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('merchant.orderSync.lookupFailed'))
  }
})
it('refreshes shipper choices when capacity changes instead of retrying the old assignment', async () => {
  api.assign.mockRejectedValue({ response: { status: 409, data: { meta: { code: 'ShipperCapacityExceeded' } } } })
  mount('assign'); await prepare('assign'); submit()
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('shipperCapacity.changed'))
  await waitFor(() => expect(screen.getByRole('radio', { name: shipper.fullName })).not.toBeChecked())
  expect(api.assign).toHaveBeenCalledOnce()
})
it('revalidates a candidate before the write and rejects lost capacity', async () => {
  api.shippers.mockResolvedValueOnce([shipper]).mockResolvedValue([{ ...shipper, canAssign: false }])
  mount('assign'); await prepare('assign'); submit()
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('shipperCapacity.changed'))
  expect(api.assign).not.toHaveBeenCalled()
})
it('rejects a capability removed since the dialog was opened', async () => {
  api.detail.mockResolvedValue({ ...order, allowedActions: { canUpdateWeight: false } })
  mount('weigh'); submit()
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('merchant.orders.changed'))
  expect(api.weigh).not.toHaveBeenCalled()
})
it('shows a live revision change and lets the user reload before preparing a new intent', async () => {
  const cb = mount('weigh'); cb.rerender(<OrderActionDialog
    action="weigh"
    order={{ ...order, revision: 2 }}
    onSaved={cb.onSaved}
    onClose={cb.onClose}
  />)
  expect(screen.getByRole('button', { name: i18n.t('merchant.orders.confirm') })).toBeDisabled()
  submit(); expect(api.detail).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: i18n.t('orderLive.review') })); expect(cb.onSaved).toHaveBeenCalledOnce()
})
