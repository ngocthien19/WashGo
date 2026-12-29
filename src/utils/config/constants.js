export const CHATBOT_CONFIG = {
  ENDPOINT: '/customer/chatbot/conversations',
  CONVERSATION_TAKE: 20,
  MESSAGE_TAKE: 30,
  MAX_MESSAGE_LENGTH: 2000,
  TIMEOUT_MS: 65000,
  PROCESSING: 1,
  COMPLETED: 2,
  FAILED: 3
}

export const CUSTOMER_REVIEWS = { ENDPOINT: '/customer/reviews', TAKE: 10, HOME_TAKE: 15, MAX_TAKE: 20, MAX_IMAGE_BYTES: 5 * 1024 * 1024 }

export const AUTH_ROUTES = {
  ROOT: '/',
  LOGIN: '/login',
  REGISTER: '/register',
  FORGOT_PASSWORD: '/forgot-password',
  VERIFY_OTP: '/verify-otp',
  RESET_PASSWORD: '/reset-password',
  ACCOUNT: '/account'
}

export const USER_ROLES = {
  CUSTOMER: 'Customer',
  ADMIN: 'Admin',
  MERCHANT: 'Merchant',
  SHIPPER: 'Shipper'
}

export const ROLE_HOME_ROUTES = {
  [USER_ROLES.CUSTOMER]: '/',
  [USER_ROLES.ADMIN]: '/admin',
  [USER_ROLES.MERCHANT]: '/merchant',
  [USER_ROLES.SHIPPER]: '/shipper'
}

export const CUSTOMER_ROUTES = {
  HOME: ROLE_HOME_ROUTES[USER_ROLES.CUSTOMER],
  SERVICES: '/services',
  LOCKERS: '/lockers',
  CREATE_ORDER: '/orders/new',
  ORDERS: '/orders',
  ORDER_DETAIL: '/orders/:orderId',
  ORDER_RECEIPT: '/orders/:orderId/receipt',
  PAYMENT: '/orders/:orderId/payment',
  PAYMENT_RETURN: '/payment/return',
  PAYMENT_SUCCESS: '/payment/success',
  PAYMENT_FAILED: '/payment/failed',
  PAYMENT_CANCELLED: '/payment/cancelled',
  PROFILE: '/profile',
  COMPLAINTS: '/complaints',
  NOTIFICATIONS: '/notifications',
  COMPLAINT_DETAIL: '/complaints/:incidentId'
}

export const MERCHANT_ROUTES = { HOME: '/merchant', STORAGE: '/merchant/storage', ORDERS: '/merchant/orders', ORDER_DETAIL: '/merchant/orders/:orderId', SHIPPERS: '/merchant/shippers', LOCKERS: '/merchant/lockers', SERVICES: '/merchant/services', REPORTS: '/merchant/reports', PROFILE: '/merchant/profile', NOTIFICATIONS: '/merchant/notifications' }
export const SHIPPER_ROUTES = { HOME: '/shipper', PROFILE: '/shipper/profile', NOTIFICATIONS: '/shipper/notifications', HISTORY: '/shipper/history', TASKS: '/shipper/tasks', TASK_DETAIL: '/shipper/tasks/:orderId' }
export const ADMIN_ROUTES = { ACCOUNTS: '/admin/accounts', HOME: '/admin', STORAGE: '/admin/storage', PROFILE: '/admin/profile', NOTIFICATIONS: '/admin/notifications', MERCHANTS: '/admin/merchants', ORDERS: '/admin/orders', LOCKERS: '/admin/lockers', SERVICES: '/admin/services', CATEGORIES: '/admin/categories', PROMOTIONS: '/admin/promotions', REVIEWS: '/admin/reviews', COMPLAINTS: '/admin/complaints', FINANCE: '/admin/finance', SETTINGS: '/admin/settings' }
export const MERCHANT_API = { PROFILE: '/merchant-profile', ORDERS: '/wash-order/filter', SETTLEMENTS: '/finance/settlements/filter' }

