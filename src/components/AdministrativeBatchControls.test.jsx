import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { administrativeBatch, adminOperation } from '~/apis/admin/adminWrite'
import AdministrativeBatchControls from './AdministrativeBatchControls'
import ServiceBulkDialog from '~/pages/admin/Services/components/ServiceBulkDialog'
import LockerBulkDialog from '~/pages/admin/Lockers/components/LockerBulkDialog'
vi.mock('~/apis/admin/adminWrite', async original => ({
  ...(await original()),
  administrativeBatch: vi.fn(),
  adminOperation: vi.fn()
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    success: vi.fn()
  }
}))
const command = {
  action: 'Status',
  items: [{
    id: 'one',
    expectedVersion: 'v1'
  }],
  isActive: false
}
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  administrativeBatch.mockResolvedValue({
    items: [{
      id: 'one',
      succeeded: true,
      statusCode: 200
    }],
    totals: {
      succeeded: 1,
      failed: 0
    }
  })
})
const open = patch => {
  const cb = {
    onClose: vi.fn(),
    onSaved: vi.fn(),
    onFreeze: vi.fn(),
    onBusy: vi.fn()
  }
  render(<AdministrativeBatchControls
    module="Service"
    path="/wash-service/batch"
    command={command}
    label="Apply batch"
    {...cb}
    {...patch}
  />)
  return cb
}
it('freezes the reviewed batch before sending its single operation and unsets busy on completion', async () => {
  const cb = open()
  fireEvent.click(screen.getByRole('button', {
    name: 'Apply batch'
  }))
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(cb.onFreeze).toHaveBeenCalledWith(true)
  expect(cb.onBusy).toHaveBeenLastCalledWith(false)
  expect(administrativeBatch).toHaveBeenCalledWith('Service', '/wash-service/batch', expect.objectContaining({
    ...command,
    operationId: expect.any(String)
  }))
})
it('rejects missing revisions locally without freezing or posting', async () => {
  const cb = open({
    command: {
      items: [{
        id: 'one'
      }]
    }
  })
  fireEvent.click(screen.getByRole('button', {
    name: 'Apply batch'
  }))
  await screen.findByRole('alert')
  expect(administrativeBatch).not.toHaveBeenCalled()
  expect(cb.onFreeze).toHaveBeenLastCalledWith(false)
})
it.each(['completed', 'wrongScope', 'processing', 'network'])('recovers a batch only from a scoped completed operation: %s', async outcome => {
  administrativeBatch.mockRejectedValue(new Error('offline'))
  adminOperation.mockImplementation(async (module, id) => {
    if (outcome === 'network') {
      throw new Error('offline')
    }
    return {
      state: outcome === 'processing' ? 'Processing' : 'Completed',
      action: 'Batch',
      resourceId: outcome === 'wrongScope' ? 'other' : 'batch',
      result: {
        data: {
          state: 'Completed',
          operationId: id,
          items: [{
            id: 'one',
            succeeded: true,
            statusCode: 200
          }]
        }
      }
    }
  })
  const cb = open()
  fireEvent.click(screen.getByRole('button', {
    name: 'Apply batch'
  }))
  fireEvent.click(await screen.findByRole('button', {
    name: i18n.t('admin.sync.checkResult')
  }))
  await waitFor(() => expect(adminOperation).toHaveBeenCalledOnce())
  if (outcome === 'completed') {
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  } else {
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  }
  expect(administrativeBatch).toHaveBeenCalledOnce()
})
it.each(['pause', 'activate', 'delete'])('service batch sends only the selected %s intent and every expected version', async action => {
  const saved = vi.fn()
  render(<ServiceBulkDialog
    services={[{
      id: 'one',
      name: 'Test service',
      version: 'v1',
      approvalStatus: 2,
      isActive: true,
      categoryIsActive: true,
      imageUrls: []
    }]}
    onClose={vi.fn()}
    onSaved={saved}
  />)
  fireEvent.click(screen.getByRole('tab', {
    name: i18n.t(`admin.services.bulkActions.${action}`)
  }))
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t(`admin.services.bulkActions.${action}`),
    exact: true
  }))
  await waitFor(() => expect(saved).toHaveBeenCalledOnce())
  expect(administrativeBatch.mock.calls[0][2]).toEqual(expect.objectContaining({
    action: action === 'delete' ? 'Delete' : 'Status',
    isActive: action === 'activate',
    items: command.items
  }))
})
it.each(['status', 'delete'])('locker batch sends %s with no fabricated per-box changes', async action => {
  const saved = vi.fn()
  render(<LockerBulkDialog
    lockers={[{
      id: 'one',
      version: 'v1',
      code: 'L1',
      name: 'Test locker',
      status: 1,
      imageUrls: []
    }]}
    onClose={vi.fn()}
    onSaved={saved}
  />)
  if (action === 'delete') {
    fireEvent.click(screen.getByRole('tab', {
      name: i18n.t('admin.lockers.bulkDelete'),
      exact: true
    }))
  }
  const buttons = screen.getAllByRole('button')
  fireEvent.click(buttons.at(-1))
  await waitFor(() => expect(saved).toHaveBeenCalledOnce())
  expect(administrativeBatch.mock.calls[0][2].items).toEqual(command.items)
})
