import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { adminLockerApi as api } from '~/apis/admin/adminLockerApi'
import LockerEditor from './LockerEditor'
vi.mock('~/apis/admin/adminLockerApi', () => ({
  adminLockerApi: {
    detail: vi.fn(),
    eligibleMerchants: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
    planLayout: vi.fn()
  }
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn()
  }
}))
vi.mock('~/components/maps/AddressPickerDialog', () => ({
  default: ({
    onApply,
    onClose
  }) => (
    <div>
      <button onClick={() => onApply({
        address: 'Confirmed address',
        city: 'Test City',
        position: {
          latitude: 10,
          longitude: 106
        }
      })}
      >
        Apply map location
      </button>
      <button onClick={onClose}>Cancel map</button>
    </div>
  )
}))
const locker = {
  id: 'locker80',
  version: 'v1',
  code: 'L80',
  name: 'Locker80',
  address: 'Original address',
  city: 'Test City',
  latitude: 10,
  longitude: 106,
  lockerType: 1,
  status: 1,
  description: '',
  imageUrls: [],
  merchants: [],
  canEditBoxLayout: true,
  boxLayoutVersion: 'layout-v1',
  boxes: [{
    id: 'box',
    boxNumber: '1',
    size: 2,
    status: 1
  }]
}
const plan = {
  boxLayoutVersion: 'layout-v1',
  keptCount: 1,
  totalBoxes: 2,
  added: [{
    boxNumber: '2',
    size: 2
  }],
  removed: [],
  boxLayout: [{
    id: 'box',
    boxNumber: '1',
    size: 2
  }, {
    boxNumber: '2',
    size: 2
  }]
}
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  api.detail.mockResolvedValue(locker)
  api.eligibleMerchants.mockResolvedValue([])
  api.planLayout.mockResolvedValue(plan)
  api.update.mockResolvedValue(locker)
})
const open = () => {
  const saved = vi.fn()
  render(<LockerEditor
    locker={locker}
    onClose={vi.fn()}
    onSaved={saved}
  />)
  return saved
}
const boxes = () => {
  fireEvent.click(screen.getByRole('tab', {
    name: i18n.t('admin.lockers.tabs.boxes')
  }))
  fireEvent.change(document.querySelector('input[name="boxGroups.0.count"]'), {
    target: {
      value: '2'
    }
  })
}
const submit = () => fireEvent.submit(document.querySelector('form'))
it('requires a fresh layout preview before saving changed box counts', async () => {
  const saved = open()
  boxes()
  submit()
  await screen.findAllByRole('alert')
  expect(api.update).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('lockerGroups.preview'),
    exact: true
  }))
  await screen.findByRole('region', {
    name: i18n.t('lockerGroups.preview')
  })
  submit()
  await waitFor(() => expect(saved).toHaveBeenCalledOnce())
  expect(api.update).toHaveBeenCalledWith(expect.objectContaining({
    expectedBoxLayoutVersion: 'layout-v1',
    boxLayout: plan.boxLayout
  }))
})
it.each(['changed', 'failure'])('rejects layout preview %s without changing actual boxes', async type => {
  if (type === 'changed') {
    api.planLayout.mockResolvedValue({
      ...plan,
      boxLayoutVersion: 'layout-v2'
    })
  } else {
    api.planLayout.mockRejectedValue({
      response: {
        status: 400,
        data: {
          message: 'common.somethingWentWrongPleaseTryAgain'
        }
      }
    })
  }
  open()
  boxes()
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('lockerGroups.preview'),
    exact: true
  }))
  await screen.findAllByRole('alert')
  expect(api.update).not.toHaveBeenCalled()
})
it('invalidates a reviewed layout plan when counts change again', async () => {
  open()
  boxes()
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('lockerGroups.preview'),
    exact: true
  }))
  await screen.findByRole('region', {
    name: i18n.t('lockerGroups.preview')
  })
  fireEvent.change(document.querySelector('input[name="boxGroups.0.count"]'), {
    target: {
      value: '3'
    }
  })
  submit()
  await screen.findAllByRole('alert')
  expect(api.update).not.toHaveBeenCalled()
})
it('does not permit a typed address change until confirmed with the map', async () => {
  open()
  fireEvent.change(document.querySelector('input[name="address"]'), {
    target: {
      value: 'Typed address'
    }
  })
  submit()
  await screen.findAllByRole('alert')
  expect(api.update).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('customer.addressMap.open')
  }))
  fireEvent.click(await screen.findByRole('button', {
    name: 'Apply map location'
  }))
  expect(document.querySelector('input[name=address]')).toHaveValue('Confirmed address')
  submit()
  await waitFor(() => expect(api.update).toHaveBeenCalledOnce())
})
