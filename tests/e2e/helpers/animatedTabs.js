import { expect } from '@playwright/test'

export async function checkAnimatedTab(page, active, inactive) {
  const scale = locator => locator.evaluate(element => new DOMMatrixReadOnly(getComputedStyle(element, '::after').transform).a)
  await page.mouse.move(0, 0)
  await expect.poll(() => scale(active)).toBe(1)
  await expect.poll(() => scale(inactive)).toBe(0)
  const primary = await active.evaluate(element => getComputedStyle(element).color)
  await expect(inactive).toHaveCSS('border-bottom-color', 'rgba(0, 0, 0, 0)')
  expect(await inactive.evaluate(element => getComputedStyle(element, '::after').transitionDuration)).toBe('0.3s')
  expect(await inactive.evaluate(element => getComputedStyle(element, '::after').transformOrigin.split(' ')[0])).toBe('0px')
  await inactive.hover()
  await expect(inactive).toHaveCSS('color', primary)
  await expect.poll(() => scale(inactive)).toBe(1)
  await page.mouse.move(0, 0)
  await expect.poll(() => scale(inactive)).toBe(0)
  await expect.poll(() => scale(active)).toBe(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await inactive.evaluate(element => getComputedStyle(element, '::after').transitionDuration)).toBe('0s')
}
