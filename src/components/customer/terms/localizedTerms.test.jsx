import { act, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { localizedTerms } from './localizedTerms'
import ServiceTerms from './ServiceTerms'
import { customerPolicyApi } from '~/apis/customer/customerPolicyApi'

vi.mock('~/apis/customer/customerPolicyApi', () => ({ customerPolicyApi: { get: vi.fn(), getPublic: vi.fn(), acknowledge: vi.fn() } }))

it('translates the complete baseline in the open modal and switches back without refetching or acknowledging', async () => {
  const baseline = i18n.getResource('vi', 'translation', 'customer.policyBaseline')
  const policy = { terms: { ...baseline, version: '1.0' }, rules: { depositWindowMinutes: 45, unpaidStorageAfterDays: 9 }, requiresAcceptance: true, accepted: false }
  customerPolicyApi.get.mockResolvedValue(policy)
  await i18n.changeLanguage('en')
  render(<ServiceTerms>
    {() => null}
  </ServiceTerms>)
  await screen.findByRole('dialog', { name: 'WashGo terms of service' })
  await waitFor(() => expect(screen.getByRole('heading', { name: /Booking and drop-off/ })).toBeVisible())
  expect(screen.getByText(/after you create an order/i)).toBeVisible()
  expect(screen.getByText(/Personal data/)).toBeVisible()
  expect(screen.getByText(/45/)).toBeVisible()
  expect(screen.getByText(/9/)).toBeVisible()
  expect(screen.queryByText(/Đặt đơn và gửi đồ/)).not.toBeInTheDocument()
  const calls = customerPolicyApi.get.mock.calls.length
  await act(async () => i18n.changeLanguage('vi'))
  expect(screen.getByRole('dialog', { name: baseline.title })).toBeVisible()
  expect(screen.getByRole('heading', { name: /Đặt đơn và gửi đồ/ })).toBeVisible()
  expect(customerPolicyApi.get).toHaveBeenCalledTimes(calls)
  expect(customerPolicyApi.acknowledge).not.toHaveBeenCalled()
  expect(policy.terms.content).toBe(baseline.content)
})

it('does not substitute a changed policy just because its version or headings match the baseline', async () => {
  await i18n.changeLanguage('en')
  const baseline = i18n.getResource('vi', 'translation', 'customer.policyBaseline')
  const custom = { ...baseline, version: '1.0', content: baseline.content.replace('7 ngày', '14 ngày') }
  expect(localizedTerms(custom, i18n)).toBe(custom)
  expect(localizedTerms({ ...baseline, version: '2', content: baseline.content.replaceAll('\n', '\r\n') }, i18n).version).toBe('2')
})
