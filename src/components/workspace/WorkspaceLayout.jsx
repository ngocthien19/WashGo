import OverflowTooltip from '~/components/OverflowTooltip'
import useInlineProgress from '~/hooks/useInlineProgress'
import { USER_ROLES } from '~/utils/config/constants'
import { useLayoutEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion, useScroll } from 'framer-motion'
import { Store, UserRound, Menu, ChevronDown, LogOut, Bell, ChevronLeft } from 'lucide-react'
import Brand from '~/components/Brand/Brand'
import UserAvatar from '~/components/UserAvatar/UserAvatar'
import LanguageSwitcher from '~/components/LanguageSwitcher/LanguageSwitcher'
import ThemeToggle from '~/components/ThemeToggle/ThemeToggle'
import DisplayControls from '~/components/DisplayControls/DisplayControls'
import NotificationProvider from '~/components/notifications/NotificationProvider'
import NotificationBell from '~/components/notifications/NotificationBell'
import { Button } from '~/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '~/components/ui/dropdown-menu'
import NavTooltip from './NavTooltip'
import MobileSidebar from '~/components/navigation/MobileSidebar'
import { authApi } from '~/apis/auth/authApi'
import { clearSession } from '~/redux/auth/authSlice'
import { notify } from '~/utils/notifications/notifications'
import { getApiError } from '~/utils/http/apiError'
import { OrderRoleContext } from '~/components/orders/orderPresentation'

