import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { merchantShipperApi as api } from '~/apis/merchant/merchantShipperApi'
import { VEHICLE_TYPES, CREDENTIAL_DELIVERY_STATUSES } from '~/utils/config/constants'
import ShipperEditor from './ShipperEditor'
vi.mock('~/apis/merchant/merchantShipperApi', () => ({ merchantShipperApi: { detail: vi.fn(), update: vi.fn(), create: vi.fn(), updateOperation: vi.fn() } }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
let row, serial = 0
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en')
  row = { id: `shipper-${++serial}`, revision: 1, fullName: 'Test Shipper', email: 'test@example.test', phone: '0901234567', vehicleType: VEHICLE_TYPES.MOTORBIKE, vehiclePlate: '59A-12345', isActive: true, accountActive: true, status: 1, maxActiveTasks: 3, activeTaskCount: 1 }
  api.detail.mockImplementation(async () => ({ ...row })); api.update.mockResolvedValue(row); api.create.mockResolvedValue({ ...row, credentialDelivery: CREDENTIAL_DELIVERY_STATUSES.SENT }); api.updateOperation.mockResolvedValue(row)
})
const mount = props => {
  const cb = { onClose: vi.fn(), onSaved: vi.fn() }; render(<ShipperEditor
    {...props}
    {...cb}
  />); return cb
}
const submit = () => fireEvent.submit(document.querySelector('form'))
const field = name => screen.getByLabelText(i18n.t(`merchant.shippers.${name}`), { exact: false, selector: 'input' })
it('validates a new shipper before writing and saves only the completed form', async () => {
  const cb = mount(); submit(); await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)); expect(api.create).not.toHaveBeenCalled()
  for (const name of ['fullName', 'email', 'phone', 'vehiclePlate']) {
    fireEvent.change(field(name), { target: { value: row[name] } })
  }
  submit(); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api.create.mock.calls[0][0]).toMatchObject({ fullName: row.fullName, phone: row.phone, maxActiveTasks: 3, clientRequestId: expect.any(String) })
})
it.each([CREDENTIAL_DELIVERY_STATUSES.SENT, CREDENTIAL_DELIVERY_STATUSES.FAILED, CREDENTIAL_DELIVERY_STATUSES.UNKNOWN])('handles credential delivery outcome %s without creating a duplicate account', async credentialDelivery => {
  api.create.mockResolvedValue({ ...row, credentialDelivery })
  const cb = mount(); for (const name of ['fullName', 'email', 'phone', 'vehiclePlate']) {
    fireEvent.change(field(name), { target: { value: row[name] } })
  } submit()
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api.create).toHaveBeenCalledOnce()
})
it('edits with the current revision and operation identity', async () => {
  const cb = mount({ shipper: row }); fireEvent.change(field('fullName'), { target: { value: 'Updated Shipper' } }); submit()
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api.update).toHaveBeenCalledWith(row.id, expect.objectContaining({ fullName: 'Updated Shipper', expectedRevision: 1, operationId: expect.any(String) }))
})
it.each(['revision', 'fullName'])('blocks an edit after the server %s changes', async key => {
  api.detail.mockResolvedValue({ ...row, [key]: key === 'revision' ? 2 : 'Other editor' })
  mount({ shipper: row }); submit()
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('merchant.shippers.changed')); expect(api.update).not.toHaveBeenCalled()
})
it('rechecks the active task count before lowering a limit', async () => {
  api.detail.mockResolvedValue({ ...row, activeTaskCount: 4 })
  mount({ shipper: row }); submit()
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('shipperCapacity.belowActive', { count: 4 })); expect(api.update).not.toHaveBeenCalled()
})
it.each([400, 409, 500])('handles update failure %s and only looks up an uncertain write', async status => {
  api.update.mockRejectedValue({ response: { status, data: { message: 'common.somethingWentWrongPleaseTryAgain' } } })
  const cb = mount({ shipper: row }); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(cb.onSaved).not.toHaveBeenCalled()
  if (status === 500) {
    fireEvent.click(screen.getByRole('button', { name: i18n.t('shipperCapacity.checkResult') }))
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api.update).toHaveBeenCalledOnce(); expect(api.updateOperation).toHaveBeenCalledWith(row.id, expect.objectContaining({ operationId: expect.any(String), maxActiveTasks: 3 }))
  }
})
it('retries an uncertain creation with the same client request identity', async () => {
  api.create.mockRejectedValueOnce(new Error('offline'))
  const cb = mount(); for (const name of ['fullName', 'email', 'phone', 'vehiclePlate']) {
    fireEvent.change(field(name), { target: { value: row[name] } })
  } submit()
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('merchant.shipperSync.retryCreate') }))
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api.create.mock.calls[1][0]).toEqual(api.create.mock.calls[0][0])
})
it('retries a failed initial detail read before rendering an editor', async () => {
  api.detail.mockRejectedValueOnce(new Error('common.somethingWentWrongPleaseTryAgain'))
  mount({ id: row.id }); expect(await screen.findByRole('alert')).toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: i18n.t('common.tryAgain') }))
  expect(await screen.findByDisplayValue(row.fullName)).toBeInTheDocument(); expect(api.update).not.toHaveBeenCalled()
})
