import RequiredMark from '~/components/ui/RequiredMark'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useForm, Controller } from 'react-hook-form'
import { yupResolver } from '@hookform/resolvers/yup'
import { Eye, EyeOff, Layers } from 'lucide-react'
import ActionConfirmationDialog from '~/components/ActionConfirmationDialog'
import DetailTabs from '~/components/DetailTabs'
import FormError from '~/components/ui/FormError'
import { Checkbox } from '~/components/ui/checkbox'
import { ReviewScore, ReviewStatus } from './ReviewDisplay'
import { adminReviewApi } from '~/apis/admin/adminReviewApi'
import { newOperationId } from '~/apis/admin/adminWrite'
import { canModerate, canPublishReview, canPublishForCustomers, canRefreshPublicVideos, reviewActionSchema } from '../reviewModel'
import CustomerVideoGallery from '~/components/customer/CustomerVideoGallery'
import { getApiError } from '~/utils/http/apiError'
import { notify } from '~/utils/notifications/notifications'

export default function ReviewActionDialog({ rows, bulk = false, initialOperation, initialAction, onClose, onSaved, onUnknown, onResolved }) {
  const { t } = useTranslation()
  const [action, setAction] = useState(initialOperation?.action || initialAction || (bulk && rows.some(canPublishForCustomers) ? 'Publish' : rows[0].isHidden ? 'Show' : 'Hide'))
  const hidden = action === 'Hide', publishing = ['Publish', 'PublishForCustomers'].includes(action)
  // A stored legacy operation without public flags retains its original Merchant-only scope during lookup.
  const legacyPublishing = publishing && initialOperation && !initialOperation.publishForCustomers && !initialOperation.publishForGuests
  const publicPublishing = publishing && !legacyPublishing
  const refreshingVideos = publicPublishing && !bulk && canRefreshPublicVideos(rows[0])
  const publishLabel = refreshingVideos ? 'admin.reviews.refreshPublicVideos' : 'admin.reviews.publish'
  const eligibleRow = row => publishing ? legacyPublishing ? canPublishReview(row) : canPublishForCustomers(row) : canModerate(row, hidden)
  const [busy, setBusy] = useState(false), [unknown, setUnknown] = useState(!!initialOperation), [error, setError] = useState(''), [blocked, setBlocked] = useState(false)
  const [frozen, setFrozen] = useState(!!initialOperation)
  const lock = useRef(false), submitted = useRef(initialOperation || null)
  const form = useForm({ resolver: yupResolver(reviewActionSchema(hidden)), defaultValues: { reason: '', confirmed: false } })
  const eligible = rows.filter(eligibleRow)
  const execute = async (values, lookup = false) => {
    if (lock.current || blocked || unknown && !lookup) {
      return
    }
    lock.current = true; setBusy(true); setError('')
    let sent = lookup
    try {
      let response
      if (lookup) {
        response = await adminReviewApi.lookup(submitted.current, bulk)
      } else {
        if (!eligible.length || rows.length > 50) {
          throw new Error('admin.reviews.notReady')
        }
        if (!bulk) {
          const fresh = await adminReviewApi.detail(rows[0].id)
          if (fresh.version !== rows[0].version || !eligibleRow(fresh)) {
            setBlocked(true); throw new Error('admin.reviews.stale')
          }
        }
        const command = { operationId: newOperationId(), action: publishing ? 'Publish' : action, ...(publicPublishing ? { publishForCustomers: true, publishForGuests: true } : {}), reason: values.reason.trim() || null, items: eligible.map(row => ({ id: row.id, expectedVersion: row.version })) }
        submitted.current = command; setFrozen(true); sent = true
        response = bulk ? await adminReviewApi.batch(command) : publishing ? await adminReviewApi.publish(eligible[0], command.reason, command.operationId, publicPublishing) : await adminReviewApi.visibility(eligible[0], hidden, command.reason, command.operationId)
      }
      const outcomes = bulk ? response.items : [{ id: response.id, succeeded: true, outcome: 'Changed' }]
      if (outcomes.every(item => item.succeeded)) {
        notify.success('admin.reviews.saved')
      } else {
        notify.warning('admin.reviews.partialResult')
      }
      setUnknown(false); onResolved(); onSaved(outcomes.map(item => ({ ...item, orderCode: rows.find(row => row.id === item.id)?.orderCode }))); onClose()
    } catch (failure) {
      const uncertain = sent && (lookup || failure.uncertain || !failure.response || failure.response.status >= 500 || failure.response.status === 408)
      if (uncertain) {
        setUnknown(true); onUnknown({ rows, bulk, initialOperation: submitted.current }); setError('admin.reviews.unknown')
      } else if ([404, 405, 501].includes(failure.response?.status)) {
        setBlocked(true); setError('admin.reviews.notReady')
      } else {
        if (failure.response?.status === 409) {
          setBlocked(true)
        }
        setError(getApiError(failure))
      }
      notify.error(uncertain ? 'admin.reviews.unknown' : getApiError(failure))
    } finally {
      lock.current = false; setBusy(false)
    }
  }
  return (
    <ActionConfirmationDialog
      contentClassName={bulk ? 'mt-0' : undefined}
      title={t(bulk ? 'admin.reviews.bulk' : publishing ? publishLabel : hidden ? 'admin.reviews.hide' : 'admin.reviews.show')}
      description={t(refreshingVideos ? 'admin.reviews.refreshPublicVideosHint' : publicPublishing ? 'admin.reviews.publicHint' : 'admin.reviews.actionHint', { count: rows.length })}
      icon={bulk ? Layers : hidden ? EyeOff : Eye}
      tone={hidden ? 'danger' : 'info'}
      pending={busy}
      disabled={blocked || !unknown && (!eligible.length || rows.length > 50)}
      error={error}
      onClose={onClose}
      onConfirm={() => {
        if (unknown) {
          execute(null, true)
        } else {
          form.handleSubmit(values => execute(values))()
        }
      }}
      confirmLabel={t(unknown ? 'admin.sync.checkResult' : publishing ? publishLabel : hidden ? 'admin.reviews.hide' : 'admin.reviews.show')}
    >
      {bulk && !frozen && (
        <DetailTabs
          label={t('admin.reviews.bulk')}
          value={action}
          onChange={value => {
            if (!busy) {
              setAction(value); form.reset({ reason: '', confirmed: false }); setError('')
            }
          }}
          tabs={[{ value: 'Publish', label: t('admin.reviews.publish') }, { value: 'Hide', label: t('admin.reviews.hide') }, { value: 'Show', label: t('admin.reviews.show') }]}
        />
      )}
      <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-xl border border-border px-4">
        {rows.map(row => {
          return (
            <li
              key={row.id}
              className="space-y-2 py-3"
            >
              <div className="flex flex-wrap justify-between gap-3">
                <strong>
                  {row.orderCode}
                </strong>
                <ReviewScore value={row.overallStars} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ReviewStatus row={row} />
                {!eligibleRow(row) && (
                  <span className="text-sm text-muted-foreground">
                    {t('admin.reviews.skipped')}
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {refreshingVideos && <CustomerVideoGallery urls={rows[0].videoUrls || []} />}
      {unknown ? (
        <p className="text-sm text-muted-foreground">
          {t('admin.reviews.lookupHint')}
        </p>
      ) : (
        <>
          {!eligible.length && (
            <p className="rounded-xl bg-amber-500/10 p-4 text-sm">
              {t('admin.reviews.notReady')}
            </p>
          )}
          {hidden && (
            <label className="grid gap-2 text-base font-medium">
              <span>
                {t('admin.reviews.reason')}
                <RequiredMark />
              </span>
              <textarea
                aria-describedby={form.formState.errors['reason'] ? `reviewactiondialog-${'reason'}-error` : undefined}
                aria-label={t('admin.reviews.reason')}
                aria-invalid={!!form.formState.errors.reason}
                {...form.register('reason')}
                maxLength={500}
                disabled={busy || blocked}
                className="min-h-28 w-full rounded-xl border border-input bg-background p-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                placeholder={t('admin.reviews.reasonHint')}
              />
              <FormError
                id={`reviewactiondialog-${'reason'}-error`}
                inline
              >
                {form.formState.errors.reason?.message}
              </FormError>
            </label>
          )}
          <label className="flex items-start gap-3 text-base">
            <Controller
              name="confirmed"
              control={form.control}
              render={({ field }) => (
                <Checkbox
                  aria-invalid={!!form.formState.errors['confirmed']}
                  aria-describedby={form.formState.errors['confirmed'] ? `reviewactiondialog-${'confirmed'}-error` : undefined}
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  disabled={busy || blocked}
                  className="mt-1"
                />
              )}
            />
            {t(publicPublishing ? 'admin.reviews.publicConfirm' : 'admin.reviews.confirm')}
          </label>
          <FormError
            id={`reviewactiondialog-${'confirmed'}-error`}
            inline
          >
            {form.formState.errors.confirmed?.message}
          </FormError>
        </>
      )}
    </ActionConfirmationDialog>
  )
}
