import OverflowTooltip from '~/components/OverflowTooltip'
import ResourceThumbnail from '~/components/ResourceThumbnail/ResourceThumbnail'
import { catalogImages } from '~/apis/customer/customerCatalogApi'
import { useTranslation } from 'react-i18next'
import { useRef, useState } from 'react'
import { MapPin, ArrowUpRight, Navigation } from 'lucide-react'
import { Button } from '~/components/ui/button'
import Reveal from '~/components/motion/Reveal'
import ScrollAccent from '~/components/motion/ScrollAccent'
import { cn } from '~/lib/utils'
import { formatDistance, formatLockerAddress, getDistanceKm, hasCoordinates } from '~/utils/format/formats'
import { UI_MOTION } from '~/utils/config/constants'
import LockerMap from './LockerMap'
import LockerDetails from './LockerDetails'

export default function LockerResults({ lockers, position, animate = false, showMap = true, scrollList = true }) {
  const { t } = useTranslation()
  const [selectedId, setSelectedId] = useState(null)
  const [detailId, setDetailId] = useState(null)
  const [selectionVersion, setSelectionVersion] = useState(0)
  const mapRef = useRef(null)
  const fitMapToList = showMap && !scrollList
  const selectLocker = (id, scroll = false) => {
    setSelectedId(id)
    setSelectionVersion((version) => version + 1)
    if (scroll) {
      mapRef.current?.scrollIntoView({ behavior: 'instant', block: 'center' })
    }
  }
  return (
    <>
      <div className={showMap ? cn('grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]', fitMapToList && 'lg:items-stretch') : 'min-w-0'}>
        {showMap && (
          <div
            ref={mapRef}
            className={cn('min-w-0 scroll-mt-[var(--customer-header-offset)]', fitMapToList && 'relative lg:min-h-[32rem]')}
          >
            <ScrollAccent
              direction="left"
              disabled={!animate}
              className={fitMapToList ? 'lg:absolute lg:inset-0' : undefined}
            >
              <LockerMap
                lockers={lockers}
                selectedId={selectedId}
                selectionVersion={selectionVersion}
                position={position}
                onSelect={selectLocker}
                fillHeight={fitMapToList}
              />
            </ScrollAccent>
          </div>
        )}
        <ScrollAccent
          direction="right"
          disabled={!animate}
          className="min-w-0"
        >
          <div className={showMap ? cn('space-y-3', scrollList && 'lg:max-h-[32rem] lg:overflow-y-auto lg:pr-1') : 'grid gap-3 sm:grid-cols-2'}>
            {lockers.map((locker, index) => {
              const distance = hasCoordinates(position)
                ? formatDistance(locker.distanceKm ?? getDistanceKm(position, locker)) : ''
              return (
                <Reveal
                  key={locker.id}
                  delay={index * UI_MOTION.STAGGER}
                >
                  <article className={cn('min-w-0 rounded-2xl border bg-card p-4 shadow-sm transition-[border-color,box-shadow] delay-0 duration-200 ease-in-out hover:shadow-md motion-reduce:transition-none', selectedId === locker.id ? 'border-primary/60 ring-1 ring-primary/15' : 'border-border/70')}>
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        aria-label={locker.name}
                        aria-haspopup="dialog"
                        onClick={() => setDetailId(locker.id)}
                        className="shrink-0 cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                      >
                        <ResourceThumbnail
                          urls={catalogImages(locker)}
                          name={locker.name}
                          loading={index < 3 ? 'eager' : 'lazy'}
                          className="size-14"
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <OverflowTooltip>
                            <h3 className="text-base min-w-0 flex-1 line-clamp-2 font-semibold [overflow-wrap:anywhere]">
                              <button
                                type="button"
                                aria-haspopup="dialog"
                                onClick={() => setDetailId(locker.id)}
                                className="w-full cursor-pointer text-left transition-colors hover:text-primary focus-visible:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
                              >
                                {locker.name}
                              </button>
                            </h3>
                          </OverflowTooltip>
                          {distance && (
                            <span
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/8 px-2 py-1 text-xs font-semibold tabular-nums text-primary"
                              aria-label={t('customer.aboutAwayInAStraightLine', { distance: distance })}
                            >
                              <Navigation
                                size={12}
                                aria-hidden="true"
                              />
                              {`≈ ${distance}`}
                            </span>
                          )}
                        </div>
                        <OverflowTooltip>
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]">
                            {formatLockerAddress(locker)}
                          </p>
                        </OverflowTooltip>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-700 dark:text-emerald-400">
                            {t('customer.compartmentsAvailable', { availableSlotCount: locker.availableSlotCount })}
                          </span>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {showMap && (
                            <Button
                              variant="outline-primary"
                              className="h-11 rounded-xl px-4 text-base"
                              disabled={!hasCoordinates(locker)}
                              aria-pressed={selectedId === locker.id}
                              onClick={() => selectLocker(locker.id, true)}
                            >
                              <MapPin size={18} />
                              {t('customer.showOnMap')}
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            className="h-11 rounded-xl px-4 text-base"
                            onClick={() => setDetailId(locker.id)}
                          >
                            {t('customer.details')}
                            <ArrowUpRight size={18} />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </article>
                </Reveal>
              )
            })}
          </div>
        </ScrollAccent>
      </div>
      {detailId && (
        <LockerDetails
          id={detailId}
          onClose={() => setDetailId(null)}
        />
      )}
    </>
  )
}
