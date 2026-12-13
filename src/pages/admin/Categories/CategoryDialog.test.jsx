import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { adminCategoryApi as api } from '~/apis/admin/adminCategoryApi'
import CategoryDialog from './CategoryDialog'
vi.mock('~/apis/admin/adminCategoryApi', () => ({ adminCategoryApi: { detail: vi.fn(), execute: vi.fn(), pending: vi.fn(), check: vi.fn(), resume: vi.fn() } }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn() } }))
const row = { id: '11111111-1111-4111-8111-111111111111', version: 'v1', code: 'C01', name: 'Daily laundry', description: 'Clothes', isActive: true, sortOrder: 1, serviceCount: 3, pendingProposalCount: 2, canEdit: true, canDelete: true, canChangeStatus: true }
let pending
beforeEach(async () => {
  vi.resetAllMocks(); pending = []; await i18n.changeLanguage('en')
  api.detail.mockImplementation(async () => ({ ...row }))
  api.pending.mockImplementation(() => pending)
  api.execute.mockResolvedValue({ state: 'Completed' })
})
const mount = modal => {
  const callbacks = { onSaved: vi.fn(), onClose: vi.fn(), onPending: vi.fn() }; render(<CategoryDialog
    modal={modal}
    {...callbacks}
  />); return callbacks
}
const ready = () => screen.findByText('Daily laundry')
const form = () => document.querySelector('form')
const confirm = () => fireEvent.click(screen.getByRole('checkbox'))

it.each(['detail', 'status', 'delete', 'bulk'])('displays the %s context and closes without any write', async kind => {
  const cb = mount({ kind, rows: [row], isActive: false }); await ready()
  expect(screen.getByRole('dialog')).toHaveTextContent('C01')
  if (kind === 'detail') {
    expect(screen.getByText('Clothes')).toBeInTheDocument()
  }
  fireEvent.click(screen.getAllByRole('button', { name: i18n.t('common.close'), exact: true }).at(-1))
  expect(cb.onClose).toHaveBeenCalledOnce(); expect(api.execute).not.toHaveBeenCalled()
})
it.each([['status', true], ['status', false], ['delete', false], ['bulk', false]])('requires confirmation and applies %s with active=%s and the expected version', async (kind, isActive) => {
  const cb = mount({ kind, rows: [row], isActive }); await ready()
  expect(screen.getByRole('button', { name: i18n.t('categories.apply') })).toBeDisabled()
  fireEvent.submit(form()); expect(api.execute).not.toHaveBeenCalled()
  confirm(); fireEvent.submit(form())
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api.execute.mock.calls[0][0]).toMatchObject({ batch: true, action: kind === 'delete' ? 'delete' : 'status', body: { items: [{ id: row.id, expectedVersion: 'v1' }], isActive: kind === 'delete' ? false : isActive } })
  expect(cb.onClose).toHaveBeenCalledOnce()
})
it.each(['create', 'edit'])('validates and saves a %s form', async kind => {
  const cb = mount({ kind, rows: kind === 'create' ? [] : [row] })
  const name = await screen.findByRole('textbox', { name: i18n.t('categories.fields.name') })
  fireEvent.change(name, { target: { value: '' } }); fireEvent.submit(form())
  await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'))
  expect(api.execute).not.toHaveBeenCalled()
  fireEvent.change(name, { target: { value: 'Updated category' } }); fireEvent.submit(form())
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api.execute.mock.calls[0][0]).toMatchObject({ batch: false, body: { name: 'Updated category' } })
})
it('blocks a stale edit after rechecking its version', async () => {
  api.detail.mockResolvedValueOnce(row).mockResolvedValue({ ...row, version: 'v2' })
  mount({ kind: 'edit', rows: [row] })
  const name = await screen.findByRole('textbox', { name: i18n.t('categories.fields.name') })
  fireEvent.change(name, { target: { value: 'Updated category' } }); fireEvent.submit(form())
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('categories.changed'))
  expect(api.execute).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: i18n.t('categories.save') })).toBeDisabled()
})
it.each(['edit', 'status', 'delete'])('does not offer a write when %s capability is denied', async kind => {
  api.detail.mockResolvedValue({ ...row, canEdit: false, canChangeStatus: false, canDelete: false })
  mount({ kind, rows: [row] })
  await screen.findByText(i18n.t('categories.notAllowed'))
  expect(screen.getByRole('button', { name: i18n.t(kind === 'edit' ? 'categories.save' : 'categories.apply') })).toBeDisabled()
  expect(api.execute).not.toHaveBeenCalled()
})
it('keeps partial batch outcomes visible for each selected category', async () => {
  api.execute.mockResolvedValue({ state: 'Completed', items: [{ id: row.id, succeeded: false, outcome: 'Failed', reasonCode: 'CategoryInUse', dependencyCounts: { services: 3 } }] })
  const cb = mount({ kind: 'delete', rows: [row] }); await ready(); confirm(); fireEvent.submit(form())
  expect(await screen.findByText(/CategoryInUse/)).toBeInTheDocument()
  expect(cb.onClose).not.toHaveBeenCalled(); expect(cb.onSaved).toHaveBeenCalledOnce()
})
it('retains a processing intent and checks the same operation without replaying execute', async () => {
  api.execute.mockImplementation(async intent => {
    pending = [intent]; return { state: 'Processing' }
  })
  api.check.mockImplementation(async () => {
    pending = []; return { state: 'Completed' }
  })
  const cb = mount({ kind: 'status', rows: [row], isActive: false }); await ready(); confirm(); fireEvent.submit(form())
  const check = await screen.findByRole('button', { name: i18n.t('admin.sync.checkResult') })
  expect(cb.onPending).toHaveBeenCalledOnce(); expect(cb.onSaved).not.toHaveBeenCalled()
  fireEvent.click(check)
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api.check).toHaveBeenCalledWith('batch'); expect(api.execute).toHaveBeenCalledOnce()
})
it('supports explicit resume of a retained operation', async () => {
  const intent = { key: 'batch', kind: 'status', rows: [row], action: 'status', batch: true, body: { isActive: true } }
  pending = [intent]; api.resume.mockImplementation(async () => {
    pending = []; return { state: 'Completed' }
  })
  const cb = mount({ kind: 'status', intent }); await ready()
  fireEvent.click(screen.getByRole('button', { name: i18n.t('categories.resume') }))
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api.resume).toHaveBeenCalledWith('batch'); expect(api.execute).not.toHaveBeenCalled()
})
it.each([400, 409, 500])('displays a definite API failure (%s) without reporting success', async status => {
  api.execute.mockRejectedValue({ response: { status, data: { message: 'common.somethingWentWrongPleaseTryAgain' } } })
  const cb = mount({ kind: 'status', rows: [row], isActive: false }); await ready(); confirm(); fireEvent.submit(form())
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(cb.onSaved).not.toHaveBeenCalled()
  if (status === 409) {
    expect(screen.getByRole('button', { name: i18n.t('categories.apply') })).toBeDisabled()
  }
})
