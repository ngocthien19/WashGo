import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { customerPaymentApi as api } from '~/apis/customer/customerPaymentApi'
import { customerLoyaltyApi } from '~/apis/customer/customerLoyaltyApi'
import { ORDER_STATUSES, PAYMENT_STATUSES, PAYMENT_TRANSACTION_STATUSES } from '~/utils/config/constants'
import { clearUncertainPayment } from './paymentAttemptMemory'
import LegacyCheckout from './LegacyPaymentCheckout'
import PaymentCheckout from './PaymentCheckout'
vi.mock('react-redux', () => ({
  useSelector: fn => fn({
    auth: {
      user: {
        id: 'coverage80'
      }
    }
  })
}))
vi.mock('~/apis/customer/customerPaymentApi', () => ({
  customerPaymentApi: {
    getSummary: vi.fn(),
    createUrl: vi.fn(),
    createFeeUrl: vi.fn(),
    checkout: vi.fn()
  }
}))
vi.mock('~/apis/customer/customerLoyaltyApi', () => ({
  customerLoyaltyApi: {
    quote: vi.fn()
  }
}))
const order = {
  id: 'pay80',
  orderCode: 'WG80',
  lockerName: 'Test locker',
  status: ORDER_STATUSES.AWAITING_PAYMENT,
  paymentStatus: PAYMENT_STATUSES.UNPAID,
  paymentMethod: 2,
  finalAmount: 80000
}
const summary = (patch = {}) => ({
  orderId: order.id,
  currency: 'VND',
  outstanding: 80000,
  settled: false,
  canRequestStorageReturn: false,
  obligations: [{
    purpose: 1,
    due: 80000,
    paid: 0,
    outstanding: 80000
  }],
  quote: {
    orderId: order.id,
    purpose: 4,
    maximumPoints: 100,
    pointsToRedeem: 0,
    cashAmount: 80000,
    canCreate: true,
    quoteToken: 'quote80',
    methods: [{
      paymentMethod: 2,
      enabled: true
    }]
  },
  ...patch
})
beforeEach(async () => {
  vi.resetAllMocks()
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  await i18n.changeLanguage('en')
  for (const purpose of [1, 2, 3, 4]) {
    clearUncertainPayment('coverage80', order.id, purpose)
  }
  customerLoyaltyApi.quote.mockResolvedValue({
    cashAmount: 80000,
    pointsToRedeem: 0,
    maximumPoints: 0
  })
  api.getSummary.mockResolvedValue(summary())
})
const mount = (Component, props = {}) => {
  const cb = {
    refresh: vi.fn(),
    onClose: vi.fn(),
    pendingRequests: {
      current: new Set()
    }
  }
  render(<MemoryRouter>
    <Component
      order={order}
      {...cb}
      {...props}
    />
  </MemoryRouter>)
  return cb
}
const pay = () => screen.getByRole('button', {
  name: name => [i18n.t('customer.payment.pay'), i18n.t('customer.orders.pay'), i18n.t('combined.confirmAgain')].some(label => name.startsWith(label))
})
it('legacy checkout waits for a loyalty quote then refreshes a completed session', async () => {
  api.createUrl.mockResolvedValue({
    orderId: order.id,
    paymentMethod: 2,
    amount: 80000,
    purpose: 1,
    pointsToRedeem: 0,
    transactionStatus: PAYMENT_TRANSACTION_STATUSES.SUCCEEDED
  })
  const cb = mount(LegacyCheckout)
  await waitFor(() => expect(pay()).toBeEnabled())
  fireEvent.click(pay())
  await waitFor(() => expect(cb.refresh).toHaveBeenCalledOnce())
  expect(api.createUrl).toHaveBeenCalledWith(order.id, 2, 0)
})
it.each([0, 400, 500, 'initializing', 'insufficient', 'wrongOrder', 'wrongAmount'])('legacy payment handles %s without replaying ambiguous results', async mode => {
  if (typeof mode === 'number') {
    api.createUrl.mockRejectedValue(mode ? {
      response: {
        status: mode,
        data: {
          message: 'common.somethingWentWrongPleaseTryAgain'
        }
      }
    } : new Error('offline'))
  } else if (['initializing', 'insufficient'].includes(mode)) {
    api.createUrl.mockRejectedValue({
      response: {
        status: 409,
        data: {
          meta: {
            code: mode === 'initializing' ? 'PaymentInitializing' : 'InsufficientPoints',
            retryAfterSeconds: 2
          }
        }
      }
    })
  } else {
    api.createUrl.mockResolvedValue({
      orderId: mode === 'wrongOrder' ? 'other' : order.id,
      paymentMethod: 2,
      amount: mode === 'wrongAmount' ? 1 : 80000
    })
  }
  const cb = mount(LegacyCheckout)
  await waitFor(() => expect(pay()).toBeEnabled())
  fireEvent.click(pay())
  await screen.findByRole('alert')
  expect(cb.refresh).not.toHaveBeenCalled()
  expect(api.createUrl).toHaveBeenCalledOnce()
  if ([0, 500, 'wrongOrder', 'wrongAmount'].includes(mode)) {
    expect(pay()).toBeDisabled()
  }
})
it.each([{
  returned: true
}, {
  order: {
    ...order,
    paymentStatus: PAYMENT_STATUSES.PAID
  }
}, {
  order: {
    ...order,
    status: ORDER_STATUSES.DEPOSITED
  }
}])('does not start legacy payment for a blocked/returned/paid order %j', async props => {
  mount(LegacyCheckout, props)
  await waitFor(() => expect(screen.getByText(order.orderCode)).toBeInTheDocument())
  const button = screen.queryByRole('button', {
    name: name => [i18n.t('customer.payment.pay'), i18n.t('customer.orders.pay'), i18n.t('combined.confirmAgain')].some(label => name.startsWith(label))
  })
  if (button) {
    expect(button).toBeDisabled()
  }
  expect(api.createUrl).not.toHaveBeenCalled()
})
it('accepts an authoritative summary after combined checkout and clears pending memory', async () => {
  api.checkout.mockResolvedValue({
    orderId: order.id,
    purpose: 4,
    summary: summary({
      outstanding: 0,
      settled: true
    })
  })
  const cb = mount(PaymentCheckout)
  await waitFor(() => expect(pay()).toBeEnabled())
  fireEvent.click(pay())
  await waitFor(() => expect(cb.refresh).toHaveBeenCalledOnce())
  expect(cb.pendingRequests.current.has(order.id)).toBe(false)
  expect(api.checkout).toHaveBeenCalledWith(order.id, 2, 0, 'quote80')
})
it.each([400, 500, 'quoteChanged', 'insufficient', 'malformed'])('handles combined checkout outcome %s with safe retry policy', async mode => {
  if (mode === 'quoteChanged') {
    api.checkout.mockRejectedValue({
      response: {
        status: 409,
        data: {
          meta: {
            code: 'QuoteChanged'
          },
          data: {
            summary: summary({
              outstanding: 70000
            })
          }
        }
      }
    })
  } else if (mode === 'insufficient') {
    api.checkout.mockRejectedValue({
      response: {
        status: 409,
        data: {
          meta: {
            code: 'InsufficientPoints'
          }
        }
      }
    })
  } else if (mode === 'malformed') {
    api.checkout.mockResolvedValue({
      orderId: 'other',
      purpose: 4
    })
  } else {
    api.checkout.mockRejectedValue({
      response: {
        status: mode,
        data: {
          message: 'common.somethingWentWrongPleaseTryAgain'
        }
      }
    })
  }
  const cb = mount(PaymentCheckout)
  await waitFor(() => expect(pay()).toBeEnabled())
  fireEvent.click(pay())
  await screen.findByRole('alert')
  expect(cb.refresh).not.toHaveBeenCalled()
  expect(api.checkout).toHaveBeenCalledOnce()
  if ([500, 'malformed'].includes(mode)) {
    expect(pay()).toBeDisabled()
  }
})
it.each([1, 2, 3])('resumes an existing purpose %s through only the matching endpoint', async purpose => {
  api.getSummary.mockResolvedValue(summary({
    quote: {
      ...summary().quote,
      activeSession: {
        orderId: order.id,
        purpose,
        paymentMethod: 2,
        amount: 80000,
        pointsToRedeem: 0,
        canContinue: true
      }
    }
  }))
  const method = purpose === 1 ? 'createUrl' : 'createFeeUrl'
  api[method].mockResolvedValue({
    orderId: order.id,
    purpose,
    paymentMethod: 2,
    amount: 80000,
    pointsToRedeem: 0,
    transactionStatus: PAYMENT_TRANSACTION_STATUSES.SUCCEEDED
  })
  const cb = mount(PaymentCheckout)
  const button = await screen.findByRole('button', {
    name: /^Continue/
  })
  fireEvent.click(button)
  await waitFor(() => expect(cb.refresh).toHaveBeenCalledOnce())
  expect(api[method]).toHaveBeenCalledOnce()
  expect(api.checkout).not.toHaveBeenCalled()
})
