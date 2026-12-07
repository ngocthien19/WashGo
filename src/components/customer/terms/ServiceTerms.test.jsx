import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { customerPolicyApi } from '~/apis/customer/customerPolicyApi'
import ServiceTerms from './ServiceTerms'

vi.mock('~/apis/customer/customerPolicyApi', () => ({ customerPolicyApi: { get: vi.fn(), getPublic: vi.fn(), acknowledge: vi.fn() } }))
const policy = (accepted = false, version = 'v1') => ({ terms: { version, title: 'Terms', content: 'Server policy content', effectiveFrom: '2026-11-01T00:00:00Z' }, rules: { depositWindowMinutes: 45, cancelLatePendingPercent: 20, cancelDepositedPercent: 30, cancelCollectedPercent: 50 }, accepted, requiresAcceptance: !accepted, acceptedVersion: accepted ? version : null })
const content = (id = 'a') => (
  <ServiceTerms key={id}>
    {(open) => <button onClick={open}>Footer terms</button>}
  </ServiceTerms>
)
beforeEach(async () => {
  vi.clearAllMocks(); await i18n.changeLanguage('en')
})
it('guests can read public terms without requesting customer consent or acknowledging', async () => {
  customerPolicyApi.getPublic.mockResolvedValue({ ...policy(false), requiresAcceptance: false })
  render(<ServiceTerms guest>
    {open => <button onClick={open}>Public terms</button>}
  </ServiceTerms>)
  await waitFor(() => expect(customerPolicyApi.getPublic).toHaveBeenCalled())
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Public terms' }))
  await screen.findByText('Server policy content')
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  expect(customerPolicyApi.get).not.toHaveBeenCalled()
  expect(customerPolicyApi.acknowledge).not.toHaveBeenCalled()
})
it('requires checked consent before acknowledging and only allows closing after acceptance', async () => {
  const user = userEvent.setup()
  let accepted = false
  customerPolicyApi.get.mockImplementation(async () => policy(accepted))
  customerPolicyApi.acknowledge.mockImplementation(async () => {
    accepted = true; return policy(true)
  })
  const view = render(content())
  await screen.findByRole('dialog', { name: 'Terms', exact: true })
  await waitFor(() => expect(screen.getByText('Server policy content')).toBeVisible())
  expect(screen.queryByRole('button', { name: 'Close', exact: true })).not.toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('dialog')).toBeVisible()
  expect(customerPolicyApi.acknowledge).not.toHaveBeenCalled()
  view.rerender(content('b'))
  await screen.findByRole('dialog', { name: 'Terms', exact: true })
  expect(screen.getByRole('button', { name: 'I agree to the terms' })).toBeDisabled()
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: 'I agree to the terms' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(customerPolicyApi.acknowledge).toHaveBeenCalledExactlyOnceWith('v1')
  view.rerender(content('c'))
  await user.click(screen.getByRole('button', { name: 'Footer terms' }))
  await screen.findByText('Server policy content')
  expect(screen.queryByRole('button', { name: 'I agree to the terms' })).not.toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Close', exact: true })).toHaveLength(2)
})
it('an acknowledgement failure keeps the version available for checking, without accepting locally', async () => {
  customerPolicyApi.get.mockResolvedValue(policy())
  customerPolicyApi.acknowledge.mockRejectedValue(new Error('Server unavailable'))
  render(content())
  await userEvent.click(await screen.findByRole('checkbox'))
  await userEvent.click(screen.getByRole('button', { name: 'I agree to the terms' }))
  await screen.findByRole('alert')
  expect(screen.queryByRole('button', { name: 'Close', exact: true })).not.toBeInTheDocument()
  await waitFor(() => expect(screen.getByRole('button', { name: 'I agree to the terms' })).toBeEnabled())
})

it('allows closing and retrying a failed manual read without granting consent', async () => {
  const user = userEvent.setup()
  customerPolicyApi.get.mockRejectedValue(new Error('No active terms are available.'))
  render(content())
  await waitFor(() => expect(customerPolicyApi.get).toHaveBeenCalled())
  await user.click(screen.getByRole('button', { name: 'Footer terms' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong. Please try again.')
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  await user.click(screen.getAllByRole('button', { name: 'Close', exact: true }).at(-1))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  await user.click(screen.getByRole('button', { name: 'Footer terms' }))
  await screen.findByRole('alert')
  await user.click(screen.getAllByRole('button', { name: 'Close', exact: true })[0])
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  await user.click(screen.getByRole('button', { name: 'Footer terms' }))
  customerPolicyApi.get.mockResolvedValue(policy())
  await user.click(await screen.findByRole('button', { name: 'Try again' }))
  await screen.findByText('Server policy content')
  expect(screen.queryByRole('button', { name: 'Close', exact: true })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'I agree to the terms' })).toBeDisabled()
  expect(customerPolicyApi.acknowledge).not.toHaveBeenCalled()
})

it('keeps known mandatory consent locked when refreshing after a failed acknowledgement', async () => {
  const user = userEvent.setup()
  customerPolicyApi.get.mockResolvedValueOnce(policy()).mockRejectedValue(new Error('Terms service unavailable'))
  customerPolicyApi.acknowledge.mockRejectedValue(new Error('Could not accept'))
  render(content())
  await user.click(await screen.findByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: 'I agree to the terms' }))
  await screen.findByRole('button', { name: 'Try again' })
  expect(screen.queryByRole('button', { name: 'Close', exact: true })).not.toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('dialog')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'I agree to the terms' })).not.toBeInTheDocument()
})
