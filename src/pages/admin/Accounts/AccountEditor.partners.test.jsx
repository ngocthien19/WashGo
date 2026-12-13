import userEvent from '@testing-library/user-event'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { accountOperations } from '~/apis/admin/adminAccountApi'
import { adminMerchantApi } from '~/apis/admin/adminMerchantApi'
import AccountEditor from './AccountEditor'
vi.mock('~/apis/admin/adminAccountApi', async original => ({
  ...(await original()),
  accountOperations: {
    send: vi.fn()
  }
}))
vi.mock('~/apis/admin/adminMerchantApi', () => ({
  adminMerchantApi: {
    list: vi.fn()
  }
}))
vi.mock('~/components/maps/AddressPickerDialog', async () => {
  const {
    Dialog,
    DialogContent
  } = await import('~/components/ui/dialog')
  return {
    default: ({
      onApply
    }) => (
      <Dialog open>
        <DialogContent>
          <button onClick={() => onApply({
            address: 'Confirmed store address',
            city: 'Test City',
            position: {
              latitude: 10,
              longitude: 106
            }
          })}
          >
            Use selected store location
          </button>
        </DialogContent>
      </Dialog>
    )
  }
})
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  accountOperations.send.mockResolvedValue({
    id: 'new80'
  })
  adminMerchantApi.list.mockResolvedValue({
    list: [{
      id: '11111111-1111-4111-8111-111111111111',
      businessName: 'Test Laundry80'
    }],
    total: 1,
    currentPage: 1,
    totalPages: 1
  })
})
const change = (name, value) => fireEvent.change(document.querySelector(`input[name="${name}"]`), {
  target: {
    value
  }
})
const open = async role => {
  const saved = vi.fn()
  render(<AccountEditor
    onClose={vi.fn()}
    onSaved={saved}
  />)
  await userEvent.click(screen.getByRole('combobox', {
    name: i18n.t('accounts.fields.role')
  }))
  await userEvent.click(await screen.findByRole('option', {
    name: i18n.t(`accounts.roles.${role}`),
    exact: true
  }))
  await waitFor(() => expect(screen.getByRole('combobox', {
    name: i18n.t('accounts.fields.role')
  })).toHaveTextContent(i18n.t(`accounts.roles.${role}`)))
  for (const [key, value] of Object.entries({
    fullName: 'Test Business',
    email: 'test80@example.test',
    phone: '0901234567'
  })) {
    change(key, value)
  }
  return saved
}
it('creates a Merchant with confirmed coordinates and a valid opening schedule', async () => {
  const saved = await open('Merchant')
  await userEvent.click(screen.getByRole('checkbox', {
    name: i18n.t('schedule.always')
  }))
  await userEvent.click(screen.getByRole('button', {
    name: i18n.t('accounts.pickMap')
  }))
  await userEvent.click(await screen.findByRole('button', {
    name: 'Use selected store location'
  }))
  for (const [key, value] of Object.entries({
    depositAmount: '0',
    commissionRate: '20',
    maxCapacity: '10',
    serviceRadiusKm: '5'
  })) {
    change(key, value)
  }
  fireEvent.submit(document.querySelector('form'))
  await waitFor(() => expect(saved).toHaveBeenCalledOnce())
  expect(accountOperations.send.mock.calls[0][0].body).toMatchObject({
    role: 'Merchant',
    merchant: {
      businessName: 'Test Business',
      address: 'Confirmed store address',
      latitude: 10,
      longitude: 106,
      openingSchedule: {
        alwaysOpen: true
      },
      commissionRate: 20
    }
  })
})
it('creates a Shipper for the explicitly chosen Merchant without a client ownership claim', async () => {
  const saved = await open('Shipper')
  const picker = await screen.findByRole('combobox', {
    name: i18n.t('accounts.fields.merchantId')
  })
  await userEvent.click(picker)
  await userEvent.click(await screen.findByRole('option', {
    name: 'Test Laundry80'
  }))
  change('vehiclePlate', '59-X1 12345')
  fireEvent.submit(document.querySelector('form'))
  await waitFor(() => expect(saved).toHaveBeenCalledOnce())
  expect(accountOperations.send.mock.calls[0][0].body).toMatchObject({
    role: 'Shipper',
    shipper: {
      fullName: 'Test Business',
      merchantId: '11111111-1111-4111-8111-111111111111',
      vehiclePlate: '59-X1 12345'
    }
  })
})
