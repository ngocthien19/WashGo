import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { shipperTaskApi as api } from '~/apis/shipper/shipperTaskApi'
import { decodeQrImage } from '~/utils/media/qrScanner'
import TaskActionDialog from './TaskActionDialog'
import TaskCredential from './TaskCredential'
vi.mock('~/apis/shipper/shipperTaskApi', () => ({ shipperTaskApi: { detail: vi.fn(), complete: vi.fn(), check: vi.fn(), credentials: vi.fn(), hasPending: vi.fn() } }))
vi.mock('~/utils/media/qrScanner', async original => ({ ...await original(), decodeQrImage: vi.fn() }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn() } }))
const taskId = '11111111-1111-4111-8111-111111111111'
const order = type => ({ id: 'order', taskId, assignmentVersion: taskId, revision: 1, orderCode: 'WG-TEST', shipperId: 'shipper', assignedTaskType: type, nextAction: type, canCollect: true, canReturn: true, status: type === 1 ? 17 : 19, taskLockerName: 'Test Station', taskLockerAddress: 'Test Street', taskBoxNumber: '1' })
const credentials = (type = 1, patch = {}) => ({ taskId, assignmentVersion: taskId, orderRevision: 1, pinCode: '123456', qrCode: `WASHGO:${type === 1 ? 'COLLECT' : 'RETURN'}:WG-TEST:123456`, ...patch })
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); api.hasPending.mockReturnValue(false); api.complete.mockResolvedValue({ boxNumber: '2' }); api.check.mockResolvedValue({ boxNumber: '2' }); api.credentials.mockResolvedValue(credentials()); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async () => {}) } })
})
const mount = (type = 1) => {
  const value = order(type); api.detail.mockResolvedValue(value); const cb = { onClose: vi.fn(), onSaved: vi.fn(), onUnknown: vi.fn() }; render(<MemoryRouter>
    <TaskActionDialog
      order={value}
      shipperId="shipper"
      {...cb}
    />
  </MemoryRouter>); return cb
}
const pin = () => {
  fireEvent.change(screen.getByLabelText(i18n.t('shipper.media.pinDigit', { value1: 1 })), { target: { value: '123456' } }); fireEvent.click(screen.getByRole('checkbox'))
}
const submit = () => fireEvent.submit(document.querySelector('form'))
it.each([1, 2])('confirms task type %s only after a fresh assignment read and PIN/confirmation', async type => {
  const cb = mount(type); submit(); expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0); expect(api.complete).not.toHaveBeenCalled(); pin(); submit(); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api.complete).toHaveBeenCalledWith(order(type), type, { pinCode: '123456' })
})
it('blocks a changed assignment before completing a task', async () => {
  const cb = mount(); api.detail.mockResolvedValue({ ...order(1), revision: 2 }); pin(); submit(); expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('shipper.tasks.changed')); expect(cb.onSaved).not.toHaveBeenCalled(); expect(api.complete).not.toHaveBeenCalled()
})
it.each([400, 404, 409, 500, null])('handles task completion failure %s and reconciles an uncertain result', async status => {
  api.complete.mockRejectedValue(status ? { response: { status, data: { message: 'common.somethingWentWrongPleaseTryAgain' } } } : new Error('offline')); const cb = mount(); pin(); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(cb.onSaved).not.toHaveBeenCalled()
  if (!status || status >= 500) {
    expect(cb.onUnknown).toHaveBeenCalledOnce(); fireEvent.click(screen.getByRole('button', { name: i18n.t('admin.sync.checkResult') })); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api.check).toHaveBeenCalledWith(order(1)); expect(api.complete).toHaveBeenCalledOnce()
  }
})
it.each([true, false])('validates the QR against this assigned task, matching=%s', async matching => {
  const cb = mount(); fireEvent.click(screen.getByRole('button', { name: 'QR', exact: true })); const code = `WASHGO:COLLECT:${matching ? 'WG-TEST' : 'OTHER'}:123456`; decodeQrImage.mockResolvedValue(code); fireEvent.change(screen.getByLabelText(i18n.t('customer.orders.scan.upload'), { selector: 'input' }), { target: { files: [new File(['qr'], 'task.png', { type: 'image/png' })] } }); await waitFor(() => expect(decodeQrImage).toHaveBeenCalledOnce()); fireEvent.click(screen.getByRole('checkbox')); submit()
  if (matching) {
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api.complete.mock.calls[0][2]).toEqual({ qrCode: code })
  } else {
    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('shipper.tasks.wrongQr')); expect(api.complete).not.toHaveBeenCalled()
  }
})
it('fetches credentials only on demand and masks PIN/QR again after hiding them', async () => {
  render(<TaskCredential order={order(1)} />); expect(api.credentials).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: i18n.t('shipper.tasks.showCode') })); expect(await screen.findByText('123456')).toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: i18n.t('shipper.tasks.hideCode') })); expect(screen.queryByText('123456')).not.toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.orders.access.showQr') })); expect(await screen.findByRole('img', { name: i18n.t('shipper.tasks.qr') })).toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.orders.access.hideQr') })); expect(screen.queryByRole('img')).not.toBeInTheDocument()
})
it.each([{ taskId: 'other' }, { assignmentVersion: 'other' }, { orderRevision: 2 }, { pinCode: 'invalid' }, { qrCode: 'invalid' }])('does not expose a credential for an inconsistent response (%j)', async patch => {
  api.credentials.mockResolvedValue(credentials(1, patch)); render(<TaskCredential order={order(1)} />); fireEvent.click(screen.getByRole('button', { name: i18n.t('shipper.tasks.showCode') })); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(screen.queryByText('123456')).not.toBeInTheDocument()
})
it.each([true, false])('copies only a newly checked PIN and handles clipboard success=%s', async success => {
  if (!success) {
    navigator.clipboard.writeText.mockRejectedValue(new Error('denied'))
  } render(<TaskCredential order={order(1)} />); fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.orders.access.copy') })); await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('123456')); expect(api.credentials).toHaveBeenCalledOnce()
})
it('shows a credential read failure instead of stale secrets', async () => {
  api.credentials.mockRejectedValue(new Error('common.somethingWentWrongPleaseTryAgain')); render(<TaskCredential order={order(1)} />); fireEvent.click(screen.getByRole('button', { name: i18n.t('shipper.tasks.showCode') })); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(screen.queryByText('123456')).not.toBeInTheDocument()
})
