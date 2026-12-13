import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { adminServiceApi } from '~/apis/admin/adminServiceApi'
import { merchantServiceApi } from '~/apis/merchant/merchantServiceApi'
import { SERVICE_APPROVAL_STATUSES } from '~/utils/config/constants'
import ServiceEditor from '~/pages/admin/Services/components/ServiceEditor'
import ProposalEditor from '~/pages/merchant/Services/components/ProposalEditor'
import ServiceRecordDialog from '~/pages/admin/Services/components/ServiceRecordDialog'
vi.mock('~/apis/admin/adminServiceApi', () => ({ adminServiceApi: { service: vi.fn(), proposal: vi.fn(), create: vi.fn(), update: vi.fn(), status: vi.fn(), remove: vi.fn(), review: vi.fn() } }))
vi.mock('~/apis/merchant/merchantServiceApi', () => ({ merchantServiceApi: { service: vi.fn(), submit: vi.fn() } }))
vi.mock('~/apis/categories/categoryLookupApi', () => ({ categoryLookup: vi.fn(async () => [{ id: '22222222-2222-4222-8222-222222222222', name: 'Laundry', isActive: true }]) }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn() } }))
const service = { id: '11111111-1111-4111-8111-111111111111', version: 'v1', name: 'Everyday wash', code: 'SVC01', description: 'Wash clothes', categoryId: '22222222-2222-4222-8222-222222222222', categoryName: 'Laundry', categoryIsActive: true, effectiveIsActive: true, unitPrice: 50000, unit: 'kg', estimatedDurationHours: 24, imageUrls: [], isActive: true, canEdit: true, canDelete: true, canChangeAvailability: true, canProposeUpdate: true, approvalStatus: SERVICE_APPROVAL_STATUSES.APPROVED }
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); adminServiceApi.service.mockResolvedValue(service); merchantServiceApi.service.mockResolvedValue(service); for (const key of ['create', 'update', 'status', 'remove', 'review']) {
    adminServiceApi[key].mockResolvedValue({})
  } merchantServiceApi.submit.mockResolvedValue({ status: SERVICE_APPROVAL_STATUSES.PENDING })
})
const mount = (Component, props) => {
  const cb = { onClose: vi.fn(), onSaved: vi.fn() }; render(<Component
    {...props}
    {...cb}
  />); return cb
}
const submit = () => fireEvent.submit(document.querySelector('form'))
const ready = () => waitFor(() => expect(document.querySelector('button[type="submit"]')).toBeEnabled())
describe.each([['Admin', ServiceEditor, adminServiceApi, 'update'], ['Merchant', ProposalEditor, merchantServiceApi, 'submit']])('%s service editor', (role, Editor, api, method) => {
  it('rechecks the service and submits edited fields with a version guard', async () => {
    const cb = mount(Editor, { service }); await ready(); fireEvent.change(document.querySelector('input[name="name"]'), { target: { value: 'Updated service' } }); submit(); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); const body = api[method].mock.calls[0].at(-1); expect(body).toMatchObject({ name: 'Updated service', expectedVersion: service.version }); if (role === 'Merchant') {
      expect(body.clientRequestId).toEqual(expect.any(String))
    }
  })
  it('rejects a stale service version before writing', async () => {
    api.service.mockResolvedValue({ ...service, version: 'v2' }); mount(Editor, { service }); await ready(); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(api[method]).not.toHaveBeenCalled()
  })
  it.each([400, 409, 500])('handles server rejection %s without reporting success', async status => {
    api[method].mockRejectedValue({ response: { status, data: { message: 'common.somethingWentWrongPleaseTryAgain' } } }); const cb = mount(Editor, { service }); await ready(); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(cb.onSaved).not.toHaveBeenCalled(); if (role === 'Admin' && status === 500) {
      submit(); expect(api[method]).toHaveBeenCalledOnce()
    }
  })
  it('validates a missing service name before reading or writing', async () => {
    mount(Editor, { service }); await ready(); const name = document.querySelector('input[name="name"]'); fireEvent.change(name, { target: { value: '' } }); submit(); await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true')); expect(api[method]).not.toHaveBeenCalled(); expect(api.service).not.toHaveBeenCalled()
  })
})
it.each(['toggle', 'delete'])('requires confirmation and a fresh read for service %s', async kind => {
  const cb = mount(ServiceRecordDialog, { id: service.id, kind }); await screen.findByText(service.name); const confirm = screen.getByRole('button', { name: i18n.t('admin.services.confirm') }); expect(confirm).toBeDisabled(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(confirm); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(adminServiceApi.service).toHaveBeenCalledTimes(2); if (kind === 'delete') {
    expect(adminServiceApi.remove).toHaveBeenCalledWith(service.id, service.version)
  } else {
    expect(adminServiceApi.status).toHaveBeenCalledWith(service, false)
  }
})
it.each(['toggle', 'delete'])('blocks a stale %s action instead of mutating a newer service', async kind => {
  adminServiceApi.service.mockResolvedValueOnce(service).mockResolvedValue({ ...service, version: 'v2' }); const cb = mount(ServiceRecordDialog, { id: service.id, kind }); await screen.findByText(service.name); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: i18n.t('admin.services.confirm') })); expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('admin.services.changed')); expect(cb.onSaved).not.toHaveBeenCalled(); expect(adminServiceApi.status).not.toHaveBeenCalled(); expect(adminServiceApi.remove).not.toHaveBeenCalled()
})
it.each(['approve', 'reject'])('reviews a proposal using the current proposal version, action=%s', async action => {
  const proposal = { id: service.id, version: 'v1', status: SERVICE_APPROVAL_STATUSES.PENDING, merchantName: 'Test Laundry', requestType: 1, proposed: service, current: service }
  adminServiceApi.proposal.mockResolvedValue(proposal)
  const cb = mount(ServiceRecordDialog, { id: service.id, kind: 'proposal' }); await screen.findByText('Test Laundry'); fireEvent.click(screen.getByRole('button', { name: i18n.t(`admin.services.${action}`), exact: true })); if (action === 'reject') {
    fireEvent.change(screen.getByRole('textbox', { name: i18n.t('merchant.services.rejectionReason') }), { target: { value: 'Needs clarification' } })
  } fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: i18n.t('admin.services.confirm'), exact: true })); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(adminServiceApi.review).toHaveBeenCalledWith(service.id, action === 'approve', action === 'reject' ? 'Needs clarification' : '', 'v1')
})
