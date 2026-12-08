import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { expect, it, vi } from 'vitest'
import FormField from './FormField'
import { Input } from './input'
import { AccountAuthentication } from '~/pages/admin/Accounts/AccountUI'

function PasswordForm({ onSubmit }) {
  const { register, handleSubmit } = useForm()
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <FormField
        name="password"
        label="auth.password"
        type="password"
        register={register}
      />
      <button type="submit">Save</button>
    </form>
  )
}

it('blocks spaces while typing and removes pasted Unicode whitespace before RHF submission, including when visible', async () => {
  const user = userEvent.setup()
  const submit = vi.fn()
  render(<PasswordForm onSubmit={submit} />)
  const input = screen.getByLabelText('Mật khẩu')
  await user.type(input, ' A b1 ')
  expect(input).toHaveValue('Ab1')
  await user.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }))
  expect(input).toHaveAttribute('type', 'text')
  await user.click(input)
  await user.clear(input)
  await user.paste('\t New\u00a0Pass 123 \n')
  expect(input).toHaveValue('NewPass123')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(submit.mock.calls[0][0]).toEqual({ password: 'NewPass123' })
})

it('cleans change events from autofill and keeps Admin reauthentication state in sync', () => {
  function Authentication() {
    const [password, setPassword] = useState('')
    return (
      <AccountAuthentication
        password={password}
        setPassword={setPassword}
      />
    )
  }
  render(<Authentication />)
  const input = screen.getByLabelText(/Mật khẩu/)
  fireEvent.change(input, { target: { value: ' Current Pass 123 ' } })
  expect(input).toHaveValue('CurrentPass123')
  fireEvent.change(input, { target: { value: ' CurrentPass123 ' } })
  expect(input).toHaveValue('CurrentPass123')
})

it('preserves normal spaces in other input fields and does not intercept Tab navigation', async () => {
  const user = userEvent.setup()
  render(<>
    <Input aria-label="Name" />
    <Input
      aria-label="Password"
      type="password"
      blockWhitespace
    />
  </>)
  await user.type(screen.getByLabelText('Name'), 'Nguyen Van A')
  expect(screen.getByLabelText('Name')).toHaveValue('Nguyen Van A')
  await user.tab()
  expect(screen.getByLabelText('Password')).toHaveFocus()
  await user.tab()
  expect(screen.getByLabelText('Password')).not.toHaveFocus()
})
