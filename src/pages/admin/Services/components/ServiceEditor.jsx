import useInlineProgress from '~/hooks/useInlineProgress'
import { USER_ROLES } from '~/utils/config/constants'
import CategorySelect from '~/components/categories/CategorySelect'
import { useRef, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { yupResolver } from '@hookform/resolvers/yup'
import { useTranslation } from 'react-i18next'
import { Shirt, Save } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogHeader } from '~/components/ui/dialog'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { SelectField } from '~/components/ui/select'
import ImagePicker from '~/components/ImagePicker'
import useImages from '~/hooks/useImages'
import { adminServiceApi } from '~/apis/admin/adminServiceApi'
import { notify } from '~/utils/notifications/notifications'
import { getApiError } from '~/utils/http/apiError'
import { defaults, payload, serviceSchema, snapshot, unknownWrite } from '../serviceModel'

const serviceUnits = ['đôi', 'cái', 'kg']

export default function ServiceEditor({ service, onClose, onSaved }) {
  const showInlineProgress = useInlineProgress()
  const { t } = useTranslation()
  const [categoryReady, setCategoryReady] = useState(false)
  const { register, control, handleSubmit, formState: { errors } } = useForm({ resolver: yupResolver(serviceSchema), defaultValues: defaults(service) })
  const [pending, setPending] = useState(false), [error, setError] = useState(''), [blocked, setBlocked] = useState(false)
  const images = useImages(1, service?.imageUrls || [])
  const locked = useRef(false)
  const submit = async values => {
    if (locked.current || blocked || !categoryReady) {
      return
    }
    locked.current = true; setPending(true); setError('')
    let writing = false
    try {
      if (service && snapshot(await adminServiceApi.service(service.id)) !== snapshot(service) || service && service.canEdit === false) {
        setBlocked(true); throw new Error('admin.services.changed')
      }
      const imageUrls = await images.upload()
      if (service && snapshot(await adminServiceApi.service(service.id)) !== snapshot(service) || service && service.canEdit === false) {
        setBlocked(true); throw new Error('admin.services.changed')
      }
      writing = true
      await adminServiceApi[service ? 'update' : 'create']({ ...payload(values, service), imageUrls })
      notify.success(service ? 'admin.services.updated' : 'admin.services.created'); onSaved()
    } catch (failure) {
      const message = writing && unknownWrite(failure) ? 'admin.services.unknown' : getApiError(failure)
      if (writing && unknownWrite(failure)) {
        setBlocked(true)
      }
      setError(message); notify.error(message)
    } finally {
      locked.current = false; setPending(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !locked.current) {
          onClose()
        }
      }}
    >
      <DialogContent
        className="max-w-3xl"
        closeLabel="common.close"
        data-dialog-fixed
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 pr-8 text-2xl font-semibold">
            <Shirt className="text-primary" />
            {t(service ? 'admin.services.edit' : 'admin.services.create')}
          </DialogTitle>
          <DialogDescription className="mt-3 text-base text-muted-foreground">
            {t('admin.services.editorHint')}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="mt-5 space-y-5"
          onSubmit={event => handleSubmit(submit)(event)}
          data-dialog-layout
        >
          <div data-dialog-body>
            <fieldset
              disabled={pending || blocked}
              className="grid min-w-0 gap-4 sm:grid-cols-2"
            >
              {['code', 'name', 'unitPrice', 'pricePerKg', 'pricePerItem', 'estimatedDurationHours', 'unit', 'categoryId', 'description'].map(key => key === 'categoryId' ? (
                <div
                  key={key}
                  className="grid min-w-0 gap-3"
                >
                  <span className="text-sm font-medium">
                    {t('categories.category')}
                    <span
                      className="ml-1 text-destructive"
                      aria-hidden="true"
                    >
                      *
                    </span>
                  </span>
                  <Controller
                    name="categoryId"
                    control={control}
                    render={({ field }) => (
                      <CategorySelect
                        aria-required="true"
                        aria-invalid={!!errors['categoryId']}
                        aria-describedby={errors['categoryId'] ? `serviceeditor-${'categoryId'}-error` : undefined}
                        onReady={setCategoryReady}
                        role={USER_ROLES.ADMIN}
                        value={field.value}
                        onChange={field.onChange}
                        current={service}
                        disabled={pending || blocked}
                      />
                    )}
                  />
                  {errors.categoryId && (
                    <span
                      id={`serviceeditor-${'categoryId'}-error`}
                      className="text-sm text-destructive"
                    >
                      {t('categories.choose')}
                    </span>
                  )}
                </div>
              ) : key === 'unit' ? (
                <div
                  key={key}
                  className="grid min-w-0 content-start gap-3"
                >
                  <Controller
                    name="unit"
                    control={control}
                    render={({ field }) => (
                      <SelectField
                        showLabel
                        required
                        label={t('admin.services.fields.unit')}
                        value={field.value}
                        onValueChange={field.onChange}
                        onBlur={field.onBlur}
                        disabled={pending || blocked}
                        options={(service?.unit && !serviceUnits.includes(service.unit) ? [...serviceUnits, service.unit] : serviceUnits).map(value => ({ value, label: t(`admin.services.unitOptions.${value}`, { defaultValue: value }) }))}
                        aria-invalid={!!errors.unit}
                        aria-describedby={errors.unit ? 'serviceeditor-unit-error' : undefined}
                        className="text-base font-normal"
                      />
                    )}
                  />
                  {errors.unit && (
                    <span
                      id="serviceeditor-unit-error"
                      className="text-xs font-normal text-destructive"
                    >
                      {t(errors.unit.message)}
                    </span>
                  )}
                </div>
              ) : (
                <label
                  key={key}
                  className={`grid min-w-0 gap-3 text-sm font-medium ${key === 'description' ? 'sm:col-span-2' : ''} ${key === 'code' ? 'cursor-default select-none' : ''}`}
                >
                  <span>
                    {t(`admin.services.fields.${key}`)}
                    {['name', 'unitPrice', 'estimatedDurationHours', 'unit'].includes(key) && <span className="ml-1 text-destructive">*</span>}
                  </span>
                  <Input
                    aria-describedby={errors[key] ? `serviceeditor-${key}-error` : undefined}
                    {...register(key)}
                    disabled={key === 'code'}
                    tabIndex={key === 'code' ? -1 : undefined}
                    aria-label={t(`admin.services.fields.${key}`)}
                    aria-invalid={!!errors[key]}
                    type={['unitPrice', 'pricePerKg', 'pricePerItem', 'estimatedDurationHours'].includes(key) ? 'number' : 'text'}
                    step={key === 'estimatedDurationHours' ? '1' : '0.01'}
                    placeholder={t(key === 'code' ? 'common.systemGeneratedCode' : `admin.services.placeholders.${key}`)}
                    maxLength={key === 'code' ? 50 : key === 'name' ? 200 : key === 'unit' ? 20 : key === 'description' ? 2000 : undefined}
                    className="h-11 min-w-0 rounded-xl text-base font-normal"
                  />
                  {errors[key] && (
                    <span
                      id={`serviceeditor-${key}-error`}
                      className="text-xs font-normal text-destructive"
                    >
                      {t(errors[key]?.message || 'admin.services.invalidField')}
                    </span>
                  )}
                </label>
              ))}
            </fieldset>
            <ImagePicker
              title={t('merchant.services.images')}
              selection={images}
              disabled={pending || blocked}
            />
            {error && (
              <p
                role="alert"
                className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive"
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
              onClick={onClose}
              className="h-11 px-5 text-base"
            >
              {t('common.close')}
            </Button>
            <Button
              type="submit"
              disabled={pending || blocked || !categoryReady}
              className="h-11 px-6 text-base"
            >
              <Save size={18} />
              {t(pending && showInlineProgress ? 'admin.services.saving' : 'admin.services.save')}
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  )
}
