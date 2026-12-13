import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { adminComplaintApi as api } from '~/apis/admin/adminComplaintApi'
import { INCIDENT_STATUSES, COMPENSATION_STATUSES } from '~/utils/config/constants'
import ComplaintActionDialog from './ComplaintActionDialog'
vi.mock('~/apis/admin/adminComplaintApi', async original => ({
  ...(await original()),
  adminComplaintApi: {
    detail: vi.fn(),
    settings: vi.fn(),
    contacts: vi.fn(),
    resolve: vi.fn(),
    reject: vi.fn(),
    pay: vi.fn()
  }
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn()
  }
}))
const incident = {
  id: 'incident80',
  version: 2,
  orderId: 'order',
  orderCode: 'WG80',
  customerName: 'Test customer',
  status: INCIDENT_STATUSES.PENDING,
  compensationAmount: 90000,
  compensationStatus: COMPENSATION_STATUSES.PENDING,
  canResolve: true,
  canReject: true,
  canConfirmCompensation: true
}
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  api.detail.mockResolvedValue(incident)
  api.contacts.mockResolvedValue(null)
  api.settings.mockResolvedValue({
    version: 1,
    minorDamagePercent: 10,
    moderateDamagePercent: 30,
    severeDamagePercent: 60,
    totalLossPercent: 100
  })
  for (const name of ['resolve', 'reject', 'pay']) {
    api[name].mockResolvedValue({})
  }
})
const open = async kind => {
  if (kind === 'pay') {
    api.detail.mockResolvedValue({
      ...incident,
      status: INCIDENT_STATUSES.RESOLVED
    })
  }
  const cb = {
    onClose: vi.fn(),
    onSaved: vi.fn()
  }
  render(<MemoryRouter>
    <ComplaintActionDialog
      id={incident.id}
      kind={kind}
      {...cb}
    />
  </MemoryRouter>)
  await screen.findByRole('textbox')
  return cb
}
const send = kind => {
  fireEvent.change(screen.getByRole('textbox'), {
    target: {
      value: kind === 'pay' ? 'BANK-80' : 'Reviewed complaint evidence'
    }
  })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.submit(document.querySelector('form'))
}
it.each(['resolve', 'reject', 'pay'])('requires explicit confirmation then sends %s with the reviewed version', async kind => {
  const cb = await open(kind)
  send(kind)
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api[kind]).toHaveBeenCalledOnce()
  expect(api.detail).toHaveBeenCalledTimes(2)
})
it.each(['stale', 'settings', 'unknown'])('prevents a misleading resolve result after %s', async kind => {
  const cb = await open('resolve')
  if (kind === 'stale') {
    api.detail.mockResolvedValue({
      ...incident,
      version: 3
    })
  }
  if (kind === 'settings') {
    api.settings.mockResolvedValue({
      version: 2
    })
  }
  if (kind === 'unknown') {
    api.resolve.mockRejectedValue(new Error('offline'))
  }
  send('resolve')
  await screen.findAllByRole('alert')
  expect(cb.onSaved).not.toHaveBeenCalled()
  if (kind !== 'unknown') {
    expect(api.resolve).not.toHaveBeenCalled()
  }
})
