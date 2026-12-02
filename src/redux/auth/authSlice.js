import { createSlice } from '@reduxjs/toolkit'
import { missingCustomerContact } from '~/utils/auth/customerProfileCompletion'
const initialState = { user: null, accessToken: null, refreshToken: null, expiresAt: null }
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
      ...payload
    }),
    dismissCustomerProfileReminder: state => {
      state.customerProfileReminderDismissed = true
    },
    setUser: (state, { payload }) => {
      state.user = payload
    },
    updateCustomerIdentity: (state, { payload }) => {
      if (state.user && payload.id && state.user.id === payload.id) {
        state.user.fullName = payload.fullName
        state.user.phone = payload.phone
        state.user.avatar = payload.avatarUrl
        if (state.user.role === 'Customer' && 'address' in payload && 'city' in payload) {
          state.customerProfileComplete = missingCustomerContact(payload).length === 0
        }
      }
    },
    clearSession: (_, { payload }) => payload?.signedOut
      ? { ...initialState, signedOut: true }
      : ['locked', 'deleted', 'sessionEnded'].includes(payload?.notice)
        ? { ...initialState, notice: payload.notice, ...(typeof payload.reason === 'string' && ['locked', 'deleted'].includes(payload.notice) ? { noticeReason: payload.reason.trim().slice(0, 1000) } : {}) }
        : initialState
  }
})
export const { setSession, setUser, updateCustomerIdentity, clearSession, dismissCustomerProfileReminder } = authSlice.actions
export default authSlice.reducer
