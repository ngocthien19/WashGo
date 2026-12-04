import { USER_ROLES } from '~/utils/config/constants'
import { useDispatch, useSelector } from 'react-redux'
import { lazy, Suspense } from 'react'
import { completeFirstPasswordChange } from '~/redux/auth/authSlice'
import LoadingScreen from '~/components/LoadingScreen/LoadingScreen'
import RainBackground from '~/components/motion/RainBackground'

const PasswordDialog = lazy(() => import('./PasswordDialog'))

export default function FirstPasswordGate({ children }) {
  const { user, passwordChangePendingIds = [] } = useSelector(state => state.auth)
  const dispatch = useDispatch()
  const required = [USER_ROLES.MERCHANT, USER_ROLES.SHIPPER].includes(user?.role) && (user.requiresPasswordChange === true || passwordChangePendingIds.includes(user.id))
  if (!required) {
    return children
  }
  return (
    <main className="relative isolate min-h-dvh overflow-hidden bg-background">
      <RainBackground
        vivid
        className="-z-10"
      />
      <Suspense fallback={<LoadingScreen />}>
        <PasswordDialog
          key={user.id}
          mandatory
          onSaved={() => dispatch(completeFirstPasswordChange({ id: user.id }))}
        />
      </Suspense>
    </main>
  )
}