export const CUSTOMER_NAVIGATION = [
  { label: 'common.home', href: CUSTOMER_ROUTES.HOME },
  { label: 'common.createAnOrder', href: CUSTOMER_ROUTES.CREATE_ORDER },
  { label: 'common.myOrders', href: CUSTOMER_ROUTES.ORDERS },
  { label: 'common.services', href: CUSTOMER_ROUTES.SERVICES },
  { label: 'common.lockers', href: CUSTOMER_ROUTES.LOCKERS }
]

export const CUSTOMER_API_ENDPOINTS = {
  ORDERS: '/wash-order',
  ORDER_QUOTE: '/wash-order/apply-voucher',
  MY_ORDERS: '/wash-order/mine',
  PAYMENT: '/payment/create-url',
  PROFILE: '/customer/me',
  SERVICES: '/customer/services',
  SERVICE_FILTER: '/customer/services/filter',
  LOCKERS: '/customer/lockers'
}

export const ORDER_LIMITS = { MAX_SERVICES: 30, MAX_QUANTITY: 1000, NOTE_MAX: 500, CODE_MAX: 50 }
export const RATING_CONFIG = {
  ENDPOINT: '/rating', MAX_STARS: 5, COMMENT_MAX: 1000, MAX_IMAGES: 5,
  CRITERIA: ['qualityStars', 'speedStars', 'attitudeStars', 'packagingStars']
}
export const INCIDENT_CONFIG = { ENDPOINT: '/incident', PAGE_SIZE: 6, DESCRIPTION_MAX: 2000, REPORT_WINDOW_DAYS: 3, MAX_IMAGES: 5, MAX_ITEM_VALUE: 100000000 }
export const NOTIFICATION_CONFIG = { ENDPOINT: '/notification', HUB: '/hubs/notifications', EVENT: 'notification', PAGE_SIZE: 10, RETRY_MS: 30000, TOAST_HISTORY_LIMIT: 200 }
export const INCIDENT_TYPE_CODES = { DAMAGED: 1, LOST: 2, OTHER: 3 }
export const INCIDENT_TYPES = Object.values(INCIDENT_TYPE_CODES)
export const INCIDENT_SEVERITY_CODES = { LIGHT: 1, MEDIUM: 2, SEVERE: 3 }
export const INCIDENT_SEVERITIES = Object.values(INCIDENT_SEVERITY_CODES)
export const INCIDENT_STATUS_COLORS = { 1: 'amber', 2: 'emerald', 3: 'red', 4: 'slate' }
export const ORDER_PAYMENT_METHODS = { CASH: 1, VNPAY: 2, MOMO: 3 }
export const PAYMENT_METHOD_UNAVAILABLE = { [ORDER_PAYMENT_METHODS.MOMO]: 'paymentLimits.momoUnavailable' }
export const ORDER_STATUSES = {
  PENDING: 1, DEPOSITED: 2, COLLECTED: 3, WASHING: 4, DRYING: 5, IRONING: 6, FOLDING: 7,
  AWAITING_PAYMENT: 8, PAID: 9, READY_TO_RETURN: 10, RETURNED: 11, COMPLETED: 12, MOVED_TO_STORAGE: 13, TRANSFERRING_TO_STORAGE: 14, RETURNING_FROM_STORAGE: 15, MERCHANT_ASSIGNED: 16, COLLECTION_SHIPPER_ASSIGNED: 17, READY_FOR_RETURN_DISPATCH: 18, RETURN_SHIPPER_ASSIGNED: 19, CANCELLED: 99
}
export const MERCHANT_DASHBOARD = { RECENT_TAKE: 5, SETTLEMENT_TAKE: 4, STATUSES: Object.values(ORDER_STATUSES) }
export const ORDER_STATUS_OPTIONS = [
  ['PENDING', 'slate'], ['DEPOSITED', 'sky'], ['MERCHANT_ASSIGNED', 'indigo'], ['COLLECTION_SHIPPER_ASSIGNED', 'yellow'], ['COLLECTED', 'cyan'], ['WASHING', 'blue'],
  ['DRYING', 'orange'], ['IRONING', 'violet'], ['FOLDING', 'fuchsia'], ['AWAITING_PAYMENT', 'amber'],
  ['PAID', 'teal'], ['READY_FOR_RETURN_DISPATCH', 'lime'], ['RETURN_SHIPPER_ASSIGNED', 'purple'], ['READY_TO_RETURN', 'green'], ['RETURNED', 'stone'], ['COMPLETED', 'emerald'],
  ['MOVED_TO_STORAGE', 'teal'], ['TRANSFERRING_TO_STORAGE', 'pink'], ['RETURNING_FROM_STORAGE', 'zinc'], ['CANCELLED', 'red']
].map(([name, color]) => ({ value: String(ORDER_STATUSES[name]), label: `customer.orders.status.${name}`, color }))
export const ORDER_STATUS_COLORS = {
  indigo: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
  yellow: 'bg-yellow-500/10 text-yellow-700 dark:text-yellow-300',
  orange: 'bg-orange-500/10 text-orange-700 dark:text-orange-300',
  fuchsia: 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300',
  lime: 'bg-lime-500/10 text-lime-700 dark:text-lime-300',
  purple: 'bg-purple-500/10 text-purple-700 dark:text-purple-300',
  green: 'bg-green-500/10 text-green-700 dark:text-green-300',
  stone: 'bg-stone-500/10 text-stone-700 dark:text-stone-300',
  rose: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  pink: 'bg-pink-500/10 text-pink-700 dark:text-pink-300',
  zinc: 'bg-zinc-500/10 text-zinc-700 dark:text-zinc-300',
  slate: 'bg-slate-500/10 text-slate-700 dark:text-slate-300',
  sky: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
  cyan: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
  blue: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
  amber: 'bg-amber-500/10 text-amber-800 dark:text-amber-300',
  emerald: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  violet: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
  teal: 'bg-teal-500/10 text-teal-700 dark:text-teal-300',
  red: 'bg-red-500/10 text-red-700 dark:text-red-300'
}
export const ORDER_WORKFLOW = ORDER_STATUS_OPTIONS.filter((option) => ![ORDER_STATUSES.MOVED_TO_STORAGE, ORDER_STATUSES.TRANSFERRING_TO_STORAGE, ORDER_STATUSES.RETURNING_FROM_STORAGE, ORDER_STATUSES.CANCELLED].includes(Number(option.value)))
export const ORDER_STATUS_BORDER_COLORS = {
  indigo: 'border-indigo-700 dark:border-indigo-300',
  yellow: 'border-yellow-700 dark:border-yellow-300',
  orange: 'border-orange-700 dark:border-orange-300',
  fuchsia: 'border-fuchsia-700 dark:border-fuchsia-300',
  lime: 'border-lime-700 dark:border-lime-300',
  purple: 'border-purple-700 dark:border-purple-300',
  green: 'border-green-700 dark:border-green-300',
  stone: 'border-stone-700 dark:border-stone-300',
  rose: 'border-rose-700 dark:border-rose-300',
  pink: 'border-pink-700 dark:border-pink-300',
  zinc: 'border-zinc-700 dark:border-zinc-300',
  slate: 'border-slate-700 dark:border-slate-300',
  sky: 'border-sky-700 dark:border-sky-300',
  cyan: 'border-cyan-700 dark:border-cyan-300',
  blue: 'border-blue-700 dark:border-blue-300',
  amber: 'border-amber-800 dark:border-amber-300',
  emerald: 'border-emerald-700 dark:border-emerald-300',
  violet: 'border-violet-700 dark:border-violet-300',
  teal: 'border-teal-700 dark:border-teal-300',
  red: 'border-red-700 dark:border-red-300'
}
export const QR_SCAN = { MAX_BYTES: 5 * 1024 * 1024, MAX_PIXELS: 16000000, MIME_TYPES: ['image/png', 'image/jpeg', 'image/webp'] }
export const ORDER_LIST = { PAGE_SIZE: 6, REASON_MAX: 500 }
export const ORDER_SORT_OPTIONS = [
  { value: 'newest', label: 'customer.orders.newest', sortBy: [{ field: 'CreatedOn', isDescending: true }] },
  { value: 'oldest', label: 'customer.orders.oldest', sortBy: [{ field: 'CreatedOn', isDescending: false }] }
]
export const PAYMENT_STATUSES = { UNPAID: 1, PAID: 2, REFUNDED: 3 }

