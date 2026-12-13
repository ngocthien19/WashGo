import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import i18n from '~/i18n'
import { authApi as api } from '~/apis/auth/authApi'
import { AUTH_ROUTES, OTP_PURPOSE, OTP_CONFIG } from '~/utils/config/constants'
import RegisterPage from './Register/RegisterPage'
import ForgotPasswordPage from './ForgotPassword/ForgotPasswordPage'
import VerifyOtpPage from './VerifyOtp/VerifyOtpPage'
import ResetPasswordPage from './ResetPassword/ResetPasswordPage'
vi.mock('~/apis/auth/authApi', () => ({ authApi: { sendOtp: vi.fn(), verifyOtp: vi.fn(), register: vi.fn(), resetPassword: vi.fn() } }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn() } }))
const registration = { fullName: 'Test Customer', email: 'test@example.test', phone: '0901234567', password: 'SafePass123!', confirmPassword: 'SafePass123!' }
const flow = () => ({ email: registration.email, purpose: OTP_PURPOSE.FORGOT_PASSWORD, sentAt: Date.now() - OTP_CONFIG.RESEND_DELAY_MS - 1000 })
const Location = () => (
  <p data-testid="location">
    {useLocation().pathname}
  </p>
)
const mount = (Page, initialFlow) => {
  const setFlow = vi.fn(); render(<MemoryRouter initialEntries={['/form']}>
    <Routes>
      <Route element={<Outlet context={{ flow: initialFlow, setFlow }} />}>
        <Route
          path="/form"
          element={<Page />}
        />
      </Route>
      <Route
        path="*"
        element={<Location />}
      />
    </Routes>
  </MemoryRouter>); return setFlow
}
const submit = () => fireEvent.submit(document.querySelector('form'))
const change = (name, value) => fireEvent.change(document.querySelector(`[name="${name}"]`), { target: { value } })
const enterOtp = () => fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: '123456' } })
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); api.sendOtp.mockResolvedValue({}); api.verifyOtp.mockResolvedValue({ verified: true, verificationToken: 'scoped-token' }); api.register.mockResolvedValue({}); api.resetPassword.mockResolvedValue({})
})
it.each([RegisterPage, ForgotPasswordPage])('validates credentials before requesting an OTP', async Page => {
  mount(Page); submit(); await waitFor(() => expect(document.querySelectorAll('[aria-invalid="true"]').length).toBeGreaterThan(0)); expect(api.sendOtp).not.toHaveBeenCalled()
})
it.each([true, false])('sends a registration OTP only on valid data, success=%s', async success => {
  if (!success) {
    api.sendOtp.mockRejectedValue(new Error('common.somethingWentWrongPleaseTryAgain'))
  }
  const setFlow = mount(RegisterPage); for (const [key, value] of Object.entries(registration)) {
    change(key, value)
  } submit()
  await waitFor(() => expect(api.sendOtp).toHaveBeenCalledWith({ ...registration, purpose: OTP_PURPOSE.REGISTER }))
  if (success) {
    expect(await screen.findByTestId('location')).toHaveTextContent(AUTH_ROUTES.VERIFY_OTP); expect(setFlow).toHaveBeenCalledWith(expect.objectContaining({ registration, purpose: OTP_PURPOSE.REGISTER, sentAt: expect.any(Number) }))
  } else {
    expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(setFlow).not.toHaveBeenCalled()
  }
})
it.each([true, false])('keeps forgot-password navigation dependent on the OTP API, success=%s', async success => {
  if (!success) {
    api.sendOtp.mockRejectedValue(new Error('common.somethingWentWrongPleaseTryAgain'))
  }
  const setFlow = mount(ForgotPasswordPage); change('email', '  TEST@example.test  '); submit()
  await waitFor(() => expect(api.sendOtp).toHaveBeenCalledWith({ email: registration.email, purpose: OTP_PURPOSE.FORGOT_PASSWORD }))
  if (success) {
    expect(await screen.findByTestId('location')).toHaveTextContent(AUTH_ROUTES.VERIFY_OTP)
  } else {
    expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(setFlow).not.toHaveBeenCalled()
  }
})
it.each([null, { completed: true }])('redirects OTP without a usable flow (%j)', async value => {
  mount(VerifyOtpPage, value); expect(await screen.findByTestId('location')).toHaveTextContent(value?.completed ? AUTH_ROUTES.LOGIN : AUTH_ROUTES.FORGOT_PASSWORD); expect(api.verifyOtp).not.toHaveBeenCalled()
})
it.each([{ verified: false }, { verified: true }, { verified: true, verificationToken: 'token' }])('requires backend verification and a reset token before advancing: %j', async result => {
  api.verifyOtp.mockResolvedValue(result); const setFlow = mount(VerifyOtpPage, flow()); enterOtp(); submit()
  await waitFor(() => expect(api.verifyOtp).toHaveBeenCalledWith({ email: registration.email, code: '123456', purpose: OTP_PURPOSE.FORGOT_PASSWORD }))
  if (result.verified && result.verificationToken) {
    expect(await screen.findByTestId('location')).toHaveTextContent(AUTH_ROUTES.RESET_PASSWORD); expect(setFlow).toHaveBeenCalledWith(expect.objectContaining({ verificationToken: 'token' }))
  } else {
    expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(setFlow).not.toHaveBeenCalled()
  }
})
it.each([false, true])('registers only with a verified token, cached=%s', async cached => {
  const value = { ...flow(), purpose: OTP_PURPOSE.REGISTER, registration, ...(cached ? { verificationToken: 'cached' } : {}) }
  const setFlow = mount(VerifyOtpPage, value); enterOtp(); submit()
  expect(await screen.findByTestId('location')).toHaveTextContent(AUTH_ROUTES.LOGIN)
  expect(api.register).toHaveBeenCalledWith({ ...registration, verificationToken: cached ? 'cached' : 'scoped-token' })
  expect(setFlow).toHaveBeenLastCalledWith({ completed: true })
  expect(api.verifyOtp).toHaveBeenCalledTimes(cached ? 0 : 1)
})
it('does not register when OTP verification returns no token', async () => {
  api.verifyOtp.mockResolvedValue({ verified: false }); mount(VerifyOtpPage, { ...flow(), purpose: OTP_PURPOSE.REGISTER, registration }); enterOtp(); submit()
  expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(api.register).not.toHaveBeenCalled()
})
it('prevents verification with an expired OTP', async () => {
  mount(VerifyOtpPage, { ...flow(), sentAt: Date.now() - OTP_CONFIG.VALIDITY_MS - 1000 }); enterOtp(); submit()
  expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(api.verifyOtp).not.toHaveBeenCalled()
})
it.each([true, false])('resends explicitly and resets the flow token only on success=%s', async success => {
  if (!success) {
    api.sendOtp.mockRejectedValue(new Error('common.somethingWentWrongPleaseTryAgain'))
  }
  const value = { ...flow(), verificationToken: 'old-token' }; const setFlow = mount(VerifyOtpPage, value)
  fireEvent.click(screen.getByTestId('resend-otp'))
  await waitFor(() => expect(api.sendOtp).toHaveBeenCalledWith({ email: registration.email, purpose: value.purpose }))
  if (success) {
    await waitFor(() => expect(setFlow).toHaveBeenCalledWith({ ...value, sentAt: expect.any(Number), verificationToken: null }))
  } else {
    expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(setFlow).not.toHaveBeenCalled()
  }
})
it.each([null, { completed: true }, { purpose: OTP_PURPOSE.REGISTER, verificationToken: 'token' }, { purpose: OTP_PURPOSE.FORGOT_PASSWORD }])('blocks direct reset access without its verified flow (%j)', async value => {
  mount(ResetPasswordPage, value); expect(await screen.findByTestId('location')).toHaveTextContent(value?.completed ? AUTH_ROUTES.LOGIN : AUTH_ROUTES.FORGOT_PASSWORD); expect(api.resetPassword).not.toHaveBeenCalled()
})
it.each([true, false])('resets with the scoped token and clears the flow only on success=%s', async success => {
  if (!success) {
    api.resetPassword.mockRejectedValue(new Error('common.somethingWentWrongPleaseTryAgain'))
  }
  const setFlow = mount(ResetPasswordPage, { ...flow(), verificationToken: 'token' })
  change('newPassword', 'SafePass123!'); change('confirmNewPassword', 'SafePass123!'); submit()
  await waitFor(() => expect(api.resetPassword).toHaveBeenCalledWith({ email: registration.email, verificationToken: 'token', newPassword: 'SafePass123!', confirmNewPassword: 'SafePass123!' }))
  if (success) {
    expect(await screen.findByTestId('location')).toHaveTextContent(AUTH_ROUTES.LOGIN); expect(setFlow).toHaveBeenCalledWith({ completed: true })
  } else {
    expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(setFlow).not.toHaveBeenCalled()
  }
})
