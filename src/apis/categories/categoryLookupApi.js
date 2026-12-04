import { USER_ROLES } from '~/utils/config/constants'
import authorizedAxios from '~/utils/http/authorizedAxios'

const paths = { [USER_ROLES.ADMIN]: '/admin/lookups/service-categories', [USER_ROLES.MERCHANT]: '/merchant/service-categories', [USER_ROLES.CUSTOMER]: '/customer/service-categories' }
export async function categoryLookup(role = USER_ROLES.CUSTOMER, signal, includeInactive = false) {
  const result = []
  let page = 1, pages = 1
  while (page <= pages) {
    const { data } = await authorizedAxios.get(paths[role] || paths[USER_ROLES.CUSTOMER], { params: { page, take: 100, ...(role === USER_ROLES.ADMIN ? { includeInactive } : {}) }, signal })
    if (data?.succeeded !== true || !Array.isArray(data.list) || !Number.isInteger(data.totalPages) || data.totalPages < 0 || data.list.some(item => !item.id || typeof item.name !== 'string' || typeof item.isActive !== 'boolean')) {
      throw new Error('categories.invalidResponse')
    }
    result.push(...data.list)
    pages = data.totalPages
    page++
  }
  return result
}
