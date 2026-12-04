import { USER_ROLES } from '~/utils/config/constants'
import { createSlice } from '@reduxjs/toolkit'
import { missingCustomerContact } from '~/utils/auth/customerProfileCompletion'
const initialState = { user: null, accessToken: null, refreshToken: null, expiresAt: null }
const passwordRequirement = (state, user) => {
  const ids = (state.passwordChangePendingIds || []).filter(id => !(id === user?.id && user.requiresPasswordChange === false))
  const pending = user?.id && [USER_ROLES.MERCHANT, USER_ROLES.SHIPPER].includes(user.role) && (user.requiresPasswordChange === true || (user.requiresPasswordChange === undefined && user.firstLogin === true))
    ? [...new Set([...ids, user.id])] : ids
  return pending.length ? { passwordChangePendingIds: pending } : {}
}
const authSlice = createSlice({
  name: 'auth', initialState,
  reducers: {
    setSession: (state, { payload }) => ({
      ...initialState,
      ...(state.user?.id && state.user.id === payload.user?.id && state.customerProfileReminder ? {
        customerProfileReminder: true,
        customerProfileReminderDismissed: state.customerProfileReminderDismissed,
        customerProfileComplete: state.customerProfileComplete
      } : {}),
      ...payload,
      ...passwordRequirement(state, payload.user)
    }),
    dismissCustomerProfileReminder: state => {
      state.customerProfileReminderDismissed = true
    },
    setUser: (state, { payload }) => {
      const requirement = passwordRequirement(state, payload)
      state.user = payload
      delete state.passwordChangePendingIds
      Object.assign(state, requirement)
    },
    completeFirstPasswordChange: (state, { payload }) => {
      if (payload.id !== state.user?.id || ![USER_ROLES.MERCHANT, USER_ROLES.SHIPPER].includes(state.user?.role)) {
        return
      }
      state.user.firstLogin = false
      state.user.requiresPasswordChange = false
      const pending = (state.passwordChangePendingIds || []).filter(id => id !== payload.id)
      if (pending.length) {
        state.passwordChangePendingIds = pending
      } else {
        delete state.passwordChangePendingIds
      }
    },
    updateCustomerIdentity: (state, { payload }) => {
      if (state.user && payload.id && state.user.id === payload.id) {
        state.user.fullName = payload.fullName
        state.user.phone = payload.phone
        state.user.avatar = payload.avatarUrl
        if (state.user.role === USER_ROLES.CUSTOMER && 'address' in payload && 'city' in payload) {
          state.customerProfileComplete = missingCustomerContact(payload).length === 0
        }
      }
    },
    clearSession: (state, { payload }) => ({ ...(payload?.signedOut
      ? { ...initialState, signedOut: true }
      : ['locked', 'deleted', 'sessionEnded'].includes(payload?.notice)
        ? { ...initialState, notice: payload.notice, ...(typeof payload.reason === 'string' && ['locked', 'deleted'].includes(payload.notice) ? { noticeReason: payload.reason.trim().slice(0, 1000) } : {}) }
        : initialState), ...passwordRequirement(state) })
  }
})
export const { setSession, setUser, updateCustomerIdentity, clearSession, dismissCustomerProfileReminder, completeFirstPasswordChange } = authSlice.actions
export default authSlice.reducer