export default function WorkspaceLayout({ navigation, homeHref, profileHref, notificationsHref, resolveNotificationHref, accountIdentity, context, prefix = 'merchant', admin = false }) {
  const showInlineProgress = useInlineProgress()
  const navHref = (key) => navigation.find((item) => item[0] === key)?.[2]
  const { t } = useTranslation()
  const { user, refreshToken } = useSelector((state) => state.auth)
  // Approved store details take precedence over the older login snapshot for presentation only.
  const displayUser = accountIdentity?.id && accountIdentity.id === user?.id ? { ...user, ...accountIdentity } : user
  const dispatch = useDispatch()
  const { pathname } = useLocation()
  const { scrollYProgress } = useScroll({ trackContentSize: true })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [pending, setPending] = useState(false)
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])
  const logout = async () => {
    if (pending) {
      return
    }
    setPending(true)
    try {
      await authApi.logout(refreshToken)
      window.google?.accounts?.id?.disableAutoSelect?.()
      dispatch(clearSession({ signedOut: true }))
    } catch (error) {
      notify.error(getApiError(error))
    } finally {
      setPending(false)
    }
  }
  const nav = (mobile = false) => {
    const compact = collapsed && !mobile
    return (
      <nav
        aria-label={t(`${prefix}.navigation`)}
        className="space-y-1"
      >
        {navigation.map(([key, Icon, href, enabled = true]) => (
          <NavTooltip
            key={key}
            content={enabled ? t(`${prefix}.nav.${key}`) : `${t(`${prefix}.nav.${key}`)} · ${t('admin.comingSoon')}`}
            show={compact}
            disabled={!enabled}
          >
            <Link
              to={enabled ? href : undefined}
              role={!enabled ? 'link' : undefined}
              aria-disabled={!enabled || undefined}
              tabIndex={!enabled ? -1 : undefined}
              onClick={() => setMobileOpen(false)}
              aria-current={enabled && (key === 'overview' ? pathname === navHref(key) : pathname.startsWith(navHref(key))) ? 'page' : undefined}
              aria-label={t(`${prefix}.nav.${key}`)}

              className={`flex w-full items-center overflow-hidden px-4 transition-[gap,background-color,color] duration-300 ease-in-out motion-reduce:transition-none ${enabled ? 'hover:bg-primary/12 hover:text-primary focus-visible:bg-primary/12 focus-visible:text-primary' : 'pointer-events-none opacity-45'} ${compact ? 'gap-0' : 'gap-3'} rounded-xl py-3 text-base font-semibold ${enabled && (key === 'overview' ? pathname === navHref(key) : pathname.startsWith(navHref(key))) ? 'bg-primary/12 text-primary' : 'text-muted-foreground'}`}
            >
              <Icon
                size={19}
                className="shrink-0"
              />
              <span
                className={`workspace-sidebar-label ${compact ? 'max-w-0 opacity-0' : 'max-w-64 opacity-100'}`}
                aria-hidden={compact || undefined}
              >
                {t(`${prefix}.nav.${key}`)}
              </span>
            </Link>
          </NavTooltip>
        ))}
      </nav>
    )
  }
  const logoutButton = (compact = false) => (
    <NavTooltip
      content={t('common.signOut')}
      show={compact}
    >
      <Button
        variant="ghost"
        disabled={pending}
        onClick={logout}
        aria-label={t(pending && showInlineProgress ? 'common.signingOut' : 'common.signOut')}

        className={`h-12 w-full justify-start overflow-hidden rounded-xl px-4 text-base text-destructive transition-[gap,background-color,color] duration-300 ease-in-out motion-reduce:transition-none hover:bg-destructive/10 hover:text-destructive ${compact ? 'gap-0' : 'gap-3'}`}
      >
        <LogOut size={19} />
        <span
          className={`workspace-sidebar-label ${compact ? 'max-w-0 opacity-0' : 'max-w-64 opacity-100'}`}
          aria-hidden={compact || undefined}
        >
          {t(pending && showInlineProgress ? 'common.signingOut' : 'common.signOut')}
        </span>
      </Button>
    </NavTooltip>
  )
  return (
    <NotificationProvider
      listHref={notificationsHref}
      resolveHref={resolveNotificationHref}
    >
      <div className="min-h-dvh bg-background text-foreground">
        <header className={`sticky top-0 z-40 border-b border-border transition-none lg:transition-[margin-left] duration-300 ease-in-out motion-reduce:transition-none ${admin || prefix === 'shipper' ? 'bg-card' : 'bg-card/95'} backdrop-blur-md ${collapsed ? 'lg:ml-20' : admin ? 'lg:ml-72' : 'lg:ml-64'}`}>
          <div className="flex min-h-20 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-3 lg:hidden">
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label={t(`${prefix}.openNavigation`)}
                aria-expanded={mobileOpen}
                aria-controls="workspace-mobile-navigation"
                aria-haspopup="dialog"
                onClick={() => setMobileOpen(!mobileOpen)}
              >
                <Menu size={20} />
              </Button>
              <Brand
                to={homeHref}
                wordmarkClassName="hidden sm:inline"
              />
            </div>
            <span className="hidden rounded-lg border border-primary/20 bg-primary/10 px-3 py-1.5 text-sm font-bold text-primary lg:inline-flex">
              {t(`${prefix}.workspace`)}
            </span>
            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              <NotificationBell />
              <div className="hidden items-center gap-2 lg:flex">
                <LanguageSwitcher />
                <ThemeToggle inline />
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger render={(
                  <Button
                    variant="ghost"
                    className="h-11 gap-2 rounded-full px-1.5"
                    aria-label={t('customer.openAccountMenu')}
                    tooltip={displayUser?.fullName || t('common.account')}
                  />
                )}
                >
                  <UserAvatar
                    avatar={displayUser?.avatar}
                    fullName={displayUser?.fullName}
                  />
                  <span className="hidden max-w-40 truncate text-base font-semibold lg:inline">
                    {displayUser?.fullName || t('common.account')}
                  </span>
                  <ChevronDown size={14} />
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <div className="border-b border-border px-3 py-3">
                    <OverflowTooltip>
                      <p className="truncate font-semibold">
                        {displayUser?.fullName}
                      </p>
                    </OverflowTooltip>
                    <p className="mt-1 break-all text-xs text-muted-foreground">
                      {user?.email}
                    </p>
                  </div>
                  <DropdownMenuItem render={<Link to={profileHref} />}>
                    {prefix === 'merchant' ? <Store size={16} /> : <UserRound size={16} />}
                    {t(`${prefix}.nav.profile`)}
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link to={notificationsHref} />}>
                    <Bell size={16} />
                    {t('customer.profile.allNotifications')}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={pending}
                    onClick={logout}
                    className="text-destructive"
                  >
                    <LogOut size={16} />
                    {t(pending && showInlineProgress ? 'common.signingOut' : 'common.signOut')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <div
            aria-hidden="true"
            data-workspace-scroll-progress
            className="pointer-events-none absolute inset-x-0 top-0 h-1 overflow-hidden bg-primary/10 dark:bg-[var(--scrollbar-thumb)]/10"
          >
            <motion.div
              className="h-full origin-left bg-primary dark:bg-[var(--scrollbar-thumb)]"
              style={{ scaleX: scrollYProgress }}
            />
          </div>
        </header>
        <MobileSidebar
          open={mobileOpen}
          onOpenChange={setMobileOpen}
          title={t(`${prefix}.navigation`)}
          homeHref={homeHref}
          id="workspace-mobile-navigation"
          footer={(
            <>
              <DisplayControls variant="menu" />
              {logoutButton()}
            </>
          )}
        >
          {nav(true)}
        </MobileSidebar>
        <aside className={`group/sidebar fixed inset-y-0 left-0 z-45 hidden flex-col border-r border-border transition-[width] duration-300 ease-in-out motion-reduce:transition-none ${admin ? 'bg-indigo-50/70 dark:bg-indigo-950/30' : 'bg-card'} lg:flex ${collapsed ? 'w-20' : admin ? 'w-72' : 'w-64'}`}>
          <div className="flex h-20 shrink-0 items-center justify-center border-b border-border px-4">
            <NavTooltip
              content="WashGo"
              show={collapsed}
            >
              <Brand
                to={homeHref}
                label="WashGo"
                className={`transition-[gap] duration-300 ease-in-out motion-reduce:transition-none ${collapsed ? 'gap-0' : 'gap-2'}`}
                wordmarkClassName={`workspace-sidebar-label ${collapsed ? 'max-w-0 opacity-0' : 'max-w-32 opacity-100'}`}
              />
            </NavTooltip>
          </div>
          <div className="absolute -right-3 top-24 z-50 opacity-0 transition-opacity motion-reduce:transition-none group-hover/sidebar:opacity-100 group-focus-within/sidebar:opacity-100 focus-within:opacity-100">
            <NavTooltip
              content={t(collapsed ? `${prefix}.expandNavigation` : `${prefix}.collapseNavigation`)}
              show
            >
              <Button
                variant="outline"
                size="icon"
                className="size-6 rounded-full border-slate-400 bg-slate-200 text-slate-800 shadow-md hover:bg-slate-300 aria-expanded:bg-slate-200 dark:border-slate-500 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600 dark:aria-expanded:bg-slate-700"
                aria-label={t(collapsed ? `${prefix}.expandNavigation` : `${prefix}.collapseNavigation`)}
                aria-expanded={!collapsed}
                onClick={() => setCollapsed(value => !value)}
              >
                <ChevronLeft
                  size={13}
                  className={`transition-transform duration-300 ease-in-out motion-reduce:transition-none ${collapsed ? 'rotate-180' : 'rotate-0'}`}
                />
              </Button>
            </NavTooltip>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-6">
            {nav()}
          </div>
          <div className="shrink-0 border-t border-border p-3">
            {logoutButton(collapsed)}
          </div>
        </aside>
        <main className={`min-w-0 p-4 transition-none lg:transition-[margin-left] duration-300 ease-in-out motion-reduce:transition-none sm:p-6 lg:p-8 ${collapsed ? 'lg:ml-20' : admin ? 'lg:ml-72' : 'lg:ml-64'}`}>
          <OrderRoleContext.Provider value={user?.role || (admin ? USER_ROLES.ADMIN : prefix === 'shipper' ? USER_ROLES.SHIPPER : USER_ROLES.MERCHANT)}>
            <Outlet context={{ ...context, logout, logoutPending: pending }} />
          </OrderRoleContext.Provider>
        </main>
      </div>
    </NotificationProvider>
  )
}
