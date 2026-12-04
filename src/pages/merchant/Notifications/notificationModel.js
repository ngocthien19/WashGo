import { MERCHANT_ROUTES, USER_ROLES, NOTIFICATION_TYPES } from '~/utils/config/constants'
import { notificationTypesFor } from '~/components/notifications/notificationCatalog'

// Types currently published to Merchant accounts by the backend.
export const MERCHANT_NOTIFICATION_TYPES = notificationTypesFor(USER_ROLES.MERCHANT)

export function merchantNotificationHref(item) {
  if ([NOTIFICATION_TYPES.SETTLEMENT_CREATED, NOTIFICATION_TYPES.SETTLEMENT_PAID].includes(item.type)) {
    return MERCHANT_ROUTES.REPORTS
  }
  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(item.linkId || '')) {
    return null
  }
  switch (item.linkType) {
  case 'order':
    return MERCHANT_ROUTES.ORDER_DETAIL.replace(':orderId', item.linkId)
  case 'merchant':
  case 'merchant-profile-request':
    return MERCHANT_ROUTES.PROFILE
  case 'service':
    return `${MERCHANT_ROUTES.SERVICES}?tab=proposals&serviceId=${item.linkId}`
  case 'service-proposal':
    return `${MERCHANT_ROUTES.SERVICES}?tab=proposals`
  default:
    return null
  }
}