// Separate BE enums: equal numeric values do not imply equal business states.
export const PAYMENT_TRANSACTION_STATUSES = { PENDING: 1, SUCCEEDED: 2, FAILED: 3, REFUNDED: 4, REQUIRES_REVIEW: 5 }
export const PAYMENT_SESSION_STATES = { LEGACY: 0, CREATING: 1, READY: 2, UNKNOWN: 3, CLOSED: 4 }
// Customer outcome DTO uses strings, independently of transaction/session enums.
export const PAYMENT_OUTCOME_STATUSES = { NOT_STARTED: 'NotStarted', PENDING: 'Pending', SUCCEEDED: 'Succeeded', FAILED: 'Failed', CANCELLED: 'Cancelled', REQUIRES_REVIEW: 'RequiresReview', REFUNDED: 'Refunded' }
export const PAYMENT_PURPOSES = { ORDER: 1, OVERDUE_STORAGE_FEE: 2, CANCELLATION_FEE: 3, COMBINED: 4 }
export const REFUND_REQUEST_STATUSES = { PENDING: 1, APPROVED: 2, REJECTED: 3, REFUNDED: 4 }
export const SETTLEMENT_STATUSES = { PENDING: 1, PAID: 2, CARRY_FORWARD: 3, NO_PAYOUT: 4 }
export const COMPENSATION_STATUSES = { NONE: 0, PENDING: 1, PAID: 2 }
export const INCIDENT_STATUSES = { PENDING: 1, RESOLVED: 2, REJECTED: 3, WITHDRAWN: 4 }
export const SERVICE_APPROVAL_STATUSES = { PENDING: 1, APPROVED: 2, REJECTED: 3 }
export const SERVICE_CHANGE_TYPES = { CREATE: 1, UPDATE: 2, DELETE: 3 }
export const CANCELLED_GOODS_STATUSES = { NONE: 0, AT_DEPOSIT_LOCKER: 1, AT_MERCHANT: 2, AT_RETURN_LOCKER: 3, RETURNED_TO_CUSTOMER: 4 }
export const DELIVERY_TASK_TYPES = { COLLECT: 1, RETURN: 2, STORAGE_TRANSFER: 3, STORAGE_RETURN: 4 }
export const DELIVERY_TASK_STATUSES = { ASSIGNED: 1, COMPLETED: 2, REASSIGNED: 3, CANCELLED: 4 }
export const SHIPPER_STATUSES = { AVAILABLE: 1, BUSY: 2, OFFLINE: 3 }
export const VEHICLE_TYPES = { MOTORBIKE: 1, CAR: 2, BICYCLE: 3 }
export const LOCKER_BOX_STATUSES = { AVAILABLE: 1, OCCUPIED: 2, RESERVED: 3, MAINTENANCE: 4 }
export const LOCKER_BOX_SIZES = { SMALL: 1, STANDARD: 2, LARGE: 3 }
export const LOCKER_STATUSES = { ACTIVE: 1, MAINTENANCE: 2, INACTIVE: 3 }
export const MERCHANT_STATUSES = { ACTIVE: 1, INACTIVE: 2, SUSPENDED: 3 }
export const PROMOTION_STATUSES = { INACTIVE: 0, UPCOMING: 1, ACTIVE: 2, EXPIRED: 3, EXHAUSTED: 4 }
export const DISCOUNT_TYPES = { PERCENTAGE: 1, FIXED_AMOUNT: 2 }
export const STORAGE_CYCLE_STATES = { AWAITING_COLLECTION: 1, INBOUND_TRANSIT: 2, STORED: 3, OUTBOUND_TRANSIT: 4, CLOSED: 5, CANCELLED: 6 }
export const PAYMENT_OPTIONS = [
  { value: ORDER_PAYMENT_METHODS.CASH, label: 'customer.order.cash' },
  { value: ORDER_PAYMENT_METHODS.VNPAY, label: 'VNPAY' },
  { value: ORDER_PAYMENT_METHODS.MOMO, label: 'MoMo' }
]
export const ORDER_PANEL_HEADER_STYLES = 'flex items-center gap-3 border-b border-border/60 bg-primary/5 p-5'

