import { DISCOUNT_TYPES } from '~/utils/config/constants'
import { hasTwoDecimals } from '~/utils/validation/decimal'
import * as yup from 'yup'
import { dateRangeFilter, validRange, validDay } from '~/utils/format/dateRange'
import { formatDateTime } from '~/utils/format/formats'

export const TAKE = 12
export const formatPromotionTime = value => formatDateTime(value, 'Asia/Ho_Chi_Minh')
export const fields = ['code', 'description', 'discountType', 'discountValue', 'minOrderAmount', 'maxDiscountAmount', 'startAt', 'endAt', 'usageLimit', 'usageLimitPerCustomer', 'isActive']
export const snapshot = value => JSON.stringify(['canChangeCode', 'version', 'id', ...fields, 'usedCount'].map(key => value[key] ?? null))
export const unknownWrite = error => Boolean(error.uncertain || !error.response || error.response.status >= 500 || error.response.status === 408)
export const localTime = value => value && Number.isFinite(Date.parse(value)) ? new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16) : ''
const utcTime = value => new Date(`${value}:00+07:00`).toISOString()
const nullable = schema => schema.transform((value, original) => original === '' || original == null ? null : value).nullable()
const money = () => yup.number().typeError('validationSync.money').min(0, 'validationSync.money').max(Math.floor(Number.MAX_SAFE_INTEGER / 100), 'validationSync.money').test('precision', 'validationSync.money', function () {
  return hasTwoDecimals(this.originalValue)
})
export const promotionSchema = yup.object({
  code: yup.string().trim().uppercase().matches(/^[A-Z0-9_-]{3,50}$/, 'validationSync.promotionCode').required('validationSync.promotionCode'),
  description: yup.string().max(500, 'validationSync.max500'),
  discountType: yup.number().typeError('validationSync.choice').oneOf([DISCOUNT_TYPES.PERCENTAGE, DISCOUNT_TYPES.FIXED_AMOUNT], 'validationSync.choice').required('validationSync.choice'),
  discountValue: money().moreThan(0, 'validationSync.positiveMoney').required('validationSync.required').when('discountType', { is: 1, then: schema => schema.max(100, 'validationSync.discount') }),
  minOrderAmount: money().required('validationSync.required'),
  maxDiscountAmount: nullable(money().moreThan(0, 'validationSync.positiveMoney')),
  startAt: yup.string().required('validationSync.date').test('date', 'validationSync.date', value => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value || '') && validDay(value.slice(0, 10)) && Number.isFinite(Date.parse(`${value}:00+07:00`))),
  endAt: yup.string().required('validationSync.date').test('range', 'validationSync.promotionDates', function (value) {
    return validDay((value || '').slice(0, 10)) && Number.isFinite(Date.parse(`${value}:00+07:00`)) && value > this.parent.startAt
  }),
  usageLimit: nullable(yup.number().typeError('validationSync.usage').integer('validationSync.usage').min(1, 'validationSync.usage').max(2147483647, 'validationSync.usage')),
  usageLimitPerCustomer: nullable(yup.number().typeError('validationSync.usage').integer('validationSync.usage').min(1, 'validationSync.usage').max(2147483647, 'validationSync.usage')).test('limit', 'validationSync.customerUsage', function (value) {
    return value == null || this.parent.usageLimit == null || value <= this.parent.usageLimit
  }),
  isActive: yup.boolean().required()
})
export const defaults = value => ({ code: value?.code || '', description: value?.description || '', discountType: value?.discountType || DISCOUNT_TYPES.PERCENTAGE, discountValue: value?.discountValue ?? '', minOrderAmount: value?.minOrderAmount ?? 0, maxDiscountAmount: value?.maxDiscountAmount ?? '', startAt: localTime(value?.startAt), endAt: localTime(value?.endAt), usageLimit: value?.usageLimit ?? '', usageLimitPerCustomer: value?.usageLimitPerCustomer ?? '', isActive: value?.isActive ?? true })
export const payload = (values, current) => ({
  ...(current ? { id: current.id, expectedVersion: current.version } : {}), code: values.code.trim().toUpperCase(), description: values.description?.trim() || null,
  discountType: Number(values.discountType), discountValue: Number(values.discountValue), minOrderAmount: Number(values.minOrderAmount),
  ...Object.fromEntries(['maxDiscountAmount', 'usageLimit', 'usageLimitPerCustomer'].map(key => [key, values[key] === '' || values[key] == null ? null : Number(values[key])])),
  ...Object.fromEntries(['startAt', 'endAt'].map(key => [key, current && values[key] === localTime(current[key]) ? current[key] : utcTime(values[key])])),
  isActive: current ? current.isActive : values.isActive
})
export const readQuery = params => {
  const from = params.get('from') || '', to = params.get('to') || ''
  return { keyword: (params.get('keyword') || '').slice(0, 500), status: ['0', '1', '2', '3', '4'].includes(params.get('status')) ? params.get('status') : '', type: ['1', '2'].includes(params.get('type')) ? params.get('type') : '', page: /^\d{1,6}$/.test(params.get('page') || '') ? Math.max(1, Number(params.get('page'))) : 1, from: validRange(from, to) ? from : '', to: validRange(from, to) ? to : '' }
}
export const filter = query => ({ keyword: query.keyword || undefined, status: query.status === '' ? undefined : Number(query.status), discountType: query.type ? Number(query.type) : undefined, page: query.page, take: TAKE, ...dateRangeFilter(query) })
export const writeQuery = query => Object.fromEntries(Object.entries(query).filter(([key, value]) => value !== '' && !(key === 'page' && value === 1)))
export const statusClass = status => ['bg-slate-500/10 text-slate-700 dark:text-slate-300', 'bg-blue-500/10 text-blue-700 dark:text-blue-300', 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', 'bg-red-500/10 text-red-700 dark:text-red-300', 'bg-amber-500/10 text-amber-700 dark:text-amber-300'][status]
