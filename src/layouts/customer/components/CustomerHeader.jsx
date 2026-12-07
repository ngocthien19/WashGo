import OverflowTooltip from '~/components/OverflowTooltip'
import useInlineProgress from '~/hooks/useInlineProgress'
import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useLocation } from 'react-router-dom'
import { Bell, ChevronDown, ClipboardList, LogOut, Menu, MessageSquareWarning, UserRound } from 'lucide-react'
import { notify } from '~/utils/notifications/notifications'
import { motion, useReducedMotion, useScroll } from 'framer-motion'
import { Button } from '~/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '~/components/ui/dropdown-menu'
import ThemeToggle from '~/components/ThemeToggle/ThemeToggle'
import LanguageSwitcher from '~/components/LanguageSwitcher/LanguageSwitcher'
import DisplayControls from '~/components/DisplayControls/DisplayControls'
import { authApi } from '~/apis/auth/authApi'
import { clearSession } from '~/redux/auth/authSlice'
import { AUTH_ROUTES, CUSTOMER_NAVIGATION, CUSTOMER_ROUTES, UI_TRANSITIONS, UI_MOTION } from '~/utils/config/constants'
import { getApiError } from '~/utils/http/apiError'
import { cn } from '~/lib/utils'
import Brand from '~/components/Brand/Brand'
import CustomerAvatar from '~/components/UserAvatar/UserAvatar'
import NotificationBell from '~/components/notifications/NotificationBell'
import MobileSidebar from '~/components/navigation/MobileSidebar'

