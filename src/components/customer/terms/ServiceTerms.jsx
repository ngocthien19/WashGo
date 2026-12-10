import useInlineProgress from '~/hooks/useInlineProgress'
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollText } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '~/components/ui/dialog'
import { Button } from '~/components/ui/button'
import { Checkbox } from '~/components/ui/checkbox'
import TermsContent from './TermsContent'
import { localizedTerms } from './localizedTerms'
import ResourceFeedback from '~/components/ResourceFeedback/ResourceFeedback'
import FormError from '~/components/ui/FormError'
import useCatalogResource from '~/hooks/useCatalogResource'
import { customerPolicyApi } from '~/apis/customer/customerPolicyApi'
import { formatDateTime } from '~/utils/format/formats'
import { getApiError } from '~/utils/http/apiError'

export default function ServiceTerms({ children, guest = false }) {
  const showInlineProgress = useInlineProgress()
  const { t, i18n } = useTranslation()
  const load = useCallback((signal) => guest ? customerPolicyApi.getPublic(signal) : customerPolicyApi.get(signal), [guest])
  const resource = useCatalogResource(load)
  const policy = resource.data
  const [consentRequired, setConsentRequired] = useState(false)
  if (policy && consentRequired !== policy.requiresAcceptance) {
    setConsentRequired(policy.requiresAcceptance)
  }
  const [manual, setManual] = useState(false)
  const [dismissed, setDismissed] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmedVersion, setConfirmedVersion] = useState(null)
  const lock = useRef(false)
  const open = manual || !!(policy?.requiresAcceptance && dismissed !== policy.terms.version)
  // A failed manual read must not trap users; retain any known mandatory consent.
  const canClose = guest || !(policy?.requiresAcceptance ?? consentRequired)
  const close = () => {
    if (lock.current || !canClose) {
      return
    }
    setManual(false)
    setConfirmedVersion(null)
    if (policy) {
      setDismissed(policy.terms.version)
    }
  }
  const accept = async () => {
    if (lock.current || !policy || confirmedVersion !== policy.terms.version) {
      return
    }
    lock.current = true; setBusy(true); setError('')
    setDismissed(policy.terms.version); setManual(true)
    try {
      const accepted = await customerPolicyApi.acknowledge(policy.terms.version)
      setDismissed(accepted.terms.version); setManual(false); resource.retry()
    } catch (failure) {
      setError(getApiError(failure)); resource.retry()
    } finally {
      lock.current = false; setBusy(false)
    }
  }
  return (
    <>
      {children(() => {
        setManual(true); setError(''); setConfirmedVersion(null); resource.retry()
      }, { ready: !!policy && !policy.requiresAcceptance && !open })}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) {
            close()
          }
        }}
      >
        <DialogContent
          closeLabel="common.close"
          showClose={canClose && !busy}
          className="flex max-w-3xl flex-col overflow-clip p-0 sm:p-0"
        >
          <div
            data-dialog-header
            className="shrink-0 border-b border-border bg-primary/5 p-6 pr-14"
          >
            <DialogTitle className="flex items-center gap-3 text-xl font-bold">
              <ScrollText className="text-primary" />
              {policy ? localizedTerms(policy.terms, i18n).title : t('customer.serviceTerms.title')}
            </DialogTitle>
            <DialogDescription className="mt-2 text-sm text-muted-foreground">
              {t('customer.sync.policyDescription')}
            </DialogDescription>
          </div>
          <div className="min-h-0 grid gap-5 overflow-y-auto p-5 sm:p-6">
            {!policy ? (
              <ResourceFeedback
                {...resource}
                loadingText="common.loading"
              />
            ) : (
              <TermsContent policy={policy} />
            )}
            <FormError>
              {error}
            </FormError>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-t border-border bg-card p-5 sm:px-6">
            <div className={policy?.requiresAcceptance ? 'w-full sm:min-w-0 sm:flex-1 sm:w-auto' : 'min-w-0 flex-1'}>
              {policy?.requiresAcceptance && (
                <label className="flex cursor-pointer items-start gap-3 text-sm font-medium leading-6 sm:text-base">
                  <Checkbox
                    className="mt-0.5"
                    checked={confirmedVersion === policy.terms.version}
                    onCheckedChange={(checked) => setConfirmedVersion(checked ? policy.terms.version : null)}
                    disabled={busy || resource.loading}
                  />
                  <span>
                    {t('customer.sync.confirmTerms')}
                  </span>
                </label>
              )}
              {policy?.accepted && (
                <p className="mr-auto min-w-0 text-sm text-emerald-700 dark:text-emerald-300">
                  {t('customer.sync.acceptedAt', { date: formatDateTime(policy.acceptedAt) })}
                </p>
              )}
            </div>
            <div className="ml-auto flex items-center justify-end gap-3">
              {canClose && (
                <Button
                  variant="secondary"
                  className="h-12 rounded-xl px-4 text-base font-semibold sm:px-6"
                  disabled={busy}
                  onClick={close}
                >
                  {t('common.close')}
                </Button>
              )}
              {policy?.requiresAcceptance && (
                <Button
                  className="h-12 rounded-xl px-4 text-base font-semibold sm:px-6"
                  disabled={busy || resource.loading || confirmedVersion !== policy.terms.version}
                  onClick={accept}
                >
                  {t(busy && showInlineProgress ? 'customer.sync.saving' : 'customer.sync.acceptTerms')}
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
