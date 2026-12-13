import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { adminReviewApi as api } from '~/apis/admin/adminReviewApi'
import ReviewActionDialog from './ReviewActionDialog'
vi.mock('~/apis/admin/adminReviewApi', () => ({ adminReviewApi: { detail: vi.fn(), visibility: vi.fn(), publish: vi.fn(), batch: vi.fn(), lookup: vi.fn() } }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
const row = { id: 'review', version: 'version-1', orderCode: 'WG-REVIEW', overallStars: 5, isHidden: false, canHide: true, canShow: true, canPublish: true, canPublishForCustomers: true }
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); api.detail.mockResolvedValue({ ...row }); api.visibility.mockResolvedValue(row); api.publish.mockResolvedValue(row); api.batch.mockResolvedValue({ items: [{ id: row.id, succeeded: true, outcome: 'Changed' }] }); api.lookup.mockResolvedValue(row)
})
const mount = props => {
  const cb = { onClose: vi.fn(), onSaved: vi.fn(), onUnknown: vi.fn(), onResolved: vi.fn() }; render(<ReviewActionDialog
    rows={[row]}
    {...props}
    {...cb}
  />); return cb
}
const confirm = action => fireEvent.click(screen.getByRole('button', { name: i18n.t(`admin.reviews.${action === 'Publish' ? 'publish' : action.toLowerCase()}`), exact: true }))
const fill = action => {
  if (action === 'Hide') {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Contains personal information  ' } })
  } fireEvent.click(screen.getByRole('checkbox'))
}
it.each(['Hide', 'Show', 'Publish'])('requires confirmation before %s and rechecks the current version', async action => {
  const value = { ...row, isHidden: action === 'Show' }; api.detail.mockResolvedValue(value)
  const cb = mount({ rows: [value], initialAction: action })
  confirm(action); expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0)
  expect(api.detail).not.toHaveBeenCalled()
  fill(action); confirm(action)
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(cb.onResolved).toHaveBeenCalledOnce(); expect(cb.onClose).toHaveBeenCalledOnce()
  if (action === 'Publish') {
    expect(api.publish).toHaveBeenCalledWith(value, null, expect.any(String), true)
  } else {
    expect(api.visibility).toHaveBeenCalledWith(value, action === 'Hide', action === 'Hide' ? 'Contains personal information' : null, expect.any(String))
  }
})
it.each(['Hide', 'Show', 'Publish'])('does not allow %s for an ineligible review', action => {
  mount({ rows: [{ ...row, canHide: false, canShow: false, canPublishForCustomers: false, canPublishForGuests: false }], initialAction: action })
  expect(screen.getByRole('button', { name: i18n.t(`admin.reviews.${action === 'Publish' ? 'publish' : action.toLowerCase()}`), exact: true })).toBeDisabled()
})
it('blocks a changed version instead of publishing stale content', async () => {
  api.detail.mockResolvedValue({ ...row, version: 'version-2' })
  const cb = mount({ initialAction: 'Publish' }); fill('Publish'); confirm('Publish')
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('admin.reviews.stale'))
  expect(api.publish).not.toHaveBeenCalled(); expect(cb.onSaved).not.toHaveBeenCalled()
})
it.each([false, true])('reports batch outcomes, including partial failure=%s', async failed => {
  api.batch.mockResolvedValue({ items: [{ id: row.id, succeeded: !failed, outcome: failed ? 'Failed' : 'Changed' }] })
  const cb = mount({ bulk: true, initialAction: 'Publish' }); fill('Publish'); confirm('Publish')
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api.detail).not.toHaveBeenCalled()
  expect(api.batch.mock.calls[0][0]).toMatchObject({ action: 'Publish', publishForCustomers: true, publishForGuests: true, items: [{ id: row.id, expectedVersion: row.version }] })
})
it('looks up an unknown write without publishing again', async () => {
  api.publish.mockRejectedValueOnce(new Error('offline'))
  const cb = mount({ initialAction: 'Publish' }); fill('Publish'); confirm('Publish')
  const check = await screen.findByRole('button', { name: i18n.t('admin.sync.checkResult') })
  expect(cb.onUnknown).toHaveBeenCalledOnce(); fireEvent.click(check)
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api.lookup).toHaveBeenCalledWith(expect.objectContaining({ action: 'Publish', publishForCustomers: true }), false)
  expect(api.publish).toHaveBeenCalledOnce()
})
it.each([400, 404, 405, 409, 501])('handles definite read/recheck error %s without a write', async status => {
  api.detail.mockRejectedValue({ response: { status, data: { message: 'common.somethingWentWrongPleaseTryAgain' } } })
  const cb = mount({ initialAction: 'Publish' }); fill('Publish'); confirm('Publish')
  expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0); expect(api.publish).not.toHaveBeenCalled(); expect(cb.onSaved).not.toHaveBeenCalled()
})
it('switches the batch action and resets confirmation before hiding', async () => {
  const cb = mount({ bulk: true, initialAction: 'Publish' })
  fireEvent.click(screen.getByRole('tab', { name: i18n.t('admin.reviews.hide') }))
  fill('Hide'); confirm('Hide'); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api.batch.mock.calls[0][0]).toMatchObject({ action: 'Hide', reason: 'Contains personal information' })
})
