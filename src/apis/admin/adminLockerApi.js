import { LOCKER_STATUSES } from '~/utils/config/constants'
import { adminWrite, newOperationId, versionGuard, administrativeBatch } from './adminWrite'
import authorizedAxios from '~/utils/http/authorizedAxios'
import { merchantLockerApi } from '~/apis/merchant/merchantLockerApi'
import { isId } from '~/pages/admin/Lockers/lockerModel'
import { validLayoutPlan, savedLayoutMatches } from '~/pages/admin/Lockers/lockerLayout'

const invalid = () => new Error('admin.invalidResponse')
const pick = (value, keys) => Object.fromEntries(keys.filter(key => value[key] !== undefined).map(key => [key, value[key]]))
const valid = item => isId(item?.id) && typeof item.name === 'string' && typeof item.code === 'string' && [LOCKER_STATUSES.ACTIVE, LOCKER_STATUSES.MAINTENANCE, LOCKER_STATUSES.INACTIVE].includes(item.status)
const unwrapWrite = async (method, path, body, validate, guard = {}, action = 'Update', resource = body?.boxId || body?.id || 'new') => {
  const { data } = await adminWrite('Locker', action, resource, method, path, method === 'delete' ? undefined : { ...body, ...guard }, method === 'delete' ? guard : undefined)
  if (data?.succeeded !== true || !validate(data.data)) {
    const error = invalid(); error.uncertain = true; throw error
  }
  return data.data
}
const fields = ['name', 'address', 'ward', 'district', 'city', 'latitude', 'longitude', 'lockerType', 'description', 'imageUrls', 'merchantIds', 'serviceAreaId']
export const adminLockerApi = {
  eligibleMerchants: async (filter, signal) => {
    const rows = [], take = 100
    let page = 1, total = Infinity
    while (rows.length < total) {
      const { data } = await authorizedAxios.get('/locker/eligible-merchants', { params: { ...filter, includeIneligible: false, page, take }, signal })
      if (data?.succeeded !== true || !Array.isArray(data.list) || !Number.isInteger(data.total) || data.total < 0 || data.list.some(row => !isId(row.merchantId) || typeof row.eligible !== 'boolean') || !data.list.length && rows.length < data.total) {
        throw invalid()
      }
      rows.push(...data.list); total = data.total; page++
    }
    return rows
  },
  coverageIssues: async (page, signal) => {
    const { data } = await authorizedAxios.get('/locker/coverage-issues', { params: { page, take: 20 }, signal })
    if (data?.succeeded !== true || !Array.isArray(data.list) || !Number.isInteger(data.total) || data.total < 0 || data.list.some(row => !isId(row.lockerId) || !isId(row.merchantId))) {
      throw invalid()
    }
    return { ...data, currentPage: page, totalPages: Math.ceil(data.total / 20) }
  },
  summary: merchantLockerApi.summary,
  detail: merchantLockerApi.detail,
  history: merchantLockerApi.history,
  list: async (filter, signal) => {
    const { data } = await authorizedAxios.post('/locker/filter', pick(filter, ['keyword', 'status', 'city', 'merchantId', 'page', 'take', 'sortBy']), { signal })
    if (data?.succeeded !== true || !Array.isArray(data.list) || !data.list.every(valid) || !Number.isInteger(data.total) || data.total < 0) {
      throw invalid()
    }
    return { ...data, currentPage: filter.page, totalPages: Math.ceil(data.total / filter.take) }
  },
  cities: async signal => {
    const { data } = await authorizedAxios.post('/locker/column-distinct-values', { page: 1, take: 100 }, { params: { field: 'City' }, signal })
    if (data?.succeeded !== true || !Array.isArray(data.data) || data.data.some(item => typeof item.value !== 'string')) {
      throw invalid()
    }
    return [...new Set(data.data.map(item => item.value).filter(value => value.trim()))].sort((a, b) => a.localeCompare(b, 'vi'))
  },
  merchants: async signal => {
    const rows = [], take = 50
    let page = 1, total = Infinity
    while (rows.length < total) {
      const { data } = await authorizedAxios.get('/admin/lookups/merchants', { params: { page, take }, signal })
      if (data?.succeeded !== true || !Array.isArray(data.list) || !Number.isInteger(data.total) || data.list.some(row => !isId(row.id) || typeof row.name !== 'string') || !data.list.length && rows.length < data.total) {
        throw invalid()
      }
      rows.push(...data.list); total = data.total; page++
    }
    return rows
  },
  create: body => unwrapWrite('post', '/locker', pick(body, [...fields, 'code', 'boxes', 'boxCount', 'defaultBoxSize']), valid, { operationId: newOperationId() }, 'Create'),
  planLayout: async (id, groups) => {
    const { data } = await authorizedAxios.post(`/locker/${encodeURIComponent(id)}/box-layout/plan`, { groups })
    if (data?.succeeded !== true || !validLayoutPlan(data.data, groups)) {
      throw invalid()
    }
    return data.data
  },
  update: body => unwrapWrite('put', '/locker', pick(body, [...fields, 'id', 'status', 'boxLayout', 'expectedBoxLayoutVersion']), item => valid(item) && item.id === body.id && item.status === body.status && savedLayoutMatches(item, body.boxLayout), versionGuard(body.expectedVersion)),
  batch: body => administrativeBatch('Locker', '/locker/batch', body),
  remove: (id, version) => unwrapWrite('delete', `/locker/${encodeURIComponent(id)}`, null, value => value === true, versionGuard(version), 'Delete', id),
  boxStatus: body => unwrapWrite('put', '/locker/box-status', pick(body, ['lockerId', 'boxId', 'newStatus', 'expectedBoxStatus']), value => value === true, versionGuard(body.expectedVersion), 'BoxStatus')
}
