// Check the entered decimal rather than comparing rounded floats with an epsilon.
// Trailing zeroes and scientific notation represent the same decimal value in BE.
export function hasTwoDecimals(value) {
  if (value === '' || value == null) {
    return true
  }
  const decimal = String(value).trim().replace(/^([+-]?)\./, (_, sign) => `${sign}0.`)
  const match = decimal.match(/^[+-]?(\d+)(?:\.(\d*))?(?:e([+-]?\d+))?$/i)
  if (!match || !Number.isFinite(Number(value))) {
    return false
  }
  const fraction = match[2] || ''
  const digits = match[1] + fraction
  const trailingZeroes = digits.length - digits.replace(/0+$/, '').length
  return trailingZeroes === digits.length || fraction.length - Number(match[3] || 0) - trailingZeroes <= 2
}
