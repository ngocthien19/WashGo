import { useTranslation } from 'react-i18next'
import { formatCurrency, formatNumber, formatDateTime } from '~/utils/format/formats'

function Amounts({ value, fields }) {
  const { t } = useTranslation()
  return (
    <dl className="mt-4 grid min-w-0 gap-4 sm:grid-cols-2">
      {fields.map(key => (
        <div
          key={key}
          className="min-w-0"
        >
          <dt className="text-sm text-muted-foreground">
            {t(`commissionLedger.fields.${key}`)}
          </dt>
          <dd className="mt-1 break-words font-semibold tabular-nums">
            {Number.isFinite(value?.[key]) ? key === 'rate' ? `${formatNumber(value[key])}%` : formatCurrency(value[key]) : '\u2014'}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export default function OrderCommission({ finance }) {
  const { t } = useTranslation()
  const snapshot = finance?.commissionSnapshot
  const status = snapshot?.status || 'Unavailable'
  return (
    <section
      className="mt-5 min-w-0 space-y-5 rounded-xl border border-primary/15 bg-primary/5 p-4"
      aria-label={t('commissionLedger.title')}
    >
      <h3 className="border-b border-border pb-3 font-semibold">
        {t('commissionLedger.title')}
      </h3>
      <div>
        <p className="text-sm font-semibold text-primary">
          {t(`commissionLedger.status.${status}`)}
        </p>
        <Amounts
          value={status === 'Legacy' ? null : snapshot}
          fields={['base', 'rate', 'commission', 'afterCommission']}
        />
        {snapshot?.lockedAt && (
          <p className="mt-3 text-sm text-muted-foreground">
            {t('commissionLedger.lockedAt', { at: formatDateTime(snapshot.lockedAt) })}
          </p>
        )}
        <p className="mt-3 text-sm text-muted-foreground">
          {t('commissionLedger.basis')}
        </p>
      </div>
      <div className="border-t border-border pt-3">
        <h4 className="font-semibold">
          {t('commissionLedger.recorded')}
        </h4>
        {['Unpaid', 'Collected', 'Adjusted', 'Settled'].includes(finance?.settlementStatus) && (
          <p className="mt-2 text-sm font-medium">
            {t(`merchant.orderFinance.status.${finance.settlementStatus}`)}
          </p>
        )}
        <Amounts
          value={finance}
          fields={['commission', 'payout']}
        />
        <p className="mt-3 text-sm text-muted-foreground">
          {t('commissionLedger.payoutHint')}
        </p>
      </div>
      {finance?.storageShare && (
        <div className="border-t border-border pt-3">
          <h4 className="font-semibold">
            {t('commissionLedger.storage')}
          </h4>
          <Amounts
            value={finance.storageShare}
            fields={['grossQuoted', 'merchantQuoted', 'grossCollected', 'platformCommissionCollected', 'merchantCollected', 'merchantSettled']}
          />
        </div>
      )}
      {finance?.cancellationShare && (
        <div className="border-t border-border pt-3">
          <h4 className="font-semibold">
            {t('commissionLedger.cancellation')}
          </h4>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(`commissionLedger.eligibility.${finance.cancellationShare.eligibility}`)}
          </p>
          <Amounts
            value={finance.cancellationShare}
            fields={['fee', 'paid', 'outstanding', 'rate', 'platformQuoted', 'merchantQuoted', 'platformCollected', 'merchantCollected', 'merchantSettled']}
          />
        </div>
      )}
    </section>
  )
}
