import OrderPaymentOverview, { OrderPaymentOverviewContent } from '~/components/orders/OrderPaymentOverview'
import OrderActualsInfo from '~/components/orders/OrderActualsInfo'
import OrderItemActuals from '~/components/orders/OrderItemActuals'
import { actualQuantity, actualSubTotal } from '~/utils/orders/orderActuals'
import useOrderRealtime from '~/hooks/useOrderRealtime'
import CollectionWindow from '~/components/orders/CollectionWindow'
import StorageOrderPanel from '~/components/storage/StorageOrderPanel'
import Reveal from '~/components/motion/Reveal'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowLeft, RefreshCw, Package, Scale, Truck, WashingMachine, MapPin, ReceiptText, History } from 'lucide-react'
import OrderEventHistory from '~/components/orders/OrderEventHistory'
import { Button } from '~/components/ui/button'
import OrderStatus from '~/components/orders/OrderStatus'
import ResourceFeedback from '~/components/ResourceFeedback/ResourceFeedback'
import useCatalogResource from '~/hooks/useCatalogResource'
import { merchantOrderApi } from '~/apis/merchant/merchantOrderApi'
import { MERCHANT_ROUTES, USER_ROLES, ORDER_STATUSES, DELIVERY_TASK_TYPES } from '~/utils/config/constants'
import { formatCurrency, formatDateTime } from '~/utils/format/formats'
import { processingSteps, canWeigh, assignmentTask } from './orderModel'
import OrderActionDialog from './components/OrderActionDialog'
import OrderActualsDialog from '~/components/orders/OrderActualsDialog'
import OrderCommission from '~/components/merchant/OrderCommission'
import PaymentStatus from '~/components/orders/PaymentStatus'
import ResourceThumbnail from '~/components/ResourceThumbnail/ResourceThumbnail'
import DeliveryInfo from './components/DeliveryInfo'
import ShipperInfo from './components/ShipperInfo'

function Panel({ icon: Icon, title, children }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <h2 className="flex items-center gap-3 border-b border-border bg-primary/5 p-5 text-lg font-bold">
        <Icon className="size-5 text-primary" />
        {title}
      </h2>
      <div className="p-5 sm:p-6">
        {children}
      </div>
    </section>
  )
}

