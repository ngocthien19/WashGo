import useInlineProgress from '~/hooks/useInlineProgress'
import Spinner from '~/components/ui/spinner'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDispatch } from 'react-redux'
import { useForm } from 'react-hook-form'
import { yupResolver } from '@hookform/resolvers/yup'
import { ContactRound, MapPin, MapPinned, Pencil, RotateCcw, Save, UserRound, Phone, Mail, Building2 } from 'lucide-react'
import { customerProfileApi } from '~/apis/customer/customerProfileApi'
import { updateCustomerIdentity } from '~/redux/auth/authSlice'
import { Button } from '~/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '~/components/ui/dialog'
import { Input } from '~/components/ui/input'
import FormField from '~/components/ui/FormField'
import FormError from '~/components/ui/FormError'
import ScrollSection from '~/components/motion/ScrollSection'
import { missingCustomerContact } from '~/utils/auth/customerProfileCompletion'
import { getApiError } from '~/utils/http/apiError'
import { notify } from '~/utils/notifications/notifications'
import { AUTH_LIMITS, PROFILE_LIMITS } from '~/utils/config/constants'
import { getProfileValues, profileSchema } from '../profileSchema'
import AvatarEditor from './AvatarEditor'
import ProfileStats from './ProfileStats'
import AccountSecurity from '~/components/account/AccountSecurity'
import CurrentSession from '~/components/account/CurrentSession'

const AddressPickerDialog = lazy(() => import('~/components/maps/AddressPickerDialog'))

