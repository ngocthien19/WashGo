import { ORDER_STATUSES, ORDER_STATUS_OPTIONS, PAYMENT_STATUSES } from '~/utils/config/constants'
import ClearFiltersButton from '~/components/ClearFiltersButton'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ClipboardPlus, ArrowRight } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '~/components/ui/dialog'
import { Button } from '~/components/ui/button'
import { SelectField } from '~/components/ui/select'
import CatalogToolbar from '~/components/CatalogToolbar/CatalogToolbar'
import TablePagination from '~/components/Pagination/TablePagination'
import ResourceFeedback from '~/components/ResourceFeedback/ResourceFeedback'
import useCatalogResource from '~/hooks/useCatalogResource'
import { merchantOrderApi } from '~/apis/merchant/merchantOrderApi'
import OrderActionDialog from '../../Orders/components/OrderActionDialog'
import { assignmentTask } from '../../Orders/orderModel'

const returnDispatchStatuses = [ORDER_STATUSES.READY_FOR_RETURN_DISPATCH, ORDER_STATUSES.RETURN_SHIPPER_ASSIGNED]
const assignmentStatuses = [ORDER_STATUSES.MERCHANT_ASSIGNED, ORDER_STATUSES.COLLECTION_SHIPPER_ASSIGNED, ...returnDispatchStatuses, ORDER_STATUSES.CANCELLED]

function AssignmentConfirmation({ id, onClose }) {
  const { t } = useTranslation()
  const load = useCallback((signal) => merchantOrderApi.detail(id, signal), [id])
  const resource = useCatalogResource(load)
  if (resource.data && assignmentTask(resource.data)) {
    return (
      <OrderActionDialog
        action="assign"
        order={resource.data}
        onClose={onClose}
        onSaved={onClose}
      />
    )
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <DialogContent
        closeLabel="common.close"
        data-dialog-fixed
      >
        <div data-dialog-header>
          <DialogTitle>
            {t('merchant.shippers.assign')}
          </DialogTitle>
          <DialogDescription>
            {t('merchant.shippers.assign')}
          </DialogDescription>
        </div>
        <div data-dialog-body>
          <ResourceFeedback
            {...resource}
            loadingText="merchant.loading"
            empty="merchant.shippers.orderChanged"
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
export default function ShipperAssignment({ onClose }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState({ keyword: '', status: ORDER_STATUSES.MERCHANT_ASSIGNED, page: 1 })
  const [resetVersion, setResetVersion] = useState(0)
  const [id, setId] = useState(null)
  const load = useCallback((signal) => merchantOrderApi.list({ ...query, take: 6, paymentStatus: returnDispatchStatuses.includes(query.status) ? PAYMENT_STATUSES.PAID : undefined, sortBy: [{ field: 'CreatedOn', isDescending: true }] }, signal), [query])
  const resource = useCatalogResource(load)
  if (id) {
    return (
      <AssignmentConfirmation
        id={id}
        onClose={onClose}
      />
    )
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <DialogContent
        data-pagination-scope
        closeLabel="common.close"
        className="max-w-2xl border-primary/15"
        data-dialog-fixed
      >
        <div data-dialog-header>
          <DialogTitle className="-mx-6 -mt-6 flex items-center gap-3 border-b border-primary/10 bg-primary/5 px-6 py-5 pr-12 text-2xl font-bold sm:-mx-8 sm:-mt-8 sm:px-8">
            <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
              <ClipboardPlus size={23} />
            </span>
            {t('merchant.shippers.assign')}
          </DialogTitle>
          <DialogDescription className="mt-2 text-base">
            {t('merchant.shippers.assignmentHint')}
          </DialogDescription>
        </div>
        <div data-dialog-body>
          <div className="workspace-filters mt-5 grid items-end gap-4 rounded-2xl border border-border bg-muted/20 p-4 sm:grid-cols-[1.3fr_1fr]">
            <CatalogToolbar
              showLabel
              suggestionSource={merchantOrderApi.list}
              suggestionFilter={{ ...query, take: 6, paymentStatus: returnDispatchStatuses.includes(query.status) ? PAYMENT_STATUSES.PAID : undefined, sortBy: [{ field: 'CreatedOn', isDescending: true }] }}
              resetKey={resetVersion}
              embedded
              keyword={query.keyword}
              label={t('merchant.orders.search')}
              placeholder={t('merchant.orders.searchHint')}
              onSearch={(keyword) => setQuery({ ...query, keyword, page: 1 })}
            />
            <SelectField
              showLabel
              label={t('merchant.shippers.taskType')}
              value={query.status}
              onValueChange={(status) => setQuery({ ...query, status, page: 1 })}
              options={assignmentStatuses.map(value => ({ value, label: t(value === ORDER_STATUSES.CANCELLED ? 'merchant.shippers.tasks.99' : ORDER_STATUS_OPTIONS.find(option => Number(option.value) === value).label) }))}
            />
            <ClearFiltersButton
              className="sm:col-span-2"
              active={query.keyword || query.status !== ORDER_STATUSES.MERCHANT_ASSIGNED}
              onClear={() => {
                setResetVersion(value => value + 1); setQuery({ keyword: '', status: ORDER_STATUSES.MERCHANT_ASSIGNED, page: 1 }); setId(null)
              }}
            />
          </div>
          {resource.loading || resource.error || !resource.data?.list.length ? (
            <ResourceFeedback
              {...resource}
              loadingText="merchant.loading"
              empty="merchant.shippers.noAssignableOrders"
            />
          ) : (
            <div className="mt-4 space-y-3">
              {resource.data.list.map((order) => (
                <Button
                  key={order.id}
                  variant="outline"
                  className="h-auto w-full justify-between gap-4 rounded-2xl border-border p-4 text-left text-base hover:border-primary/40 hover:bg-primary/5"
                  onClick={() => setId(order.id)}
                >
                  <span>
                    <strong className="block text-primary">
                      {order.orderCode}
                    </strong>
                    <span className="mt-1 block font-normal text-muted-foreground">
                      {order.lockerName || '—'}
                    </span>
                  </span>
                  <ArrowRight
                    className="shrink-0"
                    size={18}
                  />
                </Button>
              ))}
              <TablePagination
                currentPage={query.page}
                totalPages={resource.data.totalPages}
                onPageChange={(page) => setQuery({ ...query, page })}
                className="border-0 p-0"
                total={resource.data.total}
                pageSize={6}
                rowCount={resource.data.list.length}
              />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