export default function OrderDetailPage() {
  const { orderId } = useParams()
  const { t } = useTranslation()
  const [action, setAction] = useState(null)
  const load = useCallback((signal) => /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(orderId || '') ? merchantOrderApi.detail(orderId, signal) : Promise.reject(new Error('merchant.invalidResponse')), [orderId])
  const liveRevision = useOrderRealtime(orderId)
  const resource = useCatalogResource(load, liveRevision, true)
  const order = resource.data
  const depositImages = order?.lockerImageUrls || []
  const returnImages = order?.returnLockerImageUrls || (!order?.returnLockerId || order.returnLockerId === order?.lockerId ? depositImages : []) || []
  useEffect(() => {
    document.title = `${t('customer.order.orderDetails')}${order ? ` ${order.orderCode}` : ''} | WashGo`
  }, [order, t])
  const done = () => {
    setAction(null); resource.retry()
  }
  return (
    <Reveal className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          render={<Link to={MERCHANT_ROUTES.ORDERS} />}
          nativeButton={false}
          variant="secondary"
          className="h-11 px-4 text-base"
        >
          <ArrowLeft size={17} />
          {t('merchant.nav.orders')}
        </Button>
        <Button
          variant="outline"
          className="h-11 px-4 text-base"
          disabled={resource.loading || !!action}
          onClick={resource.retry}
        >
          <RefreshCw size={17} />
          {t('customer.orders.refresh')}
        </Button>
      </div>
      {!order || resource.error ? (
        <ResourceFeedback
          {...resource}
          loadingText="customer.orders.loadingDetail"
        />
      ) : (
        <>
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-bold text-primary text-[30px]">
                {order.orderCode}
              </h1>
              <p className="mt-2  text-muted-foreground text-[16px]">
                {order.merchantOrderCode && `${order.merchantOrderCode} · `}
                {formatDateTime(order.createdOn)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <OrderStatus status={order.status} />
              <PaymentStatus status={order.paymentStatus} />
              {' '}
              {(order.allowedActions?.canConfirmActuals === true || merchantOrderApi.pendingActuals(order.id)) && (
                <Button
                  className="h-11 gap-2 px-4 text-base"
                  variant="outline-violet"
                  onClick={() => setAction('actuals')}
                >
                  <Scale size={18} />
                  {t('actuals.title')}
                </Button>
              )}
              {canWeigh(order) && (
                <Button
                  className="h-11 gap-2 px-4 text-base"
                  variant="outline-violet"
                  onClick={() => setAction('weigh')}
                >
                  <Scale size={18} />
                  {t('merchant.orders.weigh')}
                </Button>
              )}
              {processingSteps(order).length > 0 && (
                <Button
                  className="h-11 gap-2 px-4 text-base"
                  onClick={() => setAction('process')}
                >
                  <WashingMachine size={18} />
                  {t('merchant.orders.process')}
                </Button>
              )}
              {['returnReady', 'unassign'].filter(action => order.allowedActions?.[action === 'returnReady' ? 'canConfirmReturnReady' : 'canUnassignShipper'] === true).map(action => (
                <Button
                  key={action}
                  variant={action === 'returnReady' ? 'outline-violet' : 'outline'}
                  className="h-11 px-4 text-base"
                  onClick={() => setAction(action)}
                >
                  {t(`merchant.orders.${action}`)}
                </Button>
              ))}
              {assignmentTask(order) && (
                <Button
                  variant="outline"
                  className="h-11 gap-2 border-teal-200 bg-teal-50 px-4 text-base text-teal-700 hover:bg-teal-100 hover:text-teal-800 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-300 dark:hover:bg-teal-900/50"
                  onClick={() => setAction('assign')}
                >
                  <Truck size={18} />
                  {t(assignmentTask(order) === DELIVERY_TASK_TYPES.COLLECT ? 'merchant.orders.assignCollect' : 'merchant.orders.assignReturn')}
                </Button>
              )}
            </div>
          </header>
          {order.allowedActions?.statusOptions?.some(item => item.reasonCode === 'ActualsRequired') && (
            <p className="rounded-xl bg-amber-500/10 p-4 text-sm text-amber-700 dark:text-amber-300">
              {t('actuals.errors.ActualsRequired')}
            </p>
          )}
          {([ORDER_STATUSES.READY_TO_RETURN, ORDER_STATUSES.MOVED_TO_STORAGE, ORDER_STATUSES.TRANSFERRING_TO_STORAGE, ORDER_STATUSES.RETURNING_FROM_STORAGE].includes(order.status) || order.storageWorkflowVersion >= 1 && [ORDER_STATUSES.RETURNED, ORDER_STATUSES.COMPLETED, ORDER_STATUSES.CANCELLED].includes(order.status)) && (
            <StorageOrderPanel
              order={order}
              role={USER_ROLES.MERCHANT}
              onUpdated={done}
            />
          )}
          <CollectionWindow order={order} />
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-6">
              <Panel
                icon={Truck}
                title={t('merchant.orderView.shipperInfo')}
              >
                <ShipperInfo order={order} />
              </Panel>
              <Panel
                icon={MapPin}
                title={t('merchant.orders.delivery')}
              >
                <DeliveryInfo
                  order={order}
                  depositImages={depositImages}
                  returnImages={returnImages}
                />
              </Panel>
              <Panel
                icon={History}
                title={t('merchant.orders.history')}
              >
                <OrderEventHistory
                  entries={order.timeline}
                />
              </Panel>
            </div>
            <div className="min-w-0 space-y-6">
              <Panel
                icon={Package}
                title={t('merchant.orders.services')}
              >
                <ul className="divide-y divide-border">
                  {order.items.map((item, index) => (
                    <li
                      key={item.id || index}
                      className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <ResourceThumbnail
                          urls={item.serviceImageUrls || []}
                          name={item.serviceName}
                        />
                        <div className="min-w-0">
                          <p className="text-base font-semibold">
                            {item.serviceName}
                          </p>
                          <p className="mt-2 text-sm text-muted-foreground">
                            {t('customer.orders.quantity', { count: actualQuantity(item) })}
                            {' '}
                            ·
                            {' '}
                            {formatCurrency(item.unitPrice)}
                          </p>
                          <OrderItemActuals item={item} />
                          {item.note && (
                            <p className="mt-2 break-words text-sm text-muted-foreground">
                              {item.note}
                            </p>
                          )}
                        </div>
                      </div>
                      <strong className="text-base font-semibold">
                        {formatCurrency(actualSubTotal(item))}
                      </strong>
                    </li>
                  ))}
                </ul>
                <OrderActualsInfo order={order} />
              </Panel>
              {(order.paymentDeadline || order.pickupDeadline || order.overdueTypes?.some(type => ['DepositExpired', 'PaymentOverdue', 'PickupOverdue'].includes(type))) && (
                <div className="rounded-2xl border border-border bg-card p-5">
                  <dl className="my-5 space-y-3">
                    {[['paymentDeadline', order.paymentDeadline], ['pickupDeadline', order.pickupDeadline]].filter(([, value]) => value).map(([key, value]) => (
                      <div key={key}>
                        <dt className="text-sm text-muted-foreground">
                          {t(`merchant.orderSync.${key}`)}
                        </dt>
                        <dd className="mt-1 font-semibold">
                          {formatDateTime(value)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {order.overdueTypes?.filter((type) => ['DepositExpired', 'PaymentOverdue', 'PickupOverdue'].includes(type)).map((type) => (
                    <p
                      key={type}
                      className="mb-3 rounded-xl bg-amber-500/10 p-3 text-sm font-semibold text-amber-800 dark:text-amber-200"
                    >
                      {t(`merchant.orderSync.overdue.${type}`)}
                    </p>
                  ))}
                </div>
              )}
              <OrderPaymentOverview order={order}>
                {(value, feedback) => (
                  <>
                    <Panel
                      icon={ReceiptText}
                      title={t('orderPaymentOverview.title')}
                    >
                      {value ? (
                        <OrderPaymentOverviewContent
                          value={value}
                          order={order}
                        />
                      ) : feedback}
                    </Panel>
                    {value && <OrderCommission finance={value.merchantFinance} />}
                  </>
                )}
              </OrderPaymentOverview>
              <Panel
                icon={Package}
                title={t('merchant.orders.label')}
              >
                <div className="flex flex-col items-center gap-4 text-center">
                  <div className="rounded-xl bg-white p-3">
                    <QRCodeSVG
                      value={`WASHGO:ORDER:${order.orderCode}`}
                      size={160}
                    />
                  </div>
                  <strong>
                    {order.merchantOrderCode || order.orderCode}
                  </strong>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {t('merchant.orders.labelNote')}
                  </p>
                </div>
              </Panel>
            </div>
          </div>
          {action === 'actuals' ? (
            <OrderActualsDialog
              order={order}
              onClose={() => setAction(null)}
              onSaved={done}
            />
          ) : action && (
            <OrderActionDialog
              key={`${order.id}-${action}`}
              action={action}
              order={order}
              onClose={() => setAction(null)}
              onSaved={done}
            />
          )}
        </>
      )}
    </Reveal>
  )
}