// Order choices use a pale light surface and a subdued dark surface.
export const ORDER_CHOICE_STYLES = 'transition-[border-color,box-shadow] duration-200 motion-reduce:transition-none [&&:hover]:bg-card [&&:hover]:text-foreground [&&:hover]:border-primary/40 hover:shadow-md hover:shadow-primary/5 data-[selected=true]:outline-2 data-[selected=true]:outline-solid data-[selected=true]:outline-primary data-[selected=true]:outline-offset-2 aria-pressed:outline-2 aria-pressed:outline-solid aria-pressed:outline-primary aria-pressed:outline-offset-2'

export const IMAGE_UPLOAD = {
  ENDPOINT: '/files/images',
  MAX_BYTES: 5 * 1024 * 1024,
  MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp']
}

export const PROFILE_LIMITS = { ADDRESS_MAX: 500, AREA_MAX: 100, PHONE_DISPLAY_MAX: 30 }

export const ADDRESS_MAP = {
  GEOAPIFY_API_KEY: import.meta.env.VITE_GEOAPIFY_API_KEY?.trim() || '',
  GEOAPIFY_REVERSE_URL: 'https://api.geoapify.com/v1/geocode/reverse',
  REVERSE_URL: import.meta.env.VITE_REVERSE_GEOCODING_URL || 'https://photon.komoot.io/reverse',
  DEFAULT_CENTER: { latitude: 10.7769, longitude: 106.7009 },
  INITIAL_ZOOM: 13,
  REVERSE_RADIUS_KM: 0.1,
  DEBOUNCE_MS: 450,
  REQUEST_INTERVAL_MS: 1000,
  REQUEST_TIMEOUT_MS: 10000,
  CACHE_LIMIT: 80,
  COORDINATE_PRECISION: 5
}

