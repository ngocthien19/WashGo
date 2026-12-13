import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { adminSystemSettingApi as api } from '~/apis/admin/adminSystemSettingApi'
import { settingFields, settingGroups } from './settingModel'
import SettingForm from './SettingForm'
vi.mock('~/apis/admin/adminSystemSettingApi', () => ({
  adminSystemSettingApi: {
    get: vi.fn(),
    update: vi.fn()
  }
}))
vi.mock('~/utils/notifications/notifications', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn()
  }
}))
const data = {
  version: 2,
  ...Object.fromEntries(settingFields.map(field => [field.key, Math.max(field.min, 1)]))
}
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  api.get.mockResolvedValue(data)
  api.update.mockResolvedValue({})
})
const open = group => {
  const cb = {
    onDirty: vi.fn(),
    onBusy: vi.fn(),
    onSaved: vi.fn()
  }
  render(<SettingForm
    group={group}
    data={data}
    {...cb}
  />)
  return cb
}
const review = async group => {
  const field = settingGroups[group][0]
  fireEvent.change(document.querySelector(`input[name="${field.key}"]`), {
    target: {
      value: String(Math.max(field.min, 1) + 1)
    }
  })
  fireEvent.submit(document.querySelector('form'))
  return within(await screen.findByRole('dialog'))
}
it.each(Object.keys(settingGroups))('reviews and saves only the changed %s settings with the original version', async group => {
  const cb = open(group)
  const d = await review(group)
  expect(api.update).not.toHaveBeenCalled()
  fireEvent.click(d.getByRole('checkbox'))
  fireEvent.click(d.getByRole('button', {
    name: i18n.t('admin.settings.confirmSave'),
    exact: true
  }))
  await waitFor(() => expect(cb.onSaved).toHaveBeenCalledOnce())
  expect(api.update).toHaveBeenCalledWith(group, expect.any(Object), 2)
  expect(cb.onBusy).toHaveBeenLastCalledWith(false)
})
it.each(['stale', 'offline', 'rejected'])('keeps settings safe after %s', async type => {
  const cb = open('commission')
  const d = await review('commission')
  if (type === 'stale') {
    api.get.mockResolvedValue({
      ...data,
      version: 3
    })
  } else {
    api.update.mockRejectedValue(type === 'offline' ? new Error('offline') : {
      response: {
        status: 400
      }
    })
  }
  fireEvent.click(d.getByRole('checkbox'))
  fireEvent.click(d.getByRole('button', {
    name: i18n.t('admin.settings.confirmSave'),
    exact: true
  }))
  await screen.findAllByRole('alert')
  expect(cb.onSaved).not.toHaveBeenCalled()
  if (type === 'stale') {
    expect(api.update).not.toHaveBeenCalled()
  }
})
it('keeps unchanged settings read-only until the user edits and rejects invalid numbers', async () => {
  open('sla')
  fireEvent.submit(document.querySelector('form'))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  fireEvent.change(document.querySelector('input[name="depositWindowMinutes"]'), {
    target: {
      value: '0'
    }
  })
  fireEvent.submit(document.querySelector('form'))
  await waitFor(() => expect(document.querySelector('[aria-invalid=true]')).not.toBeNull())
  expect(api.update).not.toHaveBeenCalled()
})
