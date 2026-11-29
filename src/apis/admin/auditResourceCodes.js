import { adminReviewApi } from './adminReviewApi'
import { isId } from '~/pages/admin/Merchants/merchantModel'
import authorizedAxios from '~/utils/http/authorizedAxios'
import { isMaskedOrderCode, isPublicOrderCode } from '~/pages/admin/Audit/auditResourceCode'

const paths = { Order: '/wash-order', WashOrder: '/wash-order', Incident: '/incident', RefundRequest: '/payment/refund-requests' }
const keyOf = row => `${row.resourceType === 'WashOrder' ? 'Order' : row.resourceType}:${String(row.resourceId || '').toLowerCase()}`

// Resolve only public business references, once per resource in this response.
// The original audit payload and scrubbed free text remain unchanged.
export async function resolveAuditCodes(rows, signal) {
  const pending = [...new Map(rows.filter(row => (row.resourceType === 'OrderRating' || Object.hasOwn(paths, row.resourceType)) && isId(row.resourceId) && isMaskedOrderCode(row.resourceCode)).map(row => [keyOf(row), row])).entries()]
  const codes = new Map()
  // Bound lookup concurrency for larger audit pages; cache only this response.
  let next = 0
  await Promise.all(Array.from({ length: Math.min(4, pending.length) }, async () => {
    while (next < pending.length) {
      const [key, row] = pending[next++]
      try {
        let detail
        if (row.resourceType === 'OrderRating') {
          detail = await adminReviewApi.detail(row.resourceId, signal)
        } else {
          const { data } = await authorizedAxios.get(`${paths[row.resourceType]}/${encodeURIComponent(row.resourceId)}`, { signal })
          detail = data?.succeeded === true ? data.data : null
        }
        if (String(detail?.id).toLowerCase() === row.resourceId.toLowerCase() && isPublicOrderCode(detail.orderCode)) {
          codes.set(key, detail.orderCode)
        }
      } catch (error) {
        if (signal?.aborted) {
          throw error
        }
        // A removed or inaccessible resource must not hide the audit itself.
      }
    }
  }))
  return rows.map(row => codes.has(keyOf(row)) && isMaskedOrderCode(row.resourceCode) ? { ...row, displayResourceCode: codes.get(keyOf(row)) } : row)
}
