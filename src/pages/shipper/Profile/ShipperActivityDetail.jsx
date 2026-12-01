import { useTranslation } from 'react-i18next'
import { ListChecks } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '~/components/ui/dialog'
import { Button } from '~/components/ui/button'
import { formatDateTime } from '~/utils/format/formats'

const hideInternalIds = (key, value) => ['actorid', 'resourceid'].includes(key.toLowerCase()) ? undefined : value

// The role-scoped list already includes the sanitized detail; Shipper has no Admin detail access.
export default function ShipperActivityDetail({ row, onClose }) {
  const { t } = useTranslation()
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) {
          onClose()
        }
      }}
    >
      <DialogContent
        closeLabel="common.close"
        className="max-w-2xl"
        data-dialog-fixed
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 pr-8 text-2xl font-bold">
            <ListChecks />
            {t('admin.workspaceSync.auditDetail')}
          </DialogTitle>
          <DialogDescription>
            {`${row.module} · ${row.action}`}
          </DialogDescription>
        </DialogHeader>
        <div data-dialog-body>
          <p className="mt-4 text-sm text-muted-foreground">
            {formatDateTime(row.occurredAt)}
            {' '}
            ·
            {' '}
            {t(`admin.workspaceSync.results.${row.result}`)}
          </p>
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            {['actorName', 'actorRole', 'resourceType', 'resourceCode', 'reason', 'errorCode', 'correlationId'].map(key => (
              <div
                key={key}
                className="min-w-0 rounded-xl border border-border bg-muted/20 p-3"
              >
                <dt className="text-sm text-muted-foreground">
                  {t(`admin.workspaceSync.auditFields.${key}`)}
                </dt>
                <dd className="mt-2 break-words text-base font-medium">
                  {key === 'resourceCode' && row[key]?.includes('[number]') ? '—' : row[key] || '—'}
                </dd>
              </div>
            ))}
            <div className="sm:col-span-2">
              <dt>
                {t('admin.workspaceSync.changedFields')}
              </dt>
              <dd className="mt-2 break-words">
                {(row.changedFields || []).filter(key => !['actorId', 'resourceId'].includes(key)).join(', ') || '—'}
              </dd>
            </div>
            {row.details && (
              <div className="min-w-0 sm:col-span-2">
                <dt>
                  {t('admin.workspaceSync.auditValues')}
                </dt>
                <dd>
                  <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-muted p-4 text-sm">
                    {JSON.stringify(row.details, hideInternalIds, 2)}
                  </pre>
                </dd>
              </div>
            )}
          </dl>
        </div>
        <footer
          className="mt-5 flex justify-end border-t border-border pt-4"
          data-dialog-footer
        >
          <Button
            variant="secondary"
            onClick={onClose}
            className="h-11 px-5 text-base"
          >
            {t('common.close')}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  )
}
