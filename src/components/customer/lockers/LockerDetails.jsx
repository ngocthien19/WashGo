import ResourceGallery from '~/components/ResourceThumbnail/ResourceGallery'
import { catalogImages, lockerSlots } from '~/apis/customer/customerCatalogApi'
import { useTranslation } from 'react-i18next'
import { useCallback } from 'react'
import { ArrowUpRight, Check, DoorOpen, Hash, Info, MapPin, PanelsTopLeft } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '~/components/ui/dialog'
import { Button } from '~/components/ui/button'
import { customerCatalogApi } from '~/apis/customer/customerCatalogApi'
import useCatalogResource from '~/hooks/useCatalogResource'
import CatalogFeedback from '~/components/ResourceFeedback/ResourceFeedback'
import { formatLockerAddress, getLockerMapLink } from '~/utils/format/formats'
import { LOCKER_SLOT_SIZES, LOCKER_BOX_STATUSES } from '~/utils/config/constants'

const slotStyles = {
  1: 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300',
  2: 'border-red-500/30 bg-red-500/5 text-red-700 dark:text-red-300',
  3: 'border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-300',
  4: 'border-slate-500/30 bg-slate-500/5 text-slate-600 dark:text-slate-300'
}

export default function LockerDetails({ id, onClose }) {
  const { t } = useTranslation()
  const load = useCallback((signal) => customerCatalogApi.getLocker(id, signal), [id])
  const { data: locker, loading, error, retry } = useCatalogResource(load)
  const mapLink = locker && getLockerMapLink(locker)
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
        closeLabel={t('customer.closeLockerDetails')}
        className="flex max-w-2xl flex-col overflow-clip rounded-3xl p-0 sm:p-0"
      >
        <div
          data-dialog-header
          className="flex shrink-0 items-center gap-4 border-b border-primary/15 bg-gradient-to-br from-primary/15 via-primary/5 to-card p-6 pr-14 sm:px-7"
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/15">
            <PanelsTopLeft
              size={25}
              strokeWidth={1.7}
            />
          </span>
          <div>
            <DialogTitle className="text-xl font-bold tracking-tight">
              {t('customer.lockerDetails')}
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs">
              {t('customer.locationAndAvailableCompartments')}
            </DialogDescription>
          </div>
        </div>
        <div className="min-h-0 overflow-y-auto p-6 sm:p-7">
          {loading || error || !locker ? (
            <CatalogFeedback
              loading={loading}
              loadingText={t('customer.loadingLockers')}
              error={error}
              retry={retry}
              empty={t('customer.noAvailableLockerFound')}
            />
          ) : (
            <div className="space-y-6">
              <ResourceGallery
                urls={catalogImages(locker)}
                imageLabel="catalogUi.photo"
                thumbnails
              />
              <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <p className="mb-3 inline-flex max-w-full items-start gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-muted-foreground">
                    <Hash className="mt-0.5 size-3.5 shrink-0" />
                    <span className="break-all">
                      {locker.code}
                    </span>
                  </p>
                  <h3 className="break-words text-2xl font-bold leading-snug tracking-tight">
                    {locker.name}
                  </h3>
                  <p className="mt-3 flex items-start gap-2 text-sm leading-6 text-muted-foreground">
                    <MapPin className="mt-1 size-4 shrink-0 text-primary" />
                    <span className="break-words">
                      {formatLockerAddress(locker)}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/8 p-4 sm:min-w-28 sm:flex-col sm:justify-center sm:gap-1 sm:text-center">
                  <DoorOpen className="size-6 text-emerald-600 dark:text-emerald-400" />
                  <strong className="text-3xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400">
                    {locker.availableSlotCount}
                  </strong>
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    {t('customer.availableCompartments')}
                  </span>
                </div>
              </div>
              {locker.description && (
                <div className="flex items-start gap-3 rounded-2xl border border-border bg-muted/25 p-4">
                  <Info className="mt-1 size-4 shrink-0 text-primary" />
                  <p className="whitespace-pre-line break-words text-sm leading-7 text-muted-foreground">
                    {locker.description}
                  </p>
                </div>
              )}
              <section>
                {!Array.isArray(locker.slots) && (
                  <p className="mb-3 text-sm text-muted-foreground">
                    {t('catalogUi.availableOnly')}
                  </p>
                )}
                <h4 className="flex items-center gap-2 font-semibold">
                  <PanelsTopLeft
                    size={18}
                    className="text-primary"
                  />
                  {Array.isArray(locker.slots) ? t('catalogUi.compartments') : t('customer.availableCompartmentsTitle', { availableSlotCount: locker.availableSlotCount })}
                </h4>
                <div className="mt-3 grid grid-cols-2 gap-3 min-[480px]:grid-cols-3 sm:grid-cols-4">
                  {lockerSlots(locker).map((slot) => (
                    <div
                      key={slot.id}
                      className={`min-w-0 rounded-xl border p-3 ${slotStyles[slot.status] || 'border-border bg-muted/40 text-muted-foreground'}`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-1">
                        <DoorOpen
                          className="size-5"
                          strokeWidth={1.5}
                        />
                        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-current/10">
                          {slot.status === LOCKER_BOX_STATUSES.AVAILABLE ? <Check size={10} /> : <Info size={10} />}
                        </span>
                      </div>
                      <p className="break-words text-sm font-bold">
                        {t('customer.compartment', { slotNumber: slot.slotNumber })}
                      </p>
                      <p className="mt-1 text-xs font-medium">
                        {t(`catalogUi.slotStatuses.${slot.status}`, { defaultValue: t('customer.orders.unknown') })}
                      </p>
                      <p className="mt-1 break-words text-xs opacity-80">
                        {t(LOCKER_SLOT_SIZES[slot.size] || 'customer.sizeNotSpecified')}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-xs leading-6 text-muted-foreground">
                  {t('customer.availabilityIsRefreshedWhenYouOpenTheseDetailsAnd')}
                </p>
              </section>
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border bg-muted/20 px-6 py-4">
          {mapLink && (
            <Button
              render={(
                <a
                  href={mapLink}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              )}
              nativeButton={false}
              className="h-11 rounded-xl px-4 text-base"
            >
              <MapPin size={16} />
              {t('customer.openGoogleMaps')}
              <ArrowUpRight size={16} />
            </Button>
          )}
          <Button
            variant="secondary"
            className="h-12 rounded-xl px-5 text-base"
            onClick={onClose}
          >
            {t('customer.close')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