export const LOCKER_MAP = {
  TILE_URL: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
  ATTRIBUTION: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  ZOOM: 15,
  MAX_ZOOM: 18,
  ACTIVE_COLOR: '#2563eb',
  USER_COLOR: '#0891b2',
  TILE_TIMEOUT_MS: 12000,
  LOCATION_TIMEOUT_MS: 10000,
  LOCATION_MAX_AGE_MS: 60000
}

export const EARTH_RADIUS_KM = 6371

export const LOCKER_SLOT_SIZES = { 1: 'common.small', 2: 'common.standard', 3: 'common.large' }

export const SERVICE_TYPES = [
  { value: '', label: 'common.all' },
  { value: '1', label: 'common.standardWash' },
  { value: '2', label: 'common.dryCleaning' },
  { value: '3', label: 'common.ironing' },
  { value: '4', label: 'common.blanketWash' },
  { value: '5', label: 'common.shoeCleaning' }
]

export const SEARCH_SUGGESTIONS = { MIN_QUERY_LENGTH: 1, DEBOUNCE_MS: 300, PAGE_SIZE: 50 }

export const CUSTOMER_CATALOG = {
  PAGE_SIZE: 6,
  FEATURED_LIMIT: 3,
  INITIAL_PAGE: 1
}

export const SERVICE_SORT_OPTIONS = [
  { value: 'name-asc', label: 'customer.nameAZ', sortBy: [{ field: 'Name', isDescending: false }, { field: 'UnitPrice', isDescending: false }] },
  { value: 'name-desc', label: 'customer.serviceCatalog.nameZA', sortBy: [{ field: 'Name', isDescending: true }, { field: 'UnitPrice', isDescending: false }] },
  { value: 'price-asc', label: 'customer.serviceCatalog.priceLowHigh', sortBy: [{ field: 'UnitPrice', isDescending: false }, { field: 'Name', isDescending: false }] },
  { value: 'price-desc', label: 'customer.serviceCatalog.priceHighLow', sortBy: [{ field: 'UnitPrice', isDescending: true }, { field: 'Name', isDescending: false }] }
]

// Inclusive API bounds; UnitPrice is stored with two decimal places in the backend.
export const SERVICE_PRICE_RANGES = [
  { value: '', label: 'common.all', minPrice: '', maxPrice: '' },
  { value: 'under-30000', label: 'customer.serviceCatalog.under30000', minPrice: '', maxPrice: '29999.99' },
  { value: '30000-50000', label: 'customer.serviceCatalog.from30000To50000', minPrice: '30000', maxPrice: '50000' },
  { value: '50000-100000', label: 'customer.serviceCatalog.from50000To100000', minPrice: '50000', maxPrice: '100000' },
  { value: 'over-100000', label: 'customer.serviceCatalog.over100000', minPrice: '100000.01', maxPrice: '' }
]

