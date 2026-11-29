export const isMaskedOrderCode = code => /^WG[A-Z0-9-]*\[number\][A-Z0-9-]*$/i.test(code || '')
export const isPublicOrderCode = code => /^WG[A-Z0-9-]+$/i.test(code || '')

export function auditResourceCode(row, context) {
  const scoped = context?.resourceId && context.resourceType === row.resourceType && context.resourceId.toLowerCase() === String(row.resourceId).toLowerCase()
  // Restore only this resource's public business code from its authoritative detail.
  // Never unmask free-text reasons, other resources, or scrubbed JSON values.
  if (scoped && isPublicOrderCode(context.resourceCode) && isMaskedOrderCode(row.resourceCode)) {
    return context.resourceCode
  }
  if (isPublicOrderCode(row.displayResourceCode)) {
    return row.displayResourceCode
  }
  return isMaskedOrderCode(row.resourceCode) ? '—' : row.resourceCode || row.resourceType
}
