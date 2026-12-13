import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { customerIncidentApi as api } from '~/apis/customer/customerIncidentApi'
import { imageApi } from '~/apis/files/imageApi'
import { INCIDENT_STATUSES } from '~/utils/config/constants'
import IncidentReportDialog from './IncidentReportDialog'
import { IncidentActions, IncidentMessages } from './IncidentSelfService'
vi.mock('~/apis/customer/customerIncidentApi', () => ({ customerIncidentApi: { eligibility: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), request: vi.fn(), messages: vi.fn(), message: vi.fn(), withdraw: vi.fn() } }))
vi.mock('~/apis/files/imageApi', () => ({ imageApi: { upload: vi.fn() } }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn() } }))
const incident = { id: 'incident', orderId: 'order', orderCode: 'WG-TEST', type: 1, severity: 1, description: 'The garment was damaged', itemValue: 300000, imageUrls: ['/image.jpg'], videoUrls: [], status: INCIDENT_STATUSES.PENDING, canEdit: true }
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); api.eligibility.mockResolvedValue({ canReport: true }); api.get.mockResolvedValue(incident); api.create.mockResolvedValue(incident); api.update.mockResolvedValue(incident); api.messages.mockResolvedValue([]); api.message.mockResolvedValue({}); api.withdraw.mockResolvedValue({}); imageApi.upload.mockResolvedValue({ url: '/uploaded.jpg' }); URL.createObjectURL = vi.fn(() => 'blob:image'); URL.revokeObjectURL = vi.fn()
})
const mount = (Component, props) => {
  const cb = { onSaved: vi.fn(), onClose: vi.fn() }; render(<MemoryRouter>
    <Component
      {...cb}
      {...props}
    />
  </MemoryRouter>); return cb
}
const report = props => mount(IncidentReportDialog, { order: { id: 'order', orderCode: 'WG-TEST' }, ...props })
const submit = () => fireEvent.submit(document.querySelector('form'))
const fill = (image = true) => {
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '300000' } }); fireEvent.change(screen.getByRole('textbox'), { target: { value: 'The garment was damaged' } }); if (image) {
    fireEvent.change(document.querySelector('input[type="file"][accept*="image"]'), { target: { files: [new File(['image'], 'evidence.jpg', { type: 'image/jpeg' })] } })
  }
}
it('requires a description, item value and evidence before reporting', async () => {
  report(); submit(); expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0); expect(api.create).not.toHaveBeenCalled(); fill(false); submit(); expect(await screen.findByText(i18n.t('customer.incidents.imagesRequired'))).toBeInTheDocument(); expect(api.create).not.toHaveBeenCalled()
})
it('rechecks eligibility and uploads evidence before creating a report', async () => {
  const cb = report({ eligibility: { canReport: true, reportDeadline: '2027-01-01T00:00:00Z' } }); fill(); submit(); await waitFor(() => expect(cb.onSaved).toHaveBeenCalledWith(incident)); expect(api.eligibility).toHaveBeenCalledWith('order'); expect(api.create.mock.calls[0][0]).toMatchObject({ orderId: 'order', itemValue: 300000, description: incident.description, imageUrls: ['/uploaded.jpg'], clientRequestId: expect.any(String) }); expect(cb.onClose).toHaveBeenCalledOnce()
})
it('makes an ineligible report read-only', () => {
  report({ eligibility: { canReport: false } }); expect(screen.getByRole('spinbutton')).toBeDisabled(); expect(screen.getByRole('button', { name: i18n.t('customer.incidents.submit') })).toBeDisabled(); expect(api.create).not.toHaveBeenCalled()
})
it('rejects eligibility lost after opening the form', async () => {
  api.eligibility.mockResolvedValue({ canReport: false }); report(); fill(); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(api.create).not.toHaveBeenCalled(); expect(imageApi.upload).not.toHaveBeenCalled()
})
it.each([true, false])('rechecks an existing incident before editing, changed=%s', async changed => {
  api.get.mockResolvedValue({ ...incident, description: changed ? 'Another edit' : incident.description }); const cb = report({ initialIncident: incident }); submit()
  if (changed) {
    expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(api.update).not.toHaveBeenCalled()
  } else {
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce()); expect(api.update).toHaveBeenCalledWith(incident.id, expect.objectContaining({ imageUrls: ['/image.jpg'], itemValue: 300000 }))
  }
})
it.each([400, 409, 500, null])('handles report failure %s without declaring success or replaying unknown writes', async status => {
  api.create.mockRejectedValue(status ? { response: { status, data: { message: 'common.somethingWentWrongPleaseTryAgain' } } } : new Error('offline'))
  const cb = report(); fill(); submit(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(cb.onSaved).not.toHaveBeenCalled()
  if (!status || status === 500) {
    submit(); expect(api.create).toHaveBeenCalledOnce(); expect(screen.getByRole('button', { name: i18n.t('customer.sync.checkRequest') })).toBeEnabled()
  }
})
it.each([incident, null])('looks up an uncertain create by client request identity, found=%j', async found => {
  api.create.mockRejectedValue(new Error('offline')); api.request.mockResolvedValue(found)
  const cb = report(); fill(); submit(); fireEvent.click(await screen.findByRole('button', { name: i18n.t('customer.sync.checkRequest') })); await waitFor(() => expect(api.request).toHaveBeenCalledWith(api.create.mock.calls[0][0].clientRequestId)); if (found) {
    await waitFor(() => expect(cb.onClose).toHaveBeenCalledOnce())
  } else {
    expect(cb.onClose).not.toHaveBeenCalled()
  } expect(api.create).toHaveBeenCalledOnce()
})
it.each([INCIDENT_STATUSES.RESOLVED, INCIDENT_STATUSES.WITHDRAWN])('does not offer editing for incident status %s', status => {
  mount(IncidentActions, { incident: { ...incident, status } }); expect(screen.queryByRole('button')).not.toBeInTheDocument()
})
it.each([true, false])('withdraws only on submit and handles an uncertain result, success=%s', async success => {
  if (!success) {
    api.withdraw.mockRejectedValue(new Error('offline'))
  }
  const cb = mount(IncidentActions, { incident }); fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.sync.withdrawIncident') })); expect(api.withdraw).not.toHaveBeenCalled(); fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Submitted by mistake  ' } }); submit(); await waitFor(() => expect(api.withdraw).toHaveBeenCalledWith(incident.id, 'Submitted by mistake'))
  if (success) {
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  } else {
    expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(screen.getByRole('textbox')).toBeDisabled(); submit(); expect(api.withdraw).toHaveBeenCalledOnce()
  }
})
it('loads existing messages without falsely showing the empty message', async () => {
  api.messages.mockResolvedValue([{ id: 'message', senderName: 'Admin', senderRole: 'Admin', content: 'We received your report', imageUrls: [], videoUrls: [], createdAt: '2026-12-01T00:00:00Z' }]); mount(IncidentMessages, { incident }); await screen.findByText('We received your report'); expect(screen.queryByText(i18n.t('customer.sync.noMessages'))).not.toBeInTheDocument()
})
it.each([true, false])('sends a trimmed message and handles failure, success=%s', async success => {
  if (!success) {
    api.message.mockRejectedValue(new Error('offline'))
  }
  mount(IncidentMessages, { incident }); await screen.findByText(i18n.t('customer.sync.noMessages')); expect(screen.getByRole('button', { name: i18n.t('customer.sync.sendMessage') })).toBeDisabled(); fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Additional detail  ' } }); submit(); await waitFor(() => expect(api.message).toHaveBeenCalledWith(incident.id, { content: 'Additional detail', imageUrls: [], videoUrls: [] }))
  if (success) {
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveValue('')); expect(api.messages).toHaveBeenCalledTimes(2)
  } else {
    expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(screen.getByRole('textbox')).toBeDisabled()
  }
})
it('recovers a failed message read without sending a message', async () => {
  api.messages.mockRejectedValueOnce(new Error('common.somethingWentWrongPleaseTryAgain')); mount(IncidentMessages, { incident }); await screen.findByRole('alert'); fireEvent.click(screen.getByRole('button', { name: i18n.t('common.tryAgain') })); await screen.findByText(i18n.t('customer.sync.noMessages')); expect(api.message).not.toHaveBeenCalled()
})
it('keeps resolved incidents readable without a composer', async () => {
  mount(IncidentMessages, { incident: { ...incident, status: INCIDENT_STATUSES.RESOLVED } }); await screen.findByText(i18n.t('customer.sync.noMessages')); expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
})