export const LOCKER_AREA_PAGE_SIZE = 100

export const UI_MOTION = {
  MODAL_DURATION: 0.15,
  DURATION: 0.35,
  STAGGER: 0.06,
  EASE: [0.22, 1, 0.36, 1],
  TOOLTIP_DELAY_MS: 0
}

export const HERO_MOTION = {
  OFFSET: 48,
  DURATION: 0.6
}

// Display placeholders from the reference; replace when official content is available.
export const CUSTOMER_FOOTER = {
  SERVICES: [
    { label: 'common.everydayWashDry', serviceType: '1' },
    { label: 'common.premiumDryCleaning', serviceType: '2' },
    { label: 'common.professionalIroning', serviceType: '3' },
    { label: 'common.businessPackages', serviceType: '' }
  ],
  SUPPORT: ['common.privacyPolicy', 'common.termsOfService', 'common.frequentlyAskedQuestions'],
  PHONE: '1900 123 456',
  EMAIL: 'support@washgo.vn',
  ADDRESS: 'common.contactAddress'
}

export const OTP_PURPOSE = {
  REGISTER: 1,
  FORGOT_PASSWORD: 2
}

export const AUTH_LIMITS = {
  EMAIL_MAX: 100,
  NAME_MIN: 2,
  NAME_MAX: 100,
  PHONE_MIN: 10,
  PHONE_MAX: 10,
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 128
}

export const OTP_CONFIG = {
  CODE_LENGTH: 6,
  VALIDITY_MS: 5 * 60 * 1000,
  RESEND_DELAY_MS: 60 * 1000
}

export const API_TIMEOUT_MS = 30 * 1000

export const UI_TRANSITIONS = {
  BUTTON: 'transition-[color,background-color,border-color,box-shadow,opacity,translate,text-decoration-color] delay-0 duration-200 ease-in-out motion-reduce:transition-none',
  LINK: 'transition-[color,text-decoration-color] delay-0 duration-200 ease-in-out motion-reduce:transition-none',
  INPUT: 'transition-[color,background-color,border-color,box-shadow] delay-0 duration-200 ease-in-out motion-reduce:transition-none',
  OPACITY: 'transition-opacity delay-0 duration-200 ease-in-out motion-reduce:transition-none',
  ICON: 'transition-transform delay-0 duration-150 ease-out motion-reduce:transition-none'
}

export const TEXT_LINK_STYLES = `underline decoration-transparent underline-offset-4 hover:decoration-current focus-visible:decoration-current ${UI_TRANSITIONS.LINK}`

export const CHOICE_ITEM_STYLES = 'data-[selected]:bg-primary/10 data-[selected]:font-normal data-[selected]:text-primary data-[selected]:data-highlighted:bg-primary/15 aria-[current=true]:bg-primary/10 aria-[current=true]:font-normal aria-[current=true]:text-primary aria-[current=true]:data-highlighted:bg-primary/15'

export const AUTH_API_ENDPOINTS = {
  LOGIN: '/auth/login',
  GOOGLE_LOGIN: '/auth/google',
  GOOGLE_ADMIN_LOGIN: '/auth/google/admin',
  SEND_OTP: '/auth/send-otp',
  VERIFY_OTP: '/auth/verify-otp',
  REGISTER: '/auth/register',
  RESET_PASSWORD: '/auth/reset-password',
  REFRESH_TOKEN: '/auth/refresh-token',
  ME: '/auth/me',
  LOGOUT: '/auth/logout'
}

// Backend response used to select the Google back-office endpoint.
export const GOOGLE_ADMIN_PORTAL_MESSAGE = 'Vui lòng dùng cổng quản trị.'

export const THEME_MODES = {
  LIGHT: 'light',
  DARK: 'dark',
  SYSTEM: 'system'
}

export const DARK_MODE_MEDIA_QUERY = '(prefers-color-scheme: dark)'

export const DEFAULT_LANGUAGE = 'vi'
export const LANGUAGE_OPTIONS = [
  { value: 'vi', label: 'Tiếng Việt', locale: 'vi-VN' },
  { value: 'en', label: 'English', locale: 'en-US' }
]