export default function ProfileEditor({ profile, focusPhone = false }) {
  const showInlineProgress = useInlineProgress()
  const { t } = useTranslation()
  const dispatch = useDispatch()
  const [editing, setEditing] = useState(focusPhone && missingCustomerContact(profile).length > 0)
  const [saved, setSaved] = useState(profile)
  const [file, setFile] = useState(null)
  const [removed, setRemoved] = useState(false)
  const [photoRevision, setPhotoRevision] = useState(0)
  const [mapOpen, setMapOpen] = useState(false)
  const [mapCenter, setMapCenter] = useState(null)
  const request = useRef(null)
  const uploaded = useRef(null)
  const saving = useRef(false)
  const phoneFocused = useRef(false)
  const { register, handleSubmit, reset, setValue, setError, setFocus, clearErrors, formState: { errors, isDirty, isSubmitting } } = useForm({
    resolver: yupResolver(profileSchema), defaultValues: getProfileValues(profile)
  })
  const changed = isDirty || !!file || (removed && !!saved.avatarUrl)

  useEffect(() => {
    if (editing && focusPhone && !phoneFocused.current) {
      phoneFocused.current = true
      const timer = window.setTimeout(() => setFocus('phone'), 100)
      return () => {
        window.clearTimeout(timer); phoneFocused.current = false
      }
    }
  }, [editing, focusPhone, setFocus])

  useEffect(() => {
    dispatch(updateCustomerIdentity(profile))
    return () => request.current?.abort()
  }, [dispatch, profile])

  const discard = () => {
    reset(getProfileValues(saved))
    setFile(null)
    setRemoved(false)
    setPhotoRevision((value) => value + 1)
    setMapCenter(null)
    uploaded.current = null
  }

  const save = async (values) => {
    if (saving.current) {
      return
    }
    saving.current = true
    clearErrors('root')
    const controller = new AbortController()
    request.current = controller
    try {
      let avatarUrl = removed ? '' : null
      if (file) {
        if (uploaded.current?.file !== file) {
          const result = await customerProfileApi.uploadAvatar(file, controller.signal)
          if (!result.url) {
            throw new Error('customer.profile.uploadError')
          }
          uploaded.current = { file, url: result.url }
        }
        avatarUrl = uploaded.current.url
      }
      const result = await customerProfileApi.updateProfile({
        fullName: values.fullName,
        phone: values.phone,
        address: values.address,
        city: values.city,
        avatarUrl
      }, controller.signal)
      if (controller.signal.aborted) {
        return
      }
      setSaved(result)
      reset(getProfileValues(result))
      setFile(null)
      setRemoved(false)
      setPhotoRevision((value) => value + 1)
      uploaded.current = null
      dispatch(updateCustomerIdentity(result))
      setEditing(false)
      notify.success('customer.profile.saved')
    } catch (error) {
      if (!controller.signal.aborted) {
        setError('root', { message: getApiError(error) })
      }
    } finally {
      saving.current = false
    }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <ScrollSection
        as="div"
        direction="left"
        className="min-w-0 lg:sticky lg:top-[var(--customer-header-offset)]"
      >
        <AvatarEditor
          readOnly
          profile={saved}
        />
      </ScrollSection>
      <div className="min-w-0 space-y-6">
        <ScrollSection
          as="div"
          direction="right"
        >
          <ProfileStats profile={saved} />
        </ScrollSection>
        <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-primary/15 bg-primary/5 p-5 sm:px-7">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <ContactRound className="size-5 text-primary" />
              {t('customer.profile.formTitle')}
            </h2>
            <Button
              className="h-11 px-5 text-base"
              onClick={() => {
                discard(); setEditing(true)
              }}
            >
              <Pencil size={17} />
              {t('customer.profile.edit')}
            </Button>
          </header>
          <dl className="grid gap-5 p-5 sm:grid-cols-2 sm:p-7">
            {[
              ['auth.fullName', saved.fullName, UserRound],
              ['auth.phoneNumber', saved.phone, Phone],
              ['common.email', saved.email, Mail],
              ['customer.provinceCity', saved.city, Building2],
              ['customer.profile.address', saved.address, MapPin]
            ].map(([label, value, Icon]) => (
              <div
                key={label}
                className="min-w-0"
              >
                <dt className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
                  <Icon
                    size={17}
                    className="shrink-0 text-primary"
                  />
                  {t(label)}
                </dt>
                <dd className="min-h-12 break-words rounded-xl border border-border/60 bg-muted/30 px-4 py-3 text-base font-medium">
                  {value || '\u2014'}
                </dd>
              </div>
            ))}
          </dl>
        </section>
        {editing && (
          <Dialog
            open
            onOpenChange={open => {
              if (!open && !saving.current) {
                discard(); setEditing(false)
              }
            }}
          >
            <DialogContent
              closeLabel="common.close"
              className="max-w-3xl"
              data-dialog-fixed
            >
              <DialogHeader>
                <DialogTitle className="flex items-center gap-3 pr-8 text-2xl font-bold">
                  <ContactRound />
                  {t('customer.profile.edit')}
                </DialogTitle>
                <DialogDescription className="mt-3 text-base leading-6 text-muted-foreground">
                  {t('customer.profile.formHint')}
                </DialogDescription>
              </DialogHeader>
              <form
                aria-label={t('customer.profile.formTitle')}
                onSubmit={(event) => handleSubmit(save)(event)}
                data-dialog-layout
                noValidate
              >
                <div data-dialog-body>
                  <AvatarEditor
                    key={photoRevision}
                    compact
                    profile={saved}
                    file={file}
                    removed={removed}
                    disabled={isSubmitting}
                    onChange={(next, remove) => {
                      setFile(next); setRemoved(remove); uploaded.current = null; clearErrors('root')
                    }}
                  />
                  <fieldset
                    disabled={isSubmitting}
                    aria-busy={isSubmitting}
                    className="min-w-0 space-y-3 text-base [&_input]:text-base [&_label]:text-base [&_p]:text-sm"
                  >
                    <div className="grid gap-x-5 sm:grid-cols-2">
                      <FormField
                        register={register}
                        name="fullName"
                        required
                        label="auth.fullName"
                        error={errors.fullName}
                        maxLength={AUTH_LIMITS.NAME_MAX}
                        autoComplete="name"
                      />
                      <FormField
                        register={register}
                        name="phone"
                        placeholder="profileCompletion.phonePlaceholder"
                        type="tel"
                        required
                        label="auth.phoneNumber"
                        error={errors.phone}
                        maxLength={PROFILE_LIMITS.PHONE_DISPLAY_MAX}
                        autoComplete="tel"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="profile-email"
                        className="mb-2 block text-sm font-medium"
                      >
                        {t('common.email')}
                      </label>
                      <Input
                        id="profile-email"
                        value={saved.email}
                        disabled
                        aria-describedby="profile-email-hint"
                        className="h-12 rounded-lg bg-muted/50 px-3.5 text-muted-foreground"
                      />
                      <p
                        id="profile-email-hint"
                        className="mt-1.5 text-xs leading-6 text-muted-foreground"
                      >
                        {t('customer.profile.emailReadonly')}
                      </p>
                    </div>
                    <div className="border-t border-border pt-5 [&>div:last-child]:mb-0">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <h3 className="flex items-center gap-2 font-semibold">
                          <MapPin className="size-4 text-primary" />
                          {t('customer.profile.addressSection')}
                        </h3>
                        <Button
                          type="button"
                          variant="outline-violet"
                          className="h-10 rounded-xl px-3 text-base"
                          onClick={() => setMapOpen(true)}
                        >
                          <MapPinned size={16} />
                          {t('customer.addressMap.open')}
                        </Button>
                      </div>
                      <FormField
                        register={register}
                        name="address"
                        placeholder="profileCompletion.addressPlaceholder"
                        required
                        label="customer.profile.address"
                        error={errors.address}
                        maxLength={PROFILE_LIMITS.ADDRESS_MAX}
                        autoComplete="street-address"
                      />
                      <FormField
                        register={register}
                        name="city"
                        placeholder="profileCompletion.cityPlaceholder"
                        required
                        label="customer.provinceCity"
                        error={errors.city}
                        maxLength={PROFILE_LIMITS.AREA_MAX}
                        autoComplete="address-level1"
                      />
                    </div>
                    <FormError>
                      {errors.root?.message}
                    </FormError>
                  </fieldset>
                </div>
                <div
                  data-dialog-footer
                  className="flex flex-wrap items-center justify-between gap-4 border-t border-border bg-muted/20 p-5 sm:px-7"
                >
                  <p
                    role="status"
                    className="text-xs text-muted-foreground"
                  >
                    {changed ? t('customer.profile.unsaved') : t('customer.profile.upToDate')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={isSubmitting}
                      onClick={() => {
                        discard(); setEditing(false)
                      }}
                      className="h-11 px-4 text-base"
                    >
                      {t('common.close')}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={isSubmitting || !changed}
                      onClick={discard}
                      className="h-11 rounded-xl px-4 text-base"
                    >
                      <RotateCcw size={16} />
                      {t('customer.profile.discard')}
                    </Button>
                    <Button
                      type="submit"
                      disabled={isSubmitting || !changed}
                      className="h-11 rounded-xl px-5 text-base"
                    >
                      {isSubmitting && showInlineProgress ? (
                        <Spinner
                          decorative
                          className="size-4"
                        />
                      ) : <Save size={16} />}
                      {isSubmitting && showInlineProgress ? t('customer.profile.saving') : t('customer.profile.save')}
                    </Button>
                  </div>
                </div>
              </form>
              {mapOpen && (
                <Suspense fallback={null}>
                  <AddressPickerDialog
                    initialCenter={mapCenter}
                    onClose={() => setMapOpen(false)}
                    onApply={(selected) => {
                      for (const field of ['address', 'district', 'city']) {
                        setValue(field, selected[field], { shouldDirty: true, shouldValidate: true, shouldTouch: true })
                      }
                      clearErrors('root')
                      setMapCenter(selected.position)
                      setMapOpen(false)
                    }}
                  />
                </Suspense>
              )}
            </DialogContent>
          </Dialog>
        )}
        <AccountSecurity />
        <CurrentSession />
      </div>

    </div>
  )
}
