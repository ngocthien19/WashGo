import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { History, Eye } from 'lucide-react'
import { shipperWorkspaceApi } from '~/apis/shipper/shipperWorkspaceApi'
import useCatalogResource from '~/hooks/useCatalogResource'
import ResourceFeedback from '~/components/ResourceFeedback/ResourceFeedback'
import TablePagination from '~/components/Pagination/TablePagination'
import ShipperPanel from '../components/ShipperPanel'
import { formatDateTime } from '~/utils/format/formats'
import { Button } from '~/components/ui/button'
import TruncatedText from '~/components/TruncatedText'
import ShipperActivityDetail from './ShipperActivityDetail'
export default function ShipperActivities({ revision = 0 }) {
  const { t } = useTranslation(), [page, setPage] = useState(1)
  const [selected, setSelected] = useState(null)
  const resource = useCatalogResource(useCallback(signal => shipperWorkspaceApi.activities({ page, take: 5 }, signal), [page]), revision)
  return (
    <ShipperPanel
      data-pagination-scope
      title={t('admin.profile.activity')}
      icon={History}
    >
      {resource.loading || resource.error || !resource.data || resource.data.total === 0 ? (
        <ResourceFeedback
          {...resource}
          empty="accounts.noActivities"
        />
      ) : (
        <>
          <ul className="divide-y divide-border px-5">
            {resource.data.list.map(row => (
              <li
                className="min-w-0 space-y-3 py-4"
                key={row.id}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 break-words font-semibold">
                    {`${row.module} · ${row.action}`}
                  </p>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${row.result === 1 ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : row.result === 2 ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'}`}>
                    {t(`admin.workspaceSync.results.${row.result}`)}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1 text-sm leading-6 text-muted-foreground">
                    <time
                      className="block"
                      dateTime={row.occurredAt}
                    >
                      {formatDateTime(row.occurredAt)}
                    </time>
                    <TruncatedText>
                      {row.actorName || '—'}
                    </TruncatedText>
                    <TruncatedText>
                      {row.resourceCode?.includes('[number]') ? row.resourceType : row.resourceCode || row.resourceType || '—'}
                    </TruncatedText>
                    {row.reason && (
                      <TruncatedText className="text-foreground">
                        {row.reason}
                      </TruncatedText>
                    )}
                  </div>
                  <Button
                    variant="secondary"
                    size="icon"
                    aria-label={t('admin.workspaceSync.auditDetail')}
                    onClick={() => setSelected(row)}
                    className="size-10 shrink-0 rounded-xl text-primary"
                  >
                    <Eye className="size-5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <TablePagination
            currentPage={page}
            totalPages={Math.ceil(resource.data.total / 5)}
            total={resource.data.total}
            pageSize={5}
            rowCount={resource.data.list.length}
            onPageChange={setPage}
            compact
          />
        </>
      )}
      {selected && (
        <ShipperActivityDetail
          row={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </ShipperPanel>
  )
}
