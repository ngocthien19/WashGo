import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { storageApi as api } from '~/apis/storage/storageApi'
import { customerPaymentApi } from '~/apis/customer/customerPaymentApi'
import { USER_ROLES, ORDER_STATUSES } from '~/utils/config/constants'
import StorageActionDialog from './StorageActionDialog'
vi.mock('~/apis/storage/storageApi', () => ({ storageApi: { hasPending: vi.fn(), execute: vi.fn(), check: vi.fn(), replay: vi.fn(), shippers: vi.fn(), quote: vi.fn() } }))
vi.mock('~/apis/customer/customerPaymentApi', () => ({ customerPaymentApi: { getOrder: vi.fn(), getSummary: vi.fn() } }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn() } }))
const order = { id: 'order', revision: 2 }
const shipper = { id: 'shipper', fullName: 'Available Shipper', activeTaskCount: 1, maxActiveTasks: 3, remainingTaskCapacity: 2, canAssign: true }
const quote = () => ({ lockerId: 'locker', quoteToken: 'quote-1', expiresAt: new Date(Date.now() + 60000).toISOString() })
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); api.hasPending.mockReturnValue(false); api.execute.mockResolvedValue({}); api.check.mockResolvedValue({}); api.replay.mockResolvedValue({}); api.shippers.mockResolvedValue([shipper]); api.quote.mockResolvedValue({ quoteToken: 'fresh-quote', outstanding: 0 }); customerPaymentApi.getOrder.mockResolvedValue({ ...order, status: ORDER_STATUSES.MOVED_TO_STORAGE }); customerPaymentApi.getSummary.mockResolvedValue({ canRequestStorageReturn: true, returnLockerId: 'locker' })
})
const mount = (action, role = USER_ROLES.MERCHANT, extra = {}) => {
  const cb = { onClose: vi.fn(), onSaved: vi.fn() }; render(<StorageActionDialog
    order={order}
    cycle={{ orderRevision: 2 }}
    action={action}
    role={role}
    taskId="task"
    quote={action === 'return-request' ? quote() : undefined}
    {...cb}
    {...extra}
  />); return cb
}
const prepare = async action => {
  if (action === 'assign') {
    fireEvent.click(await screen.findByRole('radio', { name: shipper.fullName }))
  } if (['collect', 'handover', 'depart', 'place'].includes(action)) {
    fireEvent.change(screen.getByLabelText('PIN', { exact: true }), { target: { value: '123456' } })
  } if (action === 'verify-legacy') {
    fireEvent.change(screen.getByLabelText(i18n.t('storage.proof')), { target: { value: 'CHECKED-REFERENCE' } })
  } const reason = screen.queryByLabelText(i18n.t('storage.reason')); if (reason) {
    fireEvent.change(reason, { target: { value: 'Checked request' } })
  } fireEvent.click(screen.getByRole('checkbox'))
}
const submit = () => fireEvent.submit(document.querySelector('form'))
it.each(['collect', 'handover', 'depart', 'place', 'assign', 'return-request', 'cancel-return', 'exception', 'verify-legacy'])('confirms storage action %s with the cycle revision and required credentials', async action => {
  const cb = mount(action); await prepare(action); submit(); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api.execute).toHaveBeenCalledWith(order.id, action, 2, expect.any(Object)); if (['collect', 'handover', 'depart', 'place'].includes(action)) {
    expect(api.execute.mock.calls[0][3]).toMatchObject({ taskId: 'task', pinCode: '123456' })
  }
})
it('requires confirmation and an Admin reason before a write', async () => {
  mount('exception', USER_ROLES.ADMIN); submit(); expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0); expect(api.execute).not.toHaveBeenCalled()
})
it('checks current payment obligations and refreshes the quote before a Customer return request', async () => {
  const cb = mount('return-request', USER_ROLES.CUSTOMER); await prepare('return-request'); submit(); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(customerPaymentApi.getSummary).toHaveBeenCalledWith(order.id); expect(api.quote).toHaveBeenCalledWith(order.id, 'locker'); expect(api.execute.mock.calls[0][3]).toMatchObject({ quoteToken: 'fresh-quote' })
})
it('does not request Customer redelivery while payment is still required', async () => {
  customerPaymentApi.getSummary.mockResolvedValue({ canRequestStorageReturn: false, returnLockerId: 'locker' }); mount('return-request', USER_ROLES.CUSTOMER); await prepare('return-request'); submit(); expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('storageCustomer.paymentFirst')); expect(api.execute).not.toHaveBeenCalled()
})
it('rejects an expired Merchant quote without writing', async () => {
  mount('return-request', USER_ROLES.MERCHANT, { quote: { ...quote(), expiresAt: '2020-01-01T00:00:00Z' } }); await prepare('return-request'); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(api.execute).not.toHaveBeenCalled()
})
it('rechecks shipper capacity before assigning a storage task', async () => {
  api.shippers.mockResolvedValueOnce([shipper]).mockResolvedValue([{ ...shipper, canAssign: false }]); mount('assign'); await prepare('assign'); submit(); expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('shipperCapacity.changed')); expect(api.execute).not.toHaveBeenCalled()
})
it.each(['check', 'replay'])('recovers an unknown storage write with %s instead of resubmitting', async recovery => {
  api.execute.mockImplementation(async () => {
    api.hasPending.mockReturnValue(true); throw new Error('offline')
  }); const cb = mount('collect'); await prepare('collect'); submit(); const name = recovery === 'check' ? 'admin.sync.checkResult' : 'storage.replay'; fireEvent.click(await screen.findByRole('button', { name: i18n.t(name) })); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api[recovery]).toHaveBeenCalledWith(order.id); expect(api.execute).toHaveBeenCalledOnce()
})
it('locks duplicate submissions while the current request is unresolved', async () => {
  let complete; api.execute.mockImplementation(() => new Promise(resolve => {
    complete = resolve
  })); const cb = mount('collect'); await prepare('collect'); submit(); await waitFor(() => expect(api.execute).toHaveBeenCalledOnce()); submit(); expect(api.execute).toHaveBeenCalledOnce(); await act(async () => complete({})); expect(cb.onSaved).toHaveBeenCalledOnce()
})
