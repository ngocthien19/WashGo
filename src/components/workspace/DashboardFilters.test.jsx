import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import DashboardFilters from './DashboardFilters'

it('keeps the open custom draft when the parent range changes, then reopens with the applied range', async () => {
  const user = userEvent.setup(), onChange = vi.fn()
  const initial = { mode: 'week', from: '2026-11-23', to: '2026-11-29' }
  const view = render(<DashboardFilters
    range={initial}
    onChange={onChange}
  />)
  const custom = () => screen.getByRole('button', { name: i18n.t('merchant.reports.periods.custom'), exact: true })
  const from = () => screen.getByLabelText(i18n.t('merchant.orders.fromDay'), { exact: true })
  const to = () => screen.getByLabelText(i18n.t('merchant.orders.toDay'), { exact: true })
  await user.click(custom())
  fireEvent.change(from(), { target: { value: '2026-10-01' } })
  view.rerender(<DashboardFilters
    range={{ mode: 'month', from: '2026-11-01', to: '2026-11-29' }}
    onChange={onChange}
  />)
  expect(from()).toHaveValue('2026-10-01')
  fireEvent.change(to(), { target: { value: '2026-10-05' } })
  await user.click(screen.getByRole('button', { name: i18n.t('merchant.orders.applyDate'), exact: true }))
  expect(onChange).toHaveBeenLastCalledWith({ mode: 'custom', from: '2026-10-01', to: '2026-10-05' })
  view.rerender(<DashboardFilters
    range={{ mode: 'custom', from: '2026-10-01', to: '2026-10-05' }}
    onChange={onChange}
  />)
  await user.click(custom())
  expect(from()).toHaveValue('2026-10-01')
  expect(to()).toHaveValue('2026-10-05')
})
