import { hasTwoDecimals } from '~/utils/validation/decimal'
import { equivalentSchedule, readSchedule, scheduleSchema } from '~/components/OpeningSchedule/scheduleModel'
import * as yup from 'yup'
import { validDay, vietnamToday } from '~/utils/format/dateRange'

export const MERCHANT_TAKE = 12
export const contractDay = (value) => !value ? '' : /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) && Number.isFinite(Date.parse(value)) ? vietnamToday(new Date(value)) : value.slice(0, 10)
export const isId = (value) => /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value || '')
export const displayJsonText = (value) => {
  if (!value) {
    return ''
  }
  try {
    const parsed = JSON.parse(value); return typeof parsed === 'string' ? parsed : value
  } catch {
    return value
  }
}
const optionalNumber = () => yup.number().transform((value, original) => original === '' || original == null ? null : value).nullable()
export const safeDocumentUrl = (value) => !value || /^https?:\/\//i.test(value) && (() => {
  try {
    return Boolean(new URL(value).hostname)
  } catch {
    return false
  }
})() || /^\/uploads\/[a-z0-9/_\-.]+$/i.test(value) && !value.includes('..')
export const merchantSchema = yup.object({
  businessName: yup.string().trim().required('validationSync.businessName').max(200, 'validationSync.businessName'),
  email: yup.string().trim().required('validationSync.email').email('validationSync.email').max(100, 'validationSync.email'),
  phone: yup.string().trim().required('validationSync.phone').matches(/^0[0-9]{9}$/, 'validationSync.phone'),
  taxCode: yup.string().trim().max(20, 'validationSync.max20'), businessLicense: yup.string().trim().max(2000, 'validationSync.max2000'),
  address: yup.string().trim().required('validationSync.address').max(500, 'validationSync.address'), city: yup.string().trim().max(100, 'validationSync.max100'), district: yup.string().trim().max(100, 'validationSync.max100'),
  latitude: yup.number().typeError('validationSync.latitude').required('validationSync.latitude').min(-90, 'validationSync.latitude').max(90, 'validationSync.latitude'), longitude: yup.number().typeError('validationSync.longitude').required('validationSync.longitude').min(-180, 'validationSync.longitude').max(180, 'validationSync.longitude'),
  openingHours: yup.string().trim().max(1000, 'validationSync.max1000'), openingSchedule: scheduleSchema,
  depositAmount: yup.number().typeError('validationSync.deposit').required('validationSync.deposit').min(0, 'validationSync.deposit').max(Math.floor(Number.MAX_SAFE_INTEGER / 100), 'validationSync.money').test('precision', 'validationSync.deposit', function () {
    return hasTwoDecimals(this.originalValue)
  }),
  commissionRate: optionalNumber().typeError('validationSync.commission').min(0, 'validationSync.commission').max(100, 'validationSync.commission').test('precision', 'validationSync.commissionPrecision', function () {
    return hasTwoDecimals(this.originalValue)
  }),
  serviceRadiusKm: yup.number().typeError('validationSync.radius').required('validationSync.radius').integer('validationSync.radius').min(1, 'validationSync.radius').max(100, 'validationSync.radius'), maxCapacity: yup.number().typeError('validationSync.capacity').required('validationSync.capacity').integer('validationSync.capacity').min(1, 'validationSync.capacity').max(100000, 'validationSync.capacity'),
  contractStartDate: yup.string().test('date', 'validationSync.date', (value) => !value || validDay(value)),
  contractEndDate: yup.string().test('date', 'validationSync.date', (value) => !value || validDay(value)).test('range', 'validationSync.contractDates', function(value) {
    return !value || !this.parent.contractStartDate || value >= this.parent.contractStartDate
  }),
  slaDocUrl: yup.mixed().strip()
}).test('coordinates', 'validationSync.coordinates', function (value) {
  return value.latitude !== 0 || value.longitude !== 0 || this.createError({ path: 'latitude', message: 'validationSync.coordinates' })
})

