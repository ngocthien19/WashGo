import useInlineProgress from '~/hooks/useInlineProgress'
import { LOCKER_TYPES } from '~/utils/config/constants'
import RequiredMark from '~/components/ui/RequiredMark'
import useCatalogResource from '~/hooks/useCatalogResource'
import { hasCoordinates } from '~/utils/format/formats'
import { lazy, Suspense, useCallback, useRef, useState } from 'react'
import { useForm, useWatch, useFieldArray } from 'react-hook-form'
import { yupResolver } from '@hookform/resolvers/yup'
import { useTranslation } from 'react-i18next'
import { PanelsTopLeft, MapPinned, X, ArrowUp, ArrowDown, Save, Plus } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '~/components/ui/dialog'
import { Input } from '~/components/ui/input'
import { SelectField } from '~/components/ui/select'
import { Button } from '~/components/ui/button'
import useImages from '~/hooks/useImages'
import ImagePicker from '~/components/ImagePicker'
import { getApiError } from '~/utils/http/apiError'
import { notify } from '~/utils/notifications/notifications'
import { adminLockerApi } from '~/apis/admin/adminLockerApi'
import { lockerSchema, lockerDefaults, lockerPayload, lockerSnapshot, unknownLockerWrite, lockerFieldErrors } from '../lockerModel'
import LockerDialogHeader from './LockerDialogHeader'
import { groupKey } from '../lockerLayout'

