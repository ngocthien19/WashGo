import { expect, it } from 'vitest'
import { loginSchema, registerSchema, resetPasswordSchema } from './authSchemas'

it.each([' Password123', 'Password123 ', 'Pass word123', 'Pass\tword123', 'Pass\u00a0word123'])('rejects whitespace in passwords and confirmations at validation: %j', async value => {
  for (const [schema, field] of [[loginSchema, 'password'], [registerSchema, 'password'], [registerSchema, 'confirmPassword'], [resetPasswordSchema, 'newPassword'], [resetPasswordSchema, 'confirmNewPassword']]) {
    await expect(schema.validateAt(field, { [field]: value, ...(field.startsWith('confirm') ? { [field === 'confirmPassword' ? 'password' : 'newPassword']: value } : {}) })).rejects.toThrow('auth.passwordNoWhitespace')
  }
})

it('keeps valid passwords unchanged and rejects mismatched confirmation', async () => {
  const password = 'Password123!'
  expect(await loginSchema.validateAt('password', { password })).toBe(password)
  expect(await resetPasswordSchema.validate({ newPassword: password, confirmNewPassword: password })).toEqual({ newPassword: password, confirmNewPassword: password })
  await expect(registerSchema.validateAt('confirmPassword', { password, confirmPassword: 'Other123!' })).rejects.toThrow('auth.thePasswordsDoNotMatch')
})
