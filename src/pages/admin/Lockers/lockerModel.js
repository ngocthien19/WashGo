import { LOCKER_STATUSES, LOCKER_BOX_SIZES, LOCKER_TYPES } from '~/utils/config/constants'
import * as yup from 'yup'
import { isId } from '~/pages/admin/Merchants/merchantModel'

export { isId }
export { lockerStateClass, boxStateClass, lockerSortOptions, LOCKER_TAKE } from '~/pages/merchant/Lockers/lockerModel'
import { readLockerQuery, lockerFilter } from '~/pages/merchant/Lockers/lockerModel'

export const readAdminLockerQuery = params => ({ ...readLockerQuery(params), city: (params.get('city') || '').trim(), merchantId: isId(params.get('merchantId')) ? params.get('merchantId') : '' })
export const adminLockerFilter = query => ({ ...lockerFilter(query), city: query.city || undefined, merchantId: query.merchantId || undefined })
export const writeAdminLockerQuery = query => Object.fromEntries(Object.entries(query).filter(([key, value]) => value !== '' && !(key === 'page' && value === 1) && !(key === 'sort' && value === 'code')).map(([key, value]) => [key, String(value)]))
export const unknownLockerWrite = error => Boolean(error.uncertain || !error.response || error.response.status >= 500 || error.response.status === 408)
export const lockerFieldErrors = failure => {
  const fields = failure.response?.data?.errors
  if (!fields || Array.isArray(fields) || typeof fields !== 'object') {
    return []
  }
  const allowed = ['name', 'address', 'city', 'ward', 'district', 'description', 'latitude', 'longitude', 'lockerType', 'status', 'merchantIds', 'serviceAreaId', 'boxCount', 'defaultBoxSize']
  return Object.entries(fields).flatMap(([name, messages]) => {
    const mapped = name.replace(/^groups(?=\[|$)/i, 'boxGroups').replace(/^boxLayout(?:\[.*)?$|^expectedBoxLayoutVersion$/i, 'boxGroups')
    const field = mapped.charAt(0).toLowerCase() + mapped.slice(1)
    const message = Array.isArray(messages) ? messages.find(value => typeof value === 'string' && value.trim()) : typeof messages === 'string' ? messages : null
    return (field.startsWith('boxGroups') || field === 'boxes') && message ? [[field === 'boxes' ? 'boxGroups' : field, message]] : allowed.includes(field) && message ? [[field, message]] : []
  })
}
export const lockerSnapshot = locker => JSON.stringify([
  ...['version', 'id', 'code', 'name', 'address', 'ward', 'district', 'city', 'latitude', 'longitude', 'lockerType', 'status', 'description', 'serviceAreaId'].map(key => locker[key] ?? null),
  locker.boxLayoutVersion || null, locker.imageUrls || [], [...(locker.merchants || [])].sort((a, b) => a.priority - b.priority).map(m => [m.merchantId, m.priority]),
  [...(locker.boxes || [])].sort((a, b) => a.id.localeCompare(b.id)).map(b => [b.id, b.boxNumber, b.size, b.status])
])
export const lockerSchema = yup.object({
  code: yup.mixed().strip(), name: yup.string().trim().required('validationSync.lockerName').max(100, 'validationSync.lockerName'),
  address: yup.string().trim().required('validationSync.address').max(500, 'validationSync.address'), city: yup.string().trim().required('validationSync.city').max(100, 'validationSync.city'),
  latitude: yup.number().typeError('validationSync.latitude').required('validationSync.latitude').min(-90, 'validationSync.latitude').max(90, 'validationSync.latitude'), longitude: yup.number().typeError('validationSync.longitude').required('validationSync.longitude').min(-180, 'validationSync.longitude').max(180, 'validationSync.longitude'),
  lockerType: yup.number().typeError('validationSync.choice').required('validationSync.choice').oneOf(Object.values(LOCKER_TYPES), 'validationSync.choice'), status: yup.number().typeError('validationSync.choice').required('validationSync.choice').oneOf([LOCKER_STATUSES.ACTIVE, LOCKER_STATUSES.MAINTENANCE, LOCKER_STATUSES.INACTIVE], 'validationSync.choice'),
  description: yup.string().trim().max(2000, 'validationSync.max2000'),
  boxGroups: yup.array().of(yup.object({
    count: yup.number().typeError('validationSync.boxes').required('validationSync.boxes').integer('validationSync.boxes').min(1, 'validationSync.boxes').max(200, 'validationSync.boxes').when('$editing', { is: true, then: schema => schema.typeError('lockerGroups.countRange').required('lockerGroups.countRange').integer('lockerGroups.countRange').min(0, 'lockerGroups.countRange').max(200, 'lockerGroups.countRange') }),
    size: yup.number().typeError('validationSync.choice').required('validationSync.choice').oneOf([LOCKER_BOX_SIZES.SMALL, LOCKER_BOX_SIZES.STANDARD, LOCKER_BOX_SIZES.LARGE], 'validationSync.choice')
  })).required('validationSync.boxes').min(1, 'validationSync.boxes').max(3, 'lockerGroups.unique')
    .test('total', 'validationSync.boxes', groups => !groups || groups.reduce((sum, group) => sum + Number(group.count || 0), 0) <= 200 && groups.reduce((sum, group) => sum + Number(group.count || 0), 0) >= 1)
    .test('sizes', 'lockerGroups.unique', groups => !groups || new Set(groups.map(group => Number(group.size))).size === groups.length)
}).test('coordinates', '', function (value) {
  return value.latitude !== 0 || value.longitude !== 0 || this.createError({ path: 'latitude', message: 'validationSync.coordinates' })
})

export const lockerDefaults = locker => ({
  code: locker?.code || '', name: locker?.name || '', address: locker?.address || '', city: locker?.city || '',
  latitude: locker?.latitude ?? '', longitude: locker?.longitude ?? '', lockerType: locker?.lockerType || LOCKER_TYPES.NORMAL,
  status: locker?.status || LOCKER_STATUSES.ACTIVE, description: locker?.description || '', boxGroups: locker?.boxes?.length ? [LOCKER_BOX_SIZES.STANDARD, LOCKER_BOX_SIZES.SMALL, LOCKER_BOX_SIZES.LARGE].map(size => ({ size, count: locker.boxes.filter(box => box.size === size).length })).filter(group => group.count > 0) : [{ count: 10, size: LOCKER_BOX_SIZES.STANDARD }]
})
export const lockerPayload = (values, locker, merchantIds, imageUrls, plan) => {
  const body = Object.fromEntries(['name', 'address', 'city', 'description'].map(key => [key, values[key].trim()]))
  Object.assign(body, { latitude: Number(values.latitude), longitude: Number(values.longitude), lockerType: Number(values.lockerType), imageUrls,
    merchantIds, serviceAreaId: locker?.serviceAreaId || null })
  if (locker) {
    return { ...body, ward: locker.ward || '', district: locker.district || '', id: locker.id, expectedVersion: locker.version, status: Number(values.status), ...(plan ? { boxLayout: plan.boxLayout, expectedBoxLayoutVersion: plan.boxLayoutVersion } : {}) }
  }
  const boxes = []
  for (const group of values.boxGroups) {
    for (let index = 0; index < Number(group.count); index++) {
      boxes.push({ boxNumber: String(boxes.length + 1), size: Number(group.size) })
    }
  }
  return { ...body, boxes }
}
