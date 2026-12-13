import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { adminLockerApi as api } from '~/apis/admin/adminLockerApi'
import LockerActionDialog from './LockerActionDialog'
vi.mock('~/apis/admin/adminLockerApi', () => ({
  adminLockerApi: {
    detail: vi.fn(),
    remove: vi.fn(),
    boxStatus: vi.fn()
  }
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn()
  }
}))
const box = {
    id: 'box',
    boxNumber: 1,
    size: 1,
    status: 1
  },
  locker = {
    id: 'locker',
    version: 2,
    code: 'L1',
    name: 'Test locker',
    boxes: [box],
    merchants: [],
    imageUrls: []
  }
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  api.detail.mockResolvedValue(locker)
  api.remove.mockResolvedValue(true)
  api.boxStatus.mockResolvedValue(true)
})
const mount = props => {
  const cb = {
    onClose: vi.fn(),
    onSaved: vi.fn()
  }
  render(<LockerActionDialog
    locker={locker}
    {...cb}
    {...props}
  />)
  return cb
}
const send = () => {
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('admin.lockers.confirm'),
    exact: true
  }))
}
it.each([null, 1, 4])('requires confirmation and updates only the reviewed locker/box, status=%s', async status => {
  const reviewed = status ? {
    ...box,
    status
  } : null
  const value = {
    ...locker,
    boxes: [reviewed || box]
  }
  api.detail.mockResolvedValue(value)
  const cb = mount({
    locker: value,
    box: reviewed
  })
  expect(screen.getByRole('button', {
    name: i18n.t('admin.lockers.confirm'),
    exact: true
  })).toBeDisabled()
  send()
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  if (!status) {
    expect(api.remove).toHaveBeenCalledWith('locker', 2)
  } else {
    expect(api.boxStatus).toHaveBeenCalledWith({
      lockerId: 'locker',
      boxId: 'box',
      expectedBoxStatus: status,
      expectedVersion: 2,
      newStatus: status === 4 ? 1 : 4
    })
  }
})
it.each(['stale', 'occupied', 'reserved'])('blocks unsafe locker deletion: %s', async type => {
  const original = type === 'stale' ? locker : {
    ...locker,
    boxes: [{
      ...box,
      status: type === 'occupied' ? 2 : 3
    }]
  }
  api.detail.mockResolvedValue(type === 'stale' ? {
    ...original,
    version: 3
  } : original)
  mount({
    locker: original
  })
  send()
  await screen.findByRole('alert')
  expect(api.remove).not.toHaveBeenCalled()
})
it.each([400, 409, 500, 0])('reports locker write failure %s and locks ambiguous retries', async status => {
  api.remove.mockRejectedValue(status ? {
    response: {
      status,
      data: {
        message: 'common.somethingWentWrongPleaseTryAgain'
      }
    }
  } : new Error('offline'))
  const cb = mount()
  send()
  await screen.findByRole('alert')
  expect(cb.onSaved).not.toHaveBeenCalled()
  if (!status || status >= 500) {
    expect(screen.getByRole('button', {
      name: i18n.t('admin.lockers.confirm'),
      exact: true
    })).toBeDisabled()
  }
})
