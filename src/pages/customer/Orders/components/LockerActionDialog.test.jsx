import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { customerOrderApi as api } from '~/apis/customer/customerOrderApi'
import { decodeQrImage } from '~/utils/media/qrScanner'
import { ORDER_STATUSES, CANCELLED_GOODS_STATUSES } from '~/utils/config/constants'
import LockerActionDialog from './LockerActionDialog'
vi.mock('~/apis/customer/customerOrderApi', () => ({ customerOrderApi: { deposit: vi.fn(), openPickup: vi.fn(), confirmPickup: vi.fn() } }))
vi.mock('~/utils/media/qrScanner', async original => ({ ...await original(), decodeQrImage: vi.fn() }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn() } }))
const order = { id: 'order', orderCode: 'WG-TEST', boxNumber: '3', lockerName: 'Deposit locker', returnBoxNumber: '4', returnLockerName: 'Return locker', lockerImageUrls: [], returnLockerImageUrls: [] }
const session = () => ({ orderId: order.id, pickupSessionToken: 'scoped-token', returnLockerName: 'Return locker', returnBoxNumber: '4', expiresAt: new Date(Date.now() + 60000).toISOString() })
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); api.deposit.mockResolvedValue({ id: order.id, status: ORDER_STATUSES.DEPOSITED }); api.openPickup.mockImplementation(async () => session()); api.confirmPickup.mockResolvedValue({ id: order.id, status: ORDER_STATUSES.COMPLETED })
})
afterEach(() => vi.useRealTimers())
const mount = (deposit, patch = {}) => {
  const cb = { onClose: vi.fn(), onUpdated: vi.fn() }; const view = render(<LockerActionDialog
    order={{ ...order, ...patch }}
    deposit={deposit}
    {...cb}
  />); return { ...cb, ...view }
}
const pin = () => fireEvent.change(screen.getByLabelText(i18n.t('customer.orders.scan.pinDigit', { value1: 1 })), { target: { value: '123456' } })
const submit = () => fireEvent.submit(document.querySelector('form'))
it.each([true, false])('rejects incomplete PIN credentials before any locker call, deposit=%s', async deposit => {
  mount(deposit); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(api.deposit).not.toHaveBeenCalled(); expect(api.openPickup).not.toHaveBeenCalled()
})
it('deposits with the entered PIN and confirms only the expected order status', async () => {
  const cb = mount(true); pin(); submit(); await waitFor(() => expect(cb.onUpdated).toHaveBeenCalledOnce()); expect(api.deposit).toHaveBeenCalledWith(order.id, { pinCode: '123456' })
})
it('opens a pickup session then requires a separate confirmation using its token', async () => {
  const cb = mount(false); pin(); submit(); await screen.findByText(i18n.t('customer.orders.scan.sessionOpened'))
  expect(api.confirmPickup).not.toHaveBeenCalled(); expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  submit(); await waitFor(() => expect(cb.onUpdated).toHaveBeenCalledOnce()); expect(api.confirmPickup).toHaveBeenCalledWith(order.id, 'scoped-token')
})
it.each([{ orderId: 'other' }, { pickupSessionToken: '' }, { returnLockerName: '' }, { returnBoxNumber: '' }, { expiresAt: 'invalid' }, { expiresAt: '2020-01-01T00:00:00Z' }])('rejects malformed or expired pickup sessions (%j)', async patch => {
  api.openPickup.mockResolvedValue({ ...session(), ...patch }); const cb = mount(false); pin(); submit(); expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('customer.orders.scan.unknownOutcome')); expect(cb.onUpdated).not.toHaveBeenCalled(); submit(); expect(api.openPickup).toHaveBeenCalledOnce()
})
it.each([400, 409, 500, null])('handles deposit failure %s and blocks duplicate uncertain writes', async status => {
  api.deposit.mockRejectedValue(status ? { response: { status, data: { message: 'common.somethingWentWrongPleaseTryAgain' } } } : new Error('offline'))
  const cb = mount(true); pin(); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(cb.onUpdated).not.toHaveBeenCalled()
  if (!status || status === 500) {
    submit(); expect(api.deposit).toHaveBeenCalledOnce()
  }
})
it('does not deposit after the server deadline has expired', async () => {
  mount(true, { isDepositExpired: true }); pin(); submit(); expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('customer.sync.depositExpired')); expect(api.deposit).not.toHaveBeenCalled()
})
it('requires the cancelled-goods result before confirming cancelled-order collection', async () => {
  api.confirmPickup.mockResolvedValue({ id: order.id, status: ORDER_STATUSES.CANCELLED, cancelledGoodsStatus: CANCELLED_GOODS_STATUSES.RETURNED_TO_CUSTOMER })
  const cb = mount(false, { status: ORDER_STATUSES.CANCELLED, cancelledGoodsStatus: CANCELLED_GOODS_STATUSES.AT_DEPOSIT_LOCKER }); pin(); submit(); await screen.findByText(i18n.t('customer.orders.scan.sessionOpened')); submit(); await waitFor(() => expect(cb.onUpdated).toHaveBeenCalledOnce())
})
it.each([true, false])('accepts only the QR belonging to this order, matching=%s', async matching => {
  decodeQrImage.mockResolvedValue(`WASHGO:DEPOSIT:${matching ? order.orderCode : 'OTHER'}:123456`)
  const cb = mount(true); fireEvent.click(screen.getByRole('radio', { name: 'QR', exact: true }))
  fireEvent.change(screen.getByLabelText(i18n.t('customer.orders.scan.upload'), { selector: 'input' }), { target: { files: [new File(['qr'], 'qr.png', { type: 'image/png' })] } })
  if (!matching) {
    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('customer.orders.scan.wrongOrder')); expect(api.deposit).not.toHaveBeenCalled()
  } else {
    await waitFor(() => expect(decodeQrImage).toHaveBeenCalledOnce()); await act(async () => {}); submit(); await waitFor(() => expect(cb.onUpdated).toHaveBeenCalledOnce()); expect(api.deposit.mock.calls[0][1]).toEqual({ qrCode: `WASHGO:DEPOSIT:${order.orderCode}:123456` })
  }
})
it('does not confirm after unmount while a request is still unresolved', async () => {
  let complete; api.deposit.mockImplementation(() => new Promise(resolve => {
    complete = resolve
  })); const cb = mount(true); pin(); submit(); await waitFor(() => expect(api.deposit).toHaveBeenCalledOnce()); cb.unmount(); await act(async () => complete({ id: order.id, status: ORDER_STATUSES.DEPOSITED })); expect(cb.onUpdated).not.toHaveBeenCalled()
})