export default function CustomerHeader() {
  const showInlineProgress = useInlineProgress()
  const { t } = useTranslation()
  const { user, refreshToken, accessToken } = useSelector((state) => state.auth)
  const dispatch = useDispatch()
  const { pathname } = useLocation()
  const reduceMotion = useReducedMotion()
  const { scrollYProgress } = useScroll({ trackContentSize: true })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const isActive = (href) => pathname === href || (href === CUSTOMER_ROUTES.ORDERS
    && pathname.startsWith(`${CUSTOMER_ROUTES.ORDERS}/`) && pathname !== CUSTOMER_ROUTES.CREATE_ORDER)

  const logout = async () => {
    if (pending) {
      return
    }
    setPending(true)
    try {
      await authApi.logout(refreshToken)
      window.google?.accounts?.id?.disableAutoSelect?.()
      setMobileOpen(false)
      dispatch(clearSession({ signedOut: true }))
    } catch (error) {
      notify.error(getApiError(error))
    } finally {
      setPending(false)
    }
  }

  const navigation = (mobile = false) => (
    <nav
      aria-label={mobile ? t('customer.mobileNavigation') : t('customer.mainNavigation')}
      className={cn('gap-1', mobile ? 'flex flex-col' : 'hidden self-stretch items-stretch lg:flex')}
    >
      {CUSTOMER_NAVIGATION.map((item) => item.pending ? (
        <span
          key={item.label}
          title={t('customer.comingInAFutureUpdate')}
          className="cursor-not-allowed rounded-lg px-3 py-2.5 text-base text-muted-foreground/60"
          aria-disabled="true"
        >
          {t(item.label)}
        </span>
      ) : (
        <Link
          key={item.label}
          to={item.href}
          onClick={() => {
            setMobileOpen(false)
            if (item.href === CUSTOMER_ROUTES.HOME) {
              window.scrollTo({ top: 0, behavior: 'instant' })
            }
          }}
          aria-current={isActive(item.href) ? 'page' : undefined}
          data-customer-nav={mobile ? 'mobile' : 'desktop'}
          className={cn('relative whitespace-nowrap px-3 py-2.5 text-base font-medium no-underline hover:text-primary lg:px-1.5 xl:px-3', mobile ? 'rounded-xl' : 'flex items-center', UI_TRANSITIONS.BUTTON, isActive(item.href) && 'text-primary')}
        >
          {isActive(item.href) && (
            <motion.span
              layoutId={`customer-active-nav-${mobile ? 'mobile' : 'desktop'}`}
              transition={{ duration: reduceMotion ? 0 : UI_MOTION.DURATION, ease: UI_MOTION.EASE }}
              className="pointer-events-none absolute inset-0"
              aria-hidden="true"
            >
              <span
                className={cn('absolute inset-0 bg-linear-to-t from-primary/15 via-primary/4 via-40% to-transparent to-80%', mobile && 'rounded-xl')}
                style={mobile ? undefined : { clipPath: 'polygon(12% 0, 88% 0, 100% 100%, 0 100%)' }}
              />
            </motion.span>
          )}
          <span className="relative">
            {t(item.label)}
          </span>
        </Link>
      ))}
    </nav>
  )

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur-md print:hidden">
      <div className="mx-auto flex min-h-20 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="size-9 lg:hidden"
            aria-label={t('customer.openNavigationMenu')}
            aria-expanded={mobileOpen}
            aria-haspopup="dialog"
            aria-controls="customer-mobile-navigation"
            onClick={() => setMobileOpen((value) => !value)}
          >
            <Menu size={20} />
          </Button>
          <Brand
            to={CUSTOMER_ROUTES.HOME}
            label={t('customer.washgoHome')}
            wordmarkClassName="hidden sm:inline"
            onClick={() => {
              setMobileOpen(false)
              window.scrollTo({ top: 0, behavior: 'instant' })
            }}
          />
        </div>
        {navigation()}
        <div className="flex items-center gap-1 sm:gap-2">
          {accessToken && <NotificationBell />}
          <div className="hidden items-center gap-2 lg:flex">
            <LanguageSwitcher />
            <ThemeToggle inline />
          </div>
          {accessToken ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={(
                  <Button
                    variant="ghost"
                    className="h-11 max-w-52 gap-2 rounded-full px-1.5 sm:pl-2"
                    aria-label={t('customer.openAccountMenu')}
                    tooltip={user?.fullName || t('customer.accountMenu')}
                  />
                )}
              >
                <CustomerAvatar
                  avatar={user?.avatar}
                  fullName={user?.fullName}
                />
                <span className="hidden max-w-24 truncate text-base xl:block xl:max-w-36">
                  {user?.fullName || t('common.account')}
                </span>
                <ChevronDown size={14} />
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <div className="border-b border-border px-3 py-3">
                  <OverflowTooltip>
                    <p className="truncate text-sm font-semibold">
                      {user?.fullName || t('customer.customer')}
                    </p>
                  </OverflowTooltip>
                  <p className="mt-1 break-all text-xs text-muted-foreground">
                    {user?.email}
                  </p>
                </div>
                <DropdownMenuItem
                  render={<Link to={CUSTOMER_ROUTES.PROFILE} />}
                  aria-current={pathname === CUSTOMER_ROUTES.PROFILE ? 'true' : undefined}
                >
                  <UserRound size={16} />
                  {t('customer.profile.title')}
                </DropdownMenuItem>
                <DropdownMenuItem render={<Link to={CUSTOMER_ROUTES.ORDERS} />}>
                  <ClipboardList size={16} />
                  {t('common.myOrders')}
                </DropdownMenuItem>
                <DropdownMenuItem render={<Link to={CUSTOMER_ROUTES.COMPLAINTS} />}>
                  <MessageSquareWarning size={16} />
                  {t('customer.profile.manageComplaints')}
                </DropdownMenuItem>
                <DropdownMenuItem render={<Link to={CUSTOMER_ROUTES.NOTIFICATIONS} />}>
                  <Bell size={16} />
                  {t('customer.profile.allNotifications')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={pending}
                  onClick={logout}
                  className="text-destructive"
                >
                  <LogOut size={16} />
                  {pending && showInlineProgress ? t('common.signingOut') : t('common.signOut')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                render={<Link to={AUTH_ROUTES.LOGIN} />}
                nativeButton={false}
                variant="outline"
                className="h-11 px-3 text-base"
              >
                {t('auth.signIn')}
              </Button>
              <Button
                render={<Link to={AUTH_ROUTES.REGISTER} />}
                nativeButton={false}
                className="hidden h-11 px-3 text-base sm:inline-flex"
              >
                {t('auth.register')}
              </Button>
            </div>
          )}
        </div>
      </div>
      <MobileSidebar
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        title={t('customer.mobileNavigation')}
        homeHref={CUSTOMER_ROUTES.HOME}
        id="customer-mobile-navigation"
        footer={(
          <>
            <DisplayControls
              variant="menu"
              immediateTheme
            />
            {accessToken ? (
              <Button
                variant="ghost"
                className="h-12 w-full justify-start gap-3 rounded-xl px-4 text-base text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={pending}
                onClick={logout}
              >
                <LogOut size={19} />
                {t(pending && showInlineProgress ? 'common.signingOut' : 'common.signOut')}
              </Button>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Button
                  render={<Link to={AUTH_ROUTES.LOGIN} />}
                  nativeButton={false}
                  variant="outline"
                  onClick={() => setMobileOpen(false)}
                  className="h-12 px-4 text-base font-semibold"
                >
                  {t('auth.signIn')}
                </Button>
                <Button
                  render={<Link to={AUTH_ROUTES.REGISTER} />}
                  nativeButton={false}
                  onClick={() => setMobileOpen(false)}
                  className="h-12 px-4 text-base font-semibold"
                >
                  {t('auth.register')}
                </Button>
              </div>
            )}
          </>
        )}
      >
        {navigation(true)}
      </MobileSidebar>
      <div
        aria-hidden="true"
        data-customer-scroll-progress
        className="pointer-events-none absolute inset-x-0 top-0 h-1 overflow-hidden bg-primary/10 dark:bg-[var(--scrollbar-thumb)]/10"
      >
        <motion.div
          className="h-full origin-left bg-primary dark:bg-[var(--scrollbar-thumb)]"
          style={{ scaleX: scrollYProgress }}
        />
      </div>
    </header>
  )
}
