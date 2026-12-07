import { useState } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import i18n from '~/i18n'
import PaymentMethodPicker from './PaymentMethodPicker'

function Picker({ disabled = false, onlineOnly = false, lockedMethod = null, amount }) {
  const [value, setValue] = useState(2)
  return (
    <PaymentMethodPicker
      value={value}
      onChange={setValue}
      disabled={disabled}
      onlineOnly={onlineOnly}
      lockedMethod={lockedMethod}
      amount={amount}
    />
  )
}

describe('payment method selection', () => {
  it('blocks both gateways for a small charge while MoMo is unavailable', async () => {
    const user = userEvent.setup()
    render(<Picker
      onlineOnly
      amount={9000}
    />)
    const vnpay = screen.getByRole('radio', { name: 'VNPAY', exact: true })
    expect(vnpay).toHaveAttribute('aria-disabled', 'true')
    expect(vnpay).toHaveAccessibleDescription(/10[.,]000/)
    const momo = screen.getByRole('radio', { name: 'MoMo', exact: true })
    await user.click(momo)
    expect(momo).not.toBeChecked()
    expect(momo).toHaveAttribute('aria-disabled', 'true')
  })
  it('does not unlock another gateway when an existing small VNPay session is locked', () => {
    render(<Picker
      onlineOnly
      amount={9000}
      lockedMethod={2}
    />)
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio).toHaveAttribute('aria-disabled', 'true')
    }
  })
  it('keeps the active gateway usable while disabling alternatives for mouse and keyboard', async () => {
    const user = userEvent.setup()
    render(<Picker
      onlineOnly
      lockedMethod={2}
    />)
    const vnpay = screen.getByRole('radio', { name: 'VNPAY', exact: true })
    const momo = screen.getByRole('radio', { name: 'MoMo', exact: true })
    expect(vnpay).toBeChecked()
    expect(momo).toHaveAttribute('aria-disabled', 'true')
    vnpay.focus()
    await user.keyboard('{ArrowRight}')
    expect(vnpay).toBeChecked()
  })
  it('keeps MoMo unselectable by mouse and keyboard after translation changes', async () => {
    const user = userEvent.setup()
    const view = render(<Picker />)
    const vnpay = screen.getByRole('radio', { name: 'VNPAY', exact: true })
    const momo = screen.getByRole('radio', { name: 'MoMo', exact: true })
    await user.click(momo)
    expect(vnpay).toBeChecked()
    expect(momo).not.toBeChecked()
    await i18n.changeLanguage('en')
    view.rerender(<Picker />)
    vnpay.focus()
    await user.keyboard('{ArrowRight}')
    expect(momo).not.toBeChecked()
    act(() => screen.getByRole('radio', { name: 'MoMo', exact: true }).closest('label').parentElement.focus())
    expect(await screen.findByRole('tooltip')).toHaveTextContent('MoMo is temporarily unavailable')
  })

  it('hides cash during gateway checkout and disables selection during submission', async () => {
    render(<Picker
      onlineOnly
      disabled
    />)
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio).toHaveAttribute('aria-disabled', 'true')
    }
  })
})