export const PASSWORD_REQUIREMENTS_HINT = 'common.charactersWithUppercaseAndLowercaseLettersAndNumbers'

export const GOOGLE_SIGN_IN = {
  CLIENT_ID: import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '',
  SCRIPT_URL: 'https://accounts.google.com/gsi/client',
  LOAD_TIMEOUT_MS: 15000,
  BUTTON_MAX_WIDTH: 400
}

export const NEARBY_LOCKERS = { TAKE: 3, DEFAULT_RADIUS_KM: 3, RADII_KM: [3, 5, 10] }
export const PAYMENT_RETURN_POLL = { INTERVAL_MS: 3000, MAX_READS: 12, MIN_DELAY_SECONDS: 2, MAX_DELAY_SECONDS: 120 }
// The server releases an expired VNPay session at most 15 minutes after its deadline.
export const EXPIRED_SESSION_CHECK = {
  REASONS: ['PaymentExpiredRequiresVerification', 'PaymentVerificationRequired'],
  ACTIVE_STATES: ['Queued', 'Verifying'],
  MIN_DELAY_SECONDS: 3, MAX_DELAY_SECONDS: 15, MAX_READS: 80
}

export const CREDENTIAL_DELIVERY_STATUSES = { UNKNOWN: 0, SENT: 1, FAILED: 2 }
export const MERCHANT_DOCUMENT_KINDS = { BUSINESS_LICENSE: 1, CONTRACT: 2, SLA: 3 }
// LockerUsageReader projects deposit and return usage separately.
export const LOCKER_USAGE_TYPES = { DEPOSIT: 1, RETURN: 2 }
export const NOTIFICATION_TYPES = {
  ORDER_CREATED: 1,
  DEPOSITED: 2,
  ORDER_ACCEPTED: 3,
  ORDER_PROCESSING: 4,
  AWAITING_PAYMENT: 5,
  PAYMENT_SUCCEEDED: 6,
  PAYMENT_FAILED: 7,
  READY_FOR_PICKUP: 8,
  PICKED_UP: 9,
  ORDER_CANCELLED: 10,
  MOVED_TO_STORAGE: 11,
  INCIDENT_PROCESSED: 12,
  DEPOSIT_REMINDER: 13,
  PICKUP_REMINDER: 14,
  OVERDUE_FEE_APPLIED: 15,
  DEPOSIT_EXPIRED: 16,
  INCIDENT_MESSAGE: 17,
  NEW_ORDER_FOR_MERCHANT: 20,
  MERCHANT_RETURN_REMINDER: 21,
  SLA_WARNING: 22,
  STORAGE_TRANSFER_DUE: 23,
  SETTLEMENT_CREATED: 24,
  SETTLEMENT_PAID: 25,
  SERVICE_PROPOSAL_REVIEWED: 26,
  MERCHANT_PROFILE_REVIEWED: 27,
  MERCHANT_STATUS_CHANGED: 29,
  NEW_TASK_FOR_SHIPPER: 30,
  SHIPPER_COLLECTED: 31,
  SHIPPER_RETURNED: 32,
  SHIPPER_COLLECT_REMINDER: 33,
  SHIPPER_RETURN_REMINDER: 34,
  NEW_INCIDENT: 40,
  REFUND_REQUESTED: 41,
  NEW_RATING: 42,
  CUSTOMER_DEPOSITED: 43,
  CUSTOMER_PICKED_UP: 44,
  OVERDUE_SUMMARY: 45,
  SERVICE_PROPOSAL_SUBMITTED: 46,
  MERCHANT_PROFILE_UPDATE_REQUESTED: 47,
  REFUND_REVIEWED: 48,
  REFUND_CONFIRMED: 49,
  ORDER_EVENT: 50
}

export const LOCKER_TYPES = { NORMAL: 1, REFRIGERATED: 2 }
export const ADMIN_ALERT_SEVERITIES = { LOW: 1, MEDIUM: 2, HIGH: 3 }
export const AUDIT_RESULTS = { SUCCESS: 1, FAILED: 2, DENIED: 3 }
export const MERCHANT_SLA_ALERT_TYPES = { COLLECTION_OVERDUE: 1, PROCESSING_OVERDUE: 2, RETURN_OVERDUE: 3 }
