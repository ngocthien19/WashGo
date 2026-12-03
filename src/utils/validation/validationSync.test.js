import { expect, it } from 'vitest'
import { merchantSchema } from '~/pages/admin/Merchants/merchantModel'
import { accountSchema } from '~/pages/admin/Accounts/accountModel'
import { lockerSchema } from '~/pages/admin/Lockers/lockerModel'
import { promotionSchema } from '~/pages/admin/Promotions/promotionModel'
import { actionSchema as complaintSchema } from '~/pages/admin/Complaints/complaintModel'
import { actionSchema as financeSchema, reconcileSchema } from '~/pages/admin/Finance/financeModel'
import { proposalSchema } from '~/pages/merchant/Services/serviceModel'
import { shipperSchema } from '~/pages/merchant/Shippers/shipperModel'
import { merchantProfileSchema } from '~/pages/merchant/Profile/profileModel'
import { vi, en } from '~/i18n/validationMessages'

it.each([
  [merchantSchema, 'commissionRate', { commissionRate: -1 }, 'commission'],
  [merchantSchema, 'commissionRate', { commissionRate: 101 }, 'commission'],
  [merchantSchema, 'commissionRate', { commissionRate: 'abc' }, 'commission'],
  [merchantSchema, 'commissionRate', { commissionRate: 20.123 }, 'commissionPrecision'],
  [accountSchema(false), 'commissionRate', { commissionRate: 101 }, 'commission'],
  [accountSchema(false), 'commissionRate', { commissionRate: 0.001 }, 'commissionPrecision'],
  [accountSchema(false), 'maxCapacity', { maxCapacity: 100001 }, 'capacity'],
  [merchantProfileSchema(), 'phone', { phone: '1234567890' }, 'phone'],
  [lockerSchema, 'boxGroups[0].count', { boxGroups: [{ count: 1.5, size: 2 }] }, 'boxes'],
  [lockerSchema, 'name', { name: 'x'.repeat(101) }, 'lockerName'],
  [proposalSchema, 'unitPrice', { unitPrice: 0 }, 'price'],
  [proposalSchema, 'pricePerKg', { pricePerKg: 10.123 }, 'price'],
  [proposalSchema, 'estimatedDurationHours', { estimatedDurationHours: 8761 }, 'duration'],
  [shipperSchema, 'vehiclePlate', { vehicleType: 3, vehiclePlate: '?' }, 'plate'],
  [promotionSchema, 'discountValue', { discountType: 1, discountValue: 101 }, 'discount'],
  [promotionSchema, 'discountValue', { discountType: 2, discountValue: 1.00001 }, 'money'],
  [promotionSchema, 'usageLimitPerCustomer', { usageLimit: 2, usageLimitPerCustomer: 3 }, 'customerUsage'],
  [complaintSchema('resolve'), 'note', { note: '' }, 'resolution'],
  [complaintSchema('reject'), 'note', { note: '' }, 'rejection'],
  [complaintSchema('pay'), 'reference', { reference: '' }, 'reference'],
  [financeSchema('pay'), 'text', { text: 'x'.repeat(121) }, 'reference'],
  [reconcileSchema, 'rate', { rate: 101 }, 'commission'],
  [reconcileSchema, 'evidence', { evidence: 'x'.repeat(1001) }, 'evidence']
])('returns a specific translated error for invalid %s / %s', async (schema, field, values, key) => {
  await expect(schema.validateAt(field, values)).rejects.toMatchObject({ path: field, message: `validationSync.${key}` })
  expect(vi.validationSync[key]).toBeTruthy()
  expect(en.validationSync[key]).toBeTruthy()
})

it('preserves optional commission, zero rates, valid decimals and bicycle without a plate', async () => {
  for (const commissionRate of ['', null, 0, 100, 19.99]) {
    await expect(merchantSchema.validateAt('commissionRate', { commissionRate })).resolves.not.toBeNaN()
  }
  await expect(accountSchema(false).validateAt('commissionRate', { commissionRate: '' })).resolves.toBeUndefined()
  await expect(shipperSchema.validateAt('vehiclePlate', { vehicleType: 3, vehiclePlate: '' })).resolves.toBe('')
  await expect(shipperSchema.validateAt('vehiclePlate', { vehicleType: 1, vehiclePlate: '' })).rejects.toMatchObject({ message: 'validationSync.plate' })
  await expect(proposalSchema.validateAt('pricePerItem', { pricePerItem: '' })).resolves.toBeNull()
  await expect(merchantSchema.validateAt('city', { city: '' })).resolves.toBe('')
})

it('provides equivalent VI/EN keys and the exact BE commission range message', () => {
  expect(Object.keys(vi.validationSync).sort()).toEqual(Object.keys(en.validationSync).sort())
  expect(vi.validationSync.commission).toBe('Tỷ lệ chiết khấu phải từ 0-100%.')
})

it('uses the partner name and optional city rules only when creating the relevant role', async () => {
  const create = accountSchema(false)
  await expect(create.validateAt('fullName', { role: 'Merchant', fullName: 'x'.repeat(200) })).resolves.toHaveLength(200)
  await expect(create.validateAt('fullName', { role: 'Merchant', fullName: 'x'.repeat(201) })).rejects.toMatchObject({ message: 'validationSync.businessName' })
  await expect(create.validateAt('fullName', { role: 'Shipper', fullName: 'A' })).resolves.toBe('A')
  await expect(create.validateAt('city', { role: 'Merchant', city: '' })).resolves.toBe('')
  await expect(merchantProfileSchema().validateAt('city', { city: '' })).rejects.toMatchObject({ message: 'validationSync.city' })
  await expect(accountSchema(true).validateAt('fullName', { role: 'Merchant', fullName: 'x'.repeat(101) })).rejects.toBeTruthy()
})
