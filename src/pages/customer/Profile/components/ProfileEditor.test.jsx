import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import auth from '~/redux/auth/authSlice'
import i18n from '~/i18n'
import { customerProfileApi } from '~/apis/customer/customerProfileApi'
import { accountSecurityApi } from '~/apis/auth/accountSecurityApi'
import { TooltipProvider } from '~/components/ui/tooltip'
import ProfileEditor from './ProfileEditor'

vi.mock('~/components/motion/ScrollSection', () => ({
  default: ({ children }) => (
    <div>
      {children}
    </div>
  )
}))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn() } }))

const profile = {
  id: 'customer-1', email: 'alex@example.test', fullName: 'Alex Nguyen', phone: '0901234567',
  address: '123 Le Loi', district: 'Quan 1', city: 'TP. Ho Chi Minh', avatarUrl: null,
  totalOrders: 0, totalSpent: 0, loyaltyPoints: 0
}

describe('profile editing', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
    vi.spyOn(accountSecurityApi, 'security').mockResolvedValue({ hasPassword: true, googleLinked: false, twoFactorSupported: false, twoFactorEnabled: false, activeSessions: 1, passwordChangedAt: null })
    vi.spyOn(accountSecurityApi, 'sessions').mockResolvedValue({ items: [], current: null, total: 0, page: 1, take: 10, hasMore: false })
  })

  it('keeps edits after a failed save and synchronizes identity after retry', async () => {
    const user = userEvent.setup()
    const store = configureStore({ reducer: { auth }, preloadedState: {
      auth: { user: { id: profile.id, role: 'Customer' }, accessToken: 'access', refreshToken: 'refresh' }
    } })
    const update = vi.spyOn(customerProfileApi, 'updateProfile')
      .mockRejectedValueOnce(new Error('customer.profile.requestError'))
      .mockResolvedValueOnce({ ...profile, fullName: 'Alex Updated' })
    render(
      <Provider store={store}>
        <TooltipProvider>
          <ProfileEditor profile={profile} />
        </TooltipProvider>
      </Provider>
    )
    expect(screen.queryByLabelText('Full name', { exact: true })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit profile', exact: true }))
    const save = screen.getByRole('button', { name: 'Save changes', exact: true })
    expect(save).toBeDisabled()
    await user.clear(screen.getByLabelText('Full name', { exact: true }))
    await user.type(screen.getByLabelText('Full name', { exact: true }), 'Alex Updated')
    await user.click(save)
    const profileForm = within(screen.getByLabelText('Full name', { exact: true }).closest('form'))
    expect(await profileForm.findByRole('alert')).toHaveTextContent('Unable to load or update your profile')
    expect(screen.getByLabelText('Full name', { exact: true })).toHaveValue('Alex Updated')
    await user.click(save)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(update).toHaveBeenLastCalledWith({
      fullName: 'Alex Updated', phone: profile.phone, address: profile.address,
      city: profile.city, avatarUrl: null
    }, expect.any(AbortSignal))
    expect(store.getState().auth.user.fullName).toBe('Alex Updated')
    expect(store.getState().auth.user.role).toBe('Customer')
    await user.click(screen.getByRole('button', { name: 'Edit profile', exact: true }))
    const email = screen.getByLabelText('Email', { exact: true })
    expect(email).toBeDisabled()
    expect(email).toHaveValue(profile.email)
    await user.click(email)
    expect(email).not.toHaveFocus()
    screen.getByLabelText('Phone number', { exact: true }).focus()
    await user.tab()
    expect(email).not.toHaveFocus()
  }, 15000)
})
