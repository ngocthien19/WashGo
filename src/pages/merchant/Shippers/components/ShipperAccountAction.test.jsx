import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { merchantShipperApi as api } from '~/apis/merchant/merchantShipperApi'
import ShipperAccountAction from './ShipperAccountAction'
vi.mock('~/apis/merchant/merchantShipperApi', () => ({ merchantShipperApi: { account: vi.fn(), batch: vi.fn() } }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn() } }))
const shippers = [{ id: 'active', fullName: 'Active Shipper', accountActive: true }, { id: 'locked', fullName: 'Locked Shipper', accountActive: false }]
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); api.account.mockResolvedValue({}); api.batch.mockResolvedValue({ results: [], succeeded: 1, failed: 0 })
})
const mount = props => {
  const cb = { onClose: vi.fn(), onSaved: vi.fn() }; render(<ShipperAccountAction
    shippers={shippers}
    {...props}
    {...cb}
  />); return cb
}
const reason = () => fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Reviewed account  ' } })
const submit = () => fireEvent.submit(document.querySelector('form'))
it.each(['lock', 'unlock', 'delete'])('submits one %s request with the trimmed reason', async action => {
  const cb = mount({ action, shippers: [shippers[0]] }); reason(); submit()
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api.account).toHaveBeenCalledWith(action, 'active', 'Reviewed account')
})
it.each(['lock', 'delete'])('requires a reason for %s', async action => {
  mount({ action }); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(api.account).not.toHaveBeenCalled()
})
it('allows unlocking without a reason', async () => {
  const cb = mount({ action: 'unlock', shippers: [shippers[1]] }); submit(); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api.account).toHaveBeenCalledWith('unlock', 'locked', null)
})
it.each([['lock', ['active']], ['unlock', ['locked']], ['delete', ['active', 'locked']]])('filters batch %s candidates on account state', async (action, ids) => {
  const cb = mount({ action, bulk: true }); reason(); submit(); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api.batch).toHaveBeenCalledWith(action, ids, 'Reviewed account')
})
it('switches the bulk action and reports partial server outcomes', async () => {
  api.batch.mockResolvedValue({ results: [{ shipperId: 'active', succeeded: false, code: 'HasActiveTasks' }], succeeded: 0, failed: 1 })
  const cb = mount({ action: 'unlock', bulk: true }); fireEvent.click(screen.getByRole('tab', { name: i18n.t('merchant.shippers.lock') })); reason(); submit()
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api.batch).toHaveBeenCalledWith('lock', ['active'], 'Reviewed account')
})
it.each([400, 409, 500, null])('handles failure %s and locks an unknown outcome against duplicate writes', async status => {
  api.account.mockRejectedValue(status ? { response: { status, data: { meta: { code: 'HasActiveTasks' } } } } : new Error('offline'))
  const cb = mount({ action: 'lock' }); reason(); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(cb.onSaved).not.toHaveBeenCalled()
  if (!status || status === 500) {
    expect(screen.getByRole('textbox')).toBeDisabled(); submit(); expect(api.account).toHaveBeenCalledOnce()
  }
})
it('does not submit an empty batch selection', () => {
  mount({ action: 'unlock', bulk: true, shippers: [shippers[0]] }); expect(screen.getByRole('button', { name: i18n.t('merchant.orders.confirm') })).toBeDisabled(); submit(); expect(api.batch).not.toHaveBeenCalled()
})
