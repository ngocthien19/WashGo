import { useCallback } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, ContactRound } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogHeader } from '~/components/ui/dialog'
import { Button } from '~/components/ui/button'
import { Tooltip, TooltipTrigger, TooltipContent } from '~/components/ui/tooltip'
import { customerProfileApi } from '~/apis/customer/customerProfileApi'
import { dismissCustomerProfileReminder } from '~/redux/auth/authSlice'
import { missingCustomerContact } from '~/utils/auth/customerProfileCompletion'
import { CUSTOMER_ROUTES } from '~/utils/config/constants'
import useCatalogResource from '~/hooks/useCatalogResource'

export default function ProfileCompletionReminder({ blocked = false }) {
  const { t } = useTranslation()
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user, customerProfileReminder, customerProfileReminderDismissed, customerProfileComplete } = useSelector(state => state.auth)
  const eligible = user?.role === 'Customer' && customerProfileReminder === true
  const load = useCallback(signal => eligible ? customerProfileApi.getProfile(signal) : Promise.resolve(null), [eligible])
  const resource = useCatalogResource(load)
  // Failed reads and responses belonging to another account are never treated as an incomplete profile.
  const missing = resource.data?.id === user?.id ? missingCustomerContact(resource.data) : []
  const incomplete = eligible && customerProfileComplete !== true && missing.length > 0 && !resource.error
  const dismiss = () => dispatch(dismissCustomerProfileReminder())
  const goToProfile = () => {
    dismiss()
    if (pathname === CUSTOMER_ROUTES.PROFILE) {
      document.getElementById('phone')?.focus({ preventScroll: true })
      document.getElementById('phone')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' })
    } else {
      navigate(CUSTOMER_ROUTES.PROFILE, { state: { focusField: 'phone' } })
    }
  }
  if (!incomplete || blocked) {
    return null
  }
  const open = !customerProfileReminderDismissed && pathname !== CUSTOMER_ROUTES.PROFILE
  return (
    <>
      {!open && (
        <Tooltip>
          <TooltipTrigger render={(
            <Button
              onClick={goToProfile}
              aria-label={t('profileCompletion.action')}
              className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-4 z-30 size-14 rounded-2xl p-0 shadow-lg shadow-primary/20 print:hidden sm:left-6"
            >
              <span className="relative flex size-8 shrink-0 items-center justify-center">
                <span
                  className="absolute inset-0 rounded-full bg-current opacity-20 motion-safe:animate-ping"
                  aria-hidden="true"
                />
                <ContactRound
                  className="relative"
                  size={22}
                />
              </span>
            </Button>
          )}
          />
          <TooltipContent className="w-80 max-w-[calc(100vw-2rem)] space-y-2 rounded-xl p-4 text-left text-sm leading-6">
            <p className="text-base font-semibold">
              {t('profileCompletion.title')}
            </p>
            <p>
              {t('profileCompletion.description')}
            </p>
            <p className="font-medium">
              {t('profileCompletion.missing', { fields: missing.map(field => t(`profileCompletion.fields.${field}`)).join(', ') })}
            </p>
          </TooltipContent>
        </Tooltip>
      )}
      <Dialog
        open={open}
        onOpenChange={next => {
          if (!next) {
            dismiss()
          }
        }}
      >
        <DialogContent
          closeLabel="common.close"
          className="max-w-xl"
          data-dialog-fixed
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3 text-2xl font-bold">
              <ContactRound className="shrink-0 text-primary" />
              {t('profileCompletion.title')}
            </DialogTitle>
          </DialogHeader>
          <div data-dialog-layout>
            <div data-dialog-body>
              <p className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-base font-medium leading-7">
                {t('profileCompletion.missing', { fields: missing.map(field => t(`profileCompletion.fields.${field}`)).join(', ') })}
              </p>
              <DialogDescription className="text-base leading-7 text-muted-foreground">
                {t('profileCompletion.description')}
              </DialogDescription>
            </div>
            <footer
              className="flex flex-wrap justify-end gap-3 border-t border-border"
              data-dialog-footer
            >
              <Button
                variant="secondary"
                className="h-11 rounded-xl px-5 text-base font-semibold"
                onClick={dismiss}
              >
                {t('profileCompletion.later')}
              </Button>
              <Button
                onClick={goToProfile}
                className="h-11 rounded-xl px-5 text-base font-semibold"
              >
                {t('profileCompletion.action')}
                <ArrowRight size={17} />
              </Button>
            </footer>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
