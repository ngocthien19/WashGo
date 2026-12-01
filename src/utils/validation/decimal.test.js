import { expect, it } from 'vitest'
import { hasTwoDecimals } from './decimal'

it.each(['0', '.5', '-.25', '0e-9', '1000e-3', '19.9900', '1e2', '', null, 0, 100, '9999999999999999.99'])('accepts a value with at most two significant decimal places: %s', value => {
  expect(hasTwoDecimals(value)).toBe(true)
})
it.each(['1.000000001', '1e-3', '0.001', '99.999', 'NaN', 'abc', Infinity])('rejects excess precision or malformed input: %s', value => {
  expect(hasTwoDecimals(value)).toBe(false)
})