export function merchantDefaults(value) {
  return { businessName: value?.businessName || '', email: value?.email || '', phone: value?.phone || '', taxCode: value?.taxCode || '', businessLicense: displayJsonText(value?.businessLicense), address: value?.address || '', district: value?.district || '', city: value?.city || '', latitude: value?.latitude ?? '', longitude: value?.longitude ?? '', openingHours: displayJsonText(value?.openingHours), openingSchedule: readSchedule(value?.openingSchedule), depositAmount: value?.depositAmount ?? 1000000, commissionRate: value?.commissionRate ?? '', serviceRadiusKm: value?.serviceRadiusKm ?? 5, maxCapacity: value?.maxCapacity ?? 50, contractStartDate: contractDay(value?.contractStartDate), contractEndDate: contractDay(value?.contractEndDate) }
}
export function merchantPayload(values, original, imageUrls) {
  const body = Object.fromEntries(Object.keys(merchantDefaults()).map((key) => [key, typeof values[key] === 'string' ? values[key].trim() : values[key]]))
  for (const key of ['latitude', 'longitude', 'depositAmount', 'serviceRadiusKm', 'maxCapacity']) {
    body[key] = Number(body[key])
  }
  body.commissionRate = body.commissionRate === '' || body.commissionRate == null ? null : Number(body.commissionRate)
  for (const key of ['contractStartDate', 'contractEndDate']) {
    body[key] = body[key] ? original && contractDay(original[key]) === body[key] ? original[key] : `${body[key]}T00:00:00+07:00` : null
  }
  delete body.slaDocUrl
  return { ...body, ...(original ? { id: original.id, expectedVersion: original.version } : {}), imageUrls, serviceAreaIds: original ? null : [] }
}
export const merchantSnapshot = (value) => JSON.stringify([value.version, merchantDefaults(value), value.status, value.imageUrls || [], [...(value.serviceAreaIds || [])].sort()])
export const requestSnapshot = (value) => JSON.stringify([value.version, value.id, value.status, value.current, value.proposed, value.changedFields])
export const profileStillCurrent = (current, value) => {
  const captured = current.openingScheduleSnapshotIncluded === true || current.openingSchedule != null
  if (!captured && !current.baseMerchantVersion) {
    return false
  }
  if (current.baseMerchantVersion && value.version && current.baseMerchantVersion !== value.version) {
    return false
  }
  return ['businessName', 'address', 'phone', 'city', 'latitude', 'longitude', 'openingHours', 'openingSchedule', 'imageUrls', ...(current.documentsSnapshotIncluded ? ['taxCode', 'businessLicenseDocumentId'] : [])].every((key) => {
    if (current[key] == null && ['city', 'latitude', 'longitude'].includes(key)) {
      return true
    }
    // Older snapshots did not capture the structured schedule. The server still
    // validates the merchant version and current profile atomically on approval.
    if (key === 'openingSchedule') {
      return !captured || equivalentSchedule(current[key], value[key])
    }
    if (key === 'openingHours') {
      return displayJsonText(current[key]) === displayJsonText(value[key])
    }
    return JSON.stringify(current[key] ?? '') === JSON.stringify(value[key] ?? '')
  })
}
export function readMerchantQuery(params) {
  const page = Number(params.get('page'))
  return { tab: params.get('tab') === 'requests' ? 'requests' : 'merchants', page: Number.isSafeInteger(page) && page > 0 ? page : 1, keyword: (params.get('keyword') || '').trim().slice(0, 200), state: ['1', '2', '3'].includes(params.get('state')) ? params.get('state') : '', city: (params.get('city') || '').trim().slice(0, 100), district: '', merchantId: isId(params.get('merchantId')) ? params.get('merchantId') : '' }
}
export const merchantFilter = (query) => query.tab === 'requests' ? { page: query.page, take: MERCHANT_TAKE, status: query.state ? Number(query.state) : undefined, merchantId: query.merchantId || undefined } : { page: query.page, take: MERCHANT_TAKE, keyword: query.keyword || undefined, status: query.state ? Number(query.state) : undefined, city: query.city || undefined }
export const unknownWrite = (error) => Boolean(error.uncertain || !error.response || error.response.status >= 500)
