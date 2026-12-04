import { SERVICE_APPROVAL_STATUSES } from '~/utils/config/constants'
import { hasTwoDecimals } from '~/utils/validation/decimal'
import * as yup from 'yup'

export const SERVICE_TAKE = 12
const optionalAmount = () => yup.number().transform((value, original) => original === '' || original == null ? null : value).nullable().typeError('validationSync.price').positive('validationSync.price').max(100000000, 'validationSync.price').test('precision', 'validationSync.price', function () {
  return hasTwoDecimals(this.originalValue)
})
export const proposalSchema = yup.object({
  name: yup.string().trim().required('validationSync.serviceName').max(200, 'validationSync.serviceName'),
  description: yup.string().trim().max(2000, 'validationSync.max2000'),
  unitPrice: optionalAmount().required('validationSync.price'),
  pricePerKg: optionalAmount(),
  pricePerItem: optionalAmount(),
  estimatedDurationHours: yup.number().typeError('validationSync.duration').required('validationSync.duration').integer('validationSync.duration').min(1, 'validationSync.duration').max(8760, 'validationSync.duration'),
  categoryId: yup.string().required('validationSync.choice').matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'validationSync.choice').notOneOf(['00000000-0000-0000-0000-000000000000'], 'validationSync.choice'),
  serviceType: yup.mixed().strip(),
  unit: yup.string().trim().required('validationSync.unit').max(20, 'validationSync.unit'),
  reason: yup.string().trim().max(1000, 'validationSync.max1000')
})
export const serviceSnapshot = (item) => JSON.stringify(['categoryId', 'categoryIsActive', 'effectiveIsActive', 'version', 'canProposeUpdate', 'imageUrls', 'name', 'description', 'unitPrice', 'pricePerKg', 'pricePerItem', 'estimatedDurationHours', 'serviceType', 'unit', 'isActive'].map((key) => item[key]))
export const serviceSortOptions = { name: ['Name', false], nameDesc: ['Name', true], price: ['UnitPrice', false], priceDesc: ['UnitPrice', true], duration: ['EstimatedDurationHours', false], durationDesc: ['EstimatedDurationHours', true], newest: ['CreatedOn', true] }
export const proposalBlockedMessage = (value) => ['PendingProposal', 'MerchantInactive'].includes(value?.proposeBlockedCode) ? `merchant.serviceSync.errors.${value.proposeBlockedCode}` : 'merchant.serviceSync.blocked'
export function readServiceQuery(params) {
  const tab = params.get('tab') === 'proposals' ? 'proposals' : 'catalog'
  const page = Number(params.get('page'))
  return { tab, categoryId: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.get('categoryId') || '') ? params.get('categoryId') : '', page: Number.isSafeInteger(page) && page > 0 ? page : 1, keyword: (params.get('keyword') || '').trim(), sort: tab === 'catalog' && Object.hasOwn(serviceSortOptions, params.get('sort')) ? params.get('sort') : 'name', serviceId: tab === 'proposals' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.get('serviceId') || '') ? params.get('serviceId') : '', type: (tab === 'catalog' ? [] : ['1', '2']).includes(params.get('type')) ? params.get('type') : '', state: (tab === 'catalog' ? ['true', 'false'] : ['1', '2', '3']).includes(params.get('state')) ? params.get('state') : '' }
}
export const serviceFilter = (query) => query.tab === 'catalog' ? { page: query.page, take: SERVICE_TAKE, keyword: query.keyword || undefined, categoryIds: query.categoryId ? [query.categoryId] : undefined, isActive: query.state ? query.state === 'true' : undefined, sortBy: [{ field: serviceSortOptions[query.sort || 'name'][0], isDescending: serviceSortOptions[query.sort || 'name'][1] }] } : { page: query.page, take: SERVICE_TAKE, keyword: query.keyword || undefined, categoryIds: query.categoryId ? [query.categoryId] : undefined, serviceId: query.serviceId || undefined, status: query.state ? Number(query.state) : undefined, requestType: query.type ? Number(query.type) : undefined }
export const approvalClass = (status) => ({ [SERVICE_APPROVAL_STATUSES.PENDING]: 'bg-amber-500/10 text-amber-700 dark:text-amber-300', [SERVICE_APPROVAL_STATUSES.APPROVED]: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', [SERVICE_APPROVAL_STATUSES.REJECTED]: 'bg-red-500/10 text-red-700 dark:text-red-300' })[status] || 'bg-muted text-muted-foreground'