const AddressPicker = lazy(() => import('~/components/maps/AddressPickerDialog'))
const locationKey = value => JSON.stringify(['address', 'city', 'latitude', 'longitude'].map(key => String(value[key]).trim()))
const boxSizeStyles = {
  1: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  2: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  3: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
}
const layoutStatStyles = {
  kept: 'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  added: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  removed: 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  total: 'border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300'
}
export default function LockerEditor({ locker, onClose, onSaved }) {
  const showInlineProgress = useInlineProgress()
  const { t } = useTranslation()
  const originalIds = [...(locker?.merchants || [])].sort((a, b) => a.priority - b.priority).map(row => row.merchantId)
  const [ids, setIds] = useState(originalIds), [mapOpen, setMapOpen] = useState(false)
  const [tab, setTab] = useState('basic'), [pending, setPending] = useState(false), [uncertain, setUncertain] = useState(false), [error, setError] = useState('')
  const [confirmedLocation, setConfirmedLocation] = useState(locker ? locationKey(lockerDefaults(locker)) : '')
  const locked = useRef(false)
  const [layoutPlan, setLayoutPlan] = useState(null)
  const editableLayout = locker?.canEditBoxLayout === true && typeof locker?.boxLayoutVersion === 'string' && !!locker.boxLayoutVersion.trim()
  const images = useImages(1, locker?.imageUrls || [])
  const { register, handleSubmit, trigger, setValue, getValues, control, setError: setFieldError, clearErrors, formState: { errors } } = useForm({ resolver: yupResolver(lockerSchema), context: { editing: !!locker }, defaultValues: lockerDefaults(locker) })
  const values = useWatch({ control })
  const groups = useFieldArray({ control, name: 'boxGroups' })
  const layoutChanged = !!locker && groupKey(values.boxGroups) !== groupKey(lockerDefaults(locker).boxGroups)
  const currentPlan = layoutPlan?.key === groupKey(values.boxGroups) ? layoutPlan.data : null
  const latitude = Number(values.latitude), longitude = Number(values.longitude)
  const lockerId = locker?.id
  const loadEligible = useCallback(signal => hasCoordinates({ latitude, longitude }) && (latitude !== 0 || longitude !== 0)
    ? adminLockerApi.eligibleMerchants({ latitude, longitude, lockerId }, signal) : Promise.resolve([]), [latitude, longitude, lockerId])
  const candidates = useCatalogResource(loadEligible)
  const merchants = (candidates.data || []).map(row => ({ ...row, id: row.merchantId, name: row.businessName }))

  const close = () => {
    if (!locked.current) {
      onClose()
    }
  }
  const previewLayout = async () => {
    if (locked.current || !editableLayout || !await trigger('boxGroups')) {
      return
    }
    const selected = getValues('boxGroups').map(group => ({ size: Number(group.size), count: Number(group.count) }))
    locked.current = true; setPending(true); setError(''); setLayoutPlan(null); clearErrors('boxGroups')
    try {
      const plan = await adminLockerApi.planLayout(locker.id, selected)
      if (plan.boxLayoutVersion !== locker.boxLayoutVersion) {
        setError('admin.lockers.changed'); return
      }
      setLayoutPlan({ key: groupKey(selected), data: plan })
    } catch (failure) {
      for (const [field, message] of lockerFieldErrors(failure)) {
        setFieldError(field, { type: 'server', message })
      }
      setError(getApiError(failure))
    } finally {
      locked.current = false; setPending(false)
    }
  }
  const submit = async values => {
    if (locked.current || uncertain) {
      return
    }
    if (layoutChanged && (!editableLayout || !currentPlan)) {
      setTab('boxes'); setError('lockerGroups.previewRequired'); return
    }
    if (locationKey(values) !== confirmedLocation) {
      setTab('basic'); setError('admin.lockers.mapRequired'); return
    }
    const changedIds = JSON.stringify(ids) !== JSON.stringify(originalIds)
    const needsCoverage = !locker || changedIds || Number(values.latitude) !== locker.latitude || Number(values.longitude) !== locker.longitude
    if (needsCoverage && (candidates.loading || candidates.error || !ids.length || ids.some(id => !merchants.some(m => m.id === id && m.eligible)))) {
      setTab('merchants'); setError('admin.lockers.merchantsRequired'); return
    }
    locked.current = true; setPending(true); setError(''); clearErrors()
    let writing = false
    try {
      const check = async () => !locker || lockerSnapshot(await adminLockerApi.detail(locker.id)) === lockerSnapshot(locker)
      if (!await check()) {
        setError('admin.lockers.changed'); return
      }
      const urls = await images.upload()
      if (!await check()) {
        setError('admin.lockers.changed'); return
      }
      const body = lockerPayload(values, locker, locker && !changedIds ? null : ids, urls, layoutChanged ? currentPlan : null)
      writing = true
      const saved = await adminLockerApi[locker ? 'update' : 'create'](body)
      notify.success(locker ? 'admin.lockers.updated' : 'admin.lockers.created'); onSaved(saved)
    } catch (failure) {
      const fields = lockerFieldErrors(failure)
      if (fields.length) {
        for (const [field, message] of fields) {
          setFieldError(field, { type: 'server', message })
        }
        setTab(fields.some(([field]) => ['merchantIds'].includes(field)) ? 'merchants' : fields.some(([field]) => field.startsWith('boxGroups') || ['boxCount', 'defaultBoxSize'].includes(field)) ? 'boxes' : 'basic')
      }
      if (writing && failure.response?.status === 409) {
        setLayoutPlan(null)
      }
      const unknown = writing && unknownLockerWrite(failure)
      setUncertain(unknown); setError(unknown ? 'admin.lockers.uncertain' : getApiError(failure))
      notify.error(unknown ? 'admin.lockers.uncertain' : getApiError(failure))
    } finally {
      locked.current = false; setPending(false)
    }
  }
  const move = (index, direction) => setIds(current => {
    const next = [...current]; [next[index], next[index + direction]] = [next[index + direction], next[index]]; return next
  })
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) {
          close()
        }
      }}
    >
      <DialogContent
        className="max-w-3xl"
        closeLabel="common.close"
        data-dialog-fixed
      >
        <LockerDialogHeader>
          <DialogTitle className="flex items-center gap-3 pr-8 text-2xl font-semibold">
            <PanelsTopLeft className="text-primary" />
            {t(locker ? 'admin.lockers.edit' : 'admin.lockers.create')}
          </DialogTitle>
          <DialogDescription className="mt-3 text-base leading-6 text-muted-foreground">
            {t(locker ? 'admin.lockers.editHint' : 'admin.lockers.createHint')}
          </DialogDescription>
        </LockerDialogHeader>
        <form
          noValidate
          className="mt-5 space-y-5"
          onSubmit={event => handleSubmit(submit, invalid => {
            setTab('basic'); setError('admin.lockers.invalidFields'); if (invalid.boxGroups) {
              setTab('boxes')
            }
          })(event)}
          data-dialog-layout
        >
          <div data-dialog-body>
            <div
              role="tablist"
              aria-label={t('admin.lockers.editorTabs')}
              className="flex gap-3 overflow-x-auto border-b border-border"
            >
              {['basic', 'merchants', 'boxes'].map(key => (
                <Button
                  key={key}
                  role="tab"
                  type="button"
                  aria-selected={tab === key}
                  variant="ghost"
                  disabled={pending || uncertain}
                  onClick={() => setTab(key)}
                  className={`h-12 shrink-0 rounded-none border-x-0 border-t-0 border-b-2 bg-transparent px-3 text-base font-medium hover:bg-transparent dark:hover:bg-transparent ${tab === key ? 'border-b-primary text-primary' : 'border-b-transparent text-muted-foreground'}`}
                >
                  {t(`admin.lockers.tabs.${key}`)}
                </Button>
              ))}
            </div>
            <fieldset
              disabled={pending || uncertain}
              className="min-w-0 space-y-5"
            >
              {tab === 'basic' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {['code', 'name', 'address', 'city', 'latitude', 'longitude', 'description'].map(key => (
                      <label
                        key={key}
                        className={`flex min-w-0 flex-col gap-3 text-sm font-medium ${['address', 'description'].includes(key) ? 'sm:col-span-2' : ''} ${key === 'code' ? 'cursor-default select-none' : ''}`}
                      >
                        <span>
                          {t(`admin.lockers.fields.${key}`)}
                          {['name', 'address', 'city', 'latitude', 'longitude'].includes(key) && <span className="ml-1 text-destructive">*</span>}
                        </span>
                        <Input
                          aria-describedby={errors[key] ? `lockereditor-${key}-error` : undefined}
                          {...register(key)}
                          disabled={key === 'code'}
                          tabIndex={key === 'code' ? -1 : undefined}
                          aria-label={t(`admin.lockers.fields.${key}`)}
                          aria-invalid={!!errors[key]}
                          readOnly={['latitude', 'longitude'].includes(key) || key === 'code' && !!locker}
                          maxLength={key === 'name' || key === 'city' ? 100 : key === 'code' ? 50 : key === 'address' ? 500 : key === 'description' ? 2000 : undefined}
                          placeholder={t(key === 'code' ? 'common.systemGeneratedCode' : `admin.lockers.placeholders.${key}`)}
                          className="h-11 min-w-0 rounded-xl text-base font-normal read-only:bg-muted/40"
                        />
                        {errors[key] && (
                          <span
                            id={`lockereditor-${key}-error`}
                            className="text-xs text-destructive"
                          >
                            {t(errors[key]?.message || 'admin.lockers.invalidField')}
                          </span>
                        )}
                      </label>
                    ))}
                    <label className="grid gap-3 text-sm font-medium">
                      <span>
                        <span>
                          {t('merchant.lockers.type')}
                          <RequiredMark />
                        </span>
                      </span>
                      <SelectField
                        label={t('merchant.lockers.type')}
                        value={String(values.lockerType)}
                        onValueChange={value => setValue('lockerType', Number(value))}
                        options={Object.values(LOCKER_TYPES).map(value => ({ value: String(value), label: t(`merchant.lockers.types.${value}`) }))}
                      />
                    </label>
                    {locker && (
                      <label className="grid gap-3 text-sm font-medium">
                        <span>
                          <span>
                            {t('merchant.lockers.status')}
                            <RequiredMark />
                          </span>
                        </span>
                        <SelectField
                          label={t('merchant.lockers.status')}
                          value={String(values.status)}
                          onValueChange={value => setValue('status', Number(value))}
                          options={[1, 2, 3].map(value => ({ value: String(value), label: t(`merchant.lockers.statuses.${value}`) }))}
                        />
                      </label>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setMapOpen(true)}
                    className="h-11 border-violet-500/25 bg-violet-500/10 px-5 text-base text-violet-700 dark:text-violet-300"
                  >
                    <MapPinned size={18} />
                    {t('customer.addressMap.open')}
                  </Button>
                  <ImagePicker
                    title={t('admin.lockers.images')}
                    selection={images}
                    disabled={pending || uncertain}
                  />
                </>
              )}
              {['merchantIds', 'serviceAreaId', 'lockerType', 'status', 'ward', 'district'].filter(key => errors[key]?.type === 'server').map(key => (
                <p
                  key={key}
                  role="alert"
                  className="text-sm text-destructive"
                >
                  {t(errors[key].message)}
                </p>
              ))}
              {tab === 'merchants' && (
                <section className="space-y-4">
                  <p className="text-sm leading-6 text-muted-foreground">
                    {t('admin.lockers.priorityHint')}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t('coverage.hint')}
                  </p>
                  {candidates.loading && (
                    <p
                      role="status"
                      className="sr-only"
                    >
                      {t('coverage.loading')}
                    </p>
                  )}
                  {candidates.error && (
                    <div role="alert">
                      <p>
                        {t(candidates.error)}
                      </p>
                      <Button
                        type="button"
                        onClick={candidates.retry}
                      >
                        {t('common.tryAgain')}
                      </Button>
                    </div>
                  )}
                  {!candidates.loading && !candidates.error && !merchants.some(row => row.eligible) && (
                    <p role="status">
                      {t('coverage.none')}
                    </p>
                  )}
                  <SelectField
                    disabled={candidates.loading || !!candidates.error}
                    label={t('admin.lockers.addMerchant')}
                    value=""
                    onValueChange={id => {
                      if (id && !ids.includes(id)) {
                        setIds([...ids, id])
                      }
                    }}
                    options={[{ value: '', label: t('admin.lockers.addMerchant') }, ...merchants.filter(m => m.eligible && !ids.includes(m.id)).map(m => ({ value: m.id, label: `${m.name} (${m.distanceKm ?? '-'} km / ${m.serviceRadiusKm} km)` }))]}
                  />
                  <ol className="space-y-3">
                    {ids.map((id, index) => {
                      const merchant = merchants.find(m => m.id === id), existing = locker?.merchants.find(m => m.merchantId === id)
                      return (
                        <li
                          key={id}
                          className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-3"
                        >
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                            {index + 1}
                          </span>
                          <span className="min-w-0 flex-1 basis-32 break-words font-semibold">
                            {merchant?.name || existing?.businessName || id}
                            {merchant && (
                              <span className="block text-sm font-normal text-muted-foreground">
                                {merchant.distanceKm ?? '—'}
                                {' '}
                                km /
                                {' '}
                                {merchant.serviceRadiusKm}
                                {' '}
                                km
                              </span>
                            )}
                            {merchant && !merchant.eligible && (
                              <span className="block text-sm font-normal text-destructive">
                                {t(`coverage.reasons.${merchant.blockedReasonCode}`, { defaultValue: t('coverage.invalid') })}
                              </span>
                            )}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t('admin.lockers.moveUp', { name: merchant?.name || existing?.businessName })}
                            disabled={index === 0}
                            onClick={() => move(index, -1)}
                          >
                            <ArrowUp size={17} />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t('admin.lockers.moveDown', { name: merchant?.name || existing?.businessName })}
                            disabled={index === ids.length - 1}
                            onClick={() => move(index, 1)}
                          >
                            <ArrowDown size={17} />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t('admin.lockers.removeMerchant', { name: merchant?.name || existing?.businessName })}
                            onClick={() => setIds(ids.filter(value => value !== id))}
                          >
                            <X size={17} />
                          </Button>
                        </li>
                      )
                    })}
                  </ol>
                  {!ids.length && (
                    <p className="py-3 text-sm text-muted-foreground">
                      {t('admin.lockers.noMerchants')}
                    </p>
                  )}
                </section>
              )}
              {tab === 'boxes' && (
                <section className="space-y-4">
                  <p className="text-sm leading-6 text-muted-foreground">
                    {t(locker ? 'lockerGroups.editHint' : 'lockerGroups.hint')}
                  </p>
                  {locker && !editableLayout && (
                    <p
                      role="status"
                      className="rounded-xl bg-muted p-4 text-sm"
                    >
                      {t('lockerGroups.unavailable')}
                    </p>
                  )}
                  {locker?.boxes?.some(box => box.canEdit === false) && (
                    <ul className="space-y-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm">
                      {locker.boxes.filter(box => box.canEdit === false).map(box => (
                        <li key={box.id}>
                          {t('lockerGroups.lockedBox', { number: box.boxNumber })}
                          {' '}
                          {box.editBlockedReason}
                        </li>
                      ))}
                    </ul>
                  )}
                  <fieldset
                    disabled={!!locker && !editableLayout}
                    className="min-w-0 space-y-4"
                  >
                    {groups.fields.map((group, index) => (
                      <div
                        key={group.id}
                        className="grid items-start gap-3 rounded-xl border border-border p-4 sm:grid-cols-[1fr_1fr_auto]"
                      >
                        <label className="grid gap-3 text-sm">
                          <span>
                            {t('lockerGroups.count')}
                            <RequiredMark />
                          </span>
                          <Input
                            {...register(`boxGroups.${index}.count`)}
                            required
                            aria-label={t('lockerGroups.countFor', { index: index + 1 })}
                            aria-invalid={!!errors.boxGroups?.[index]?.count}
                            type="number"
                            min={locker ? '0' : '1'}
                            max="200"
                            step="1"
                            className="h-11 rounded-xl text-base"
                          />
                          {errors.boxGroups?.[index]?.count && (
                            <span className="text-destructive">
                              {t(errors.boxGroups[index].count.message)}
                            </span>
                          )}
                        </label>
                        <div className="grid gap-3 text-sm">
                          <span>
                            {t('admin.lockers.defaultBoxSize')}
                            <RequiredMark />
                          </span>
                          <SelectField
                            label={t('lockerGroups.sizeFor', { index: index + 1 })}
                            required
                            aria-invalid={!!errors.boxGroups?.[index]?.size}
                            value={String(values.boxGroups?.[index]?.size || '')}
                            onValueChange={value => setValue(`boxGroups.${index}.size`, Number(value), { shouldDirty: true, shouldValidate: true })}
                            options={[1, 2, 3].filter(value => !values.boxGroups?.some((row, other) => other !== index && Number(row.size) === value)).map(value => ({ value: String(value), label: t(`merchant.lockers.sizes.${value}`) }))}
                          />
                          {errors.boxGroups?.[index]?.size && (
                            <span className="text-destructive">
                              {t(errors.boxGroups[index].size.message)}
                            </span>
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon"
                          className="mt-7 size-11"
                          disabled={groups.fields.length === 1}
                          aria-label={t('lockerGroups.remove', { index: index + 1 })}
                          onClick={() => groups.remove(index)}
                        >
                          <X size={18} />
                        </Button>
                      </div>
                    ))}
                    {(errors.boxGroups?.message || errors.boxGroups?.root?.message) && (
                      <p
                        role="alert"
                        className="text-sm text-destructive"
                      >
                        {t(errors.boxGroups.message || errors.boxGroups.root.message)}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Button
                        type="button"
                        variant="outline-primary"
                        className="h-11 px-4 text-base"
                        disabled={groups.fields.length >= 3}
                        onClick={() => groups.append({ count: 1, size: [1, 2, 3].find(size => !values.boxGroups?.some(group => Number(group.size) === size)) })}
                      >
                        <Plus size={18} />
                        {t('lockerGroups.add')}
                      </Button>
                      <p className="font-semibold text-primary">
                        {t('lockerGroups.total', { count: (values.boxGroups || []).reduce((sum, group) => sum + (Number(group.count) || 0), 0) })}
                      </p>
                    </div>
                  </fieldset>
                  {editableLayout && (
                    <div className="space-y-4">
                      <Button
                        type="button"
                        variant="outline-primary"
                        className="h-11 px-4 text-base"
                        onClick={previewLayout}
                        disabled={pending || uncertain || !layoutChanged}
                      >
                        {t('lockerGroups.preview')}
                      </Button>
                      {layoutChanged && !currentPlan && (
                        <p className="text-sm text-muted-foreground">
                          {t('lockerGroups.previewRequired')}
                        </p>
                      )}
                      {currentPlan && (
                        <section
                          aria-label={t('lockerGroups.preview')}
                          className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4"
                        >
                          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                            {Object.entries({ kept: currentPlan.keptCount, added: currentPlan.added.length, removed: currentPlan.removed.length, total: currentPlan.totalBoxes }).map(([key, count], index) => (
                              <span
                                key={key}
                                className="contents"
                              >
                                {index > 0 && (
                                  <span className="text-muted-foreground">
                                    {' · '}
                                  </span>
                                )}
                                <span className={`rounded-lg border px-3 py-2 ${layoutStatStyles[key]}`}>
                                  {t(`lockerGroups.stat.${key}`, { count })}
                                </span>
                              </span>
                            ))}
                          </p>
                          {['added', 'removed'].map(action => currentPlan[action].length > 0 && (
                            <div key={action}>
                              <h3 className={`font-semibold ${action === 'added' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
                                {t(`lockerGroups.${action}`)}
                              </h3>
                              <ul className="mt-2 flex max-h-48 flex-wrap gap-2 overflow-y-auto text-sm">
                                {currentPlan[action].map(box => (
                                  <li
                                    key={box.boxNumber}
                                    className={`rounded-lg border px-3 py-2 font-medium ${boxSizeStyles[box.size]} ${action === 'removed' ? 'ring-1 ring-rose-500/40' : ''}`}
                                  >
                                    {t('lockerGroups.box', { number: box.boxNumber })}
                                    {' '}
                                    ·
                                    {' '}
                                    {t(`merchant.lockers.sizes.${box.size}`)}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </section>
                      )}
                    </div>
                  )}
                </section>
              )}
            </fieldset>
            {error && (
              <p
                role="alert"
                className="rounded-xl bg-destructive/10 p-4 text-sm leading-6 text-destructive"
              >
                {t(error)}
              </p>
            )}
          </div>
          <footer
            className="flex flex-wrap justify-end gap-3 border-t border-border pt-4"
            data-dialog-footer
          >
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={close}
              className="h-11 px-5 text-base"
            >
              {t('common.close')}
            </Button>
            <Button
              type="submit"
              disabled={pending || uncertain}
              className="h-11 px-6 text-base"
            >
              <Save size={18} />
              {t(pending && showInlineProgress ? 'admin.lockers.saving' : 'admin.lockers.save')}
            </Button>
          </footer>
        </form>
        {mapOpen && (
          <Suspense fallback={null}>
            <AddressPicker
              initialCenter={Number.isFinite(Number(values.latitude)) && Number.isFinite(Number(values.longitude)) && (Number(values.latitude) !== 0 || Number(values.longitude) !== 0) ? { latitude: Number(values.latitude), longitude: Number(values.longitude) } : null}
              onClose={() => setMapOpen(false)}
              onApply={value => {
                for (const key of ['address', 'city']) {
                  if (value[key]) {
                    setValue(key, value[key], { shouldValidate: true })
                  }
                }
                setValue('latitude', value.position.latitude); setValue('longitude', value.position.longitude); setConfirmedLocation(locationKey(getValues())); setMapOpen(false)
              }}
            />
          </Suspense>
        )}
      </DialogContent>
    </Dialog>
  )
}
