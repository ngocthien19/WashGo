import { USER_ROLES } from '~/utils/config/constants'
// A Merchant's approved business name is independent of the User account name.
// Keep the raw account fields intact for profile writes and revision checks.
export function accountDisplayName(account, currentAccount) {
  if (account?.role === USER_ROLES.MERCHANT) {
    const related = currentAccount?.id === account.id && currentAccount.role === USER_ROLES.MERCHANT ? currentAccount : null
    const businessName = [account.partner?.businessName, related?.partner?.businessName]
      .find(value => typeof value === 'string' && value.trim())
    if (businessName) {
      return businessName.trim()
    }
  }
  return account?.fullName || ''
}
