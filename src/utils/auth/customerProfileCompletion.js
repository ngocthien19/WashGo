// Match the contact fields required by PUT /customer/me; never store the address in auth state.
export const missingCustomerContact = profile => [
  !/^0[0-9]{9}$/.test(profile?.phone?.trim() || '') && 'phone',
  (!profile?.address?.trim() || profile.address.trim().length > 500) && 'address',
  (!profile?.city?.trim() || profile.city.trim().length > 100) && 'city'
].filter(Boolean)
