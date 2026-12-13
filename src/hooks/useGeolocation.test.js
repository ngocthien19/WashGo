import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import useGeolocation from './useGeolocation'

afterEach(() => vi.unstubAllGlobals())

it('does not request location without consent and returns a readable unsupported-browser error', async () => {
  vi.stubGlobal('navigator', {})
  const { result } = renderHook(useGeolocation)
  expect(result.current.position).toBeNull()
  await act(async () => expect(await result.current.requestLocation()).toBeNull())
  expect(result.current.locationError).toBe('customer.yourBrowserDoesNotSupportLocationYouCanStill')
  expect(result.current.locating).toBe(false)
})

it('shares concurrent location requests and allows an explicit later refresh', async () => {
  const getCurrentPosition = vi.fn()
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
  const { result } = renderHook(useGeolocation)
  expect(getCurrentPosition).not.toHaveBeenCalled()
  let pending
  act(() => {
    pending = result.current.requestLocation()
    expect(result.current.requestLocation()).toBe(pending)
  })
  expect(result.current.locating).toBe(true)
  expect(getCurrentPosition).toHaveBeenCalledTimes(1)
  await act(async () => {
    getCurrentPosition.mock.calls[0][0]({ coords: { latitude: 10.8, longitude: 106.7, accuracy: 30 } })
    expect(await pending).toEqual({ latitude: 10.8, longitude: 106.7 })
  })
  expect(result.current.position).toEqual({ latitude: 10.8, longitude: 106.7 })
  expect(result.current.locating).toBe(false)
  await act(async () => {
    const next = result.current.requestLocation()
    getCurrentPosition.mock.calls[1][0]({ coords: { latitude: 11, longitude: 107 } })
    await next
  })
  expect(result.current.position).toEqual({ latitude: 11, longitude: 107 })
})

it.each([[1, 'customer.locationPermissionHasNotBeenGrantedEnableItIn'], [2, 'customer.weCouldNotGetYourLocationPleaseTryAgain'], [3, 'customer.weCouldNotGetYourLocationPleaseTryAgain']])('handles location failure %i without retrying silently', async (code, error) => {
  const getCurrentPosition = vi.fn((success, failure) => failure({ code }))
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
  const { result } = renderHook(useGeolocation)
  await act(async () => expect(await result.current.requestLocation()).toBeNull())
  expect(result.current.locationError).toBe(error)
  expect(result.current.locating).toBe(false)
  expect(getCurrentPosition).toHaveBeenCalledTimes(1)
})

it.each([true, false])('settles pending location after unmount without updating stale layout (success=%s)', async success => {
  const getCurrentPosition = vi.fn()
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
  const { result, unmount } = renderHook(useGeolocation)
  let pending
  act(() => {
    pending = result.current.requestLocation()
  })
  unmount()
  const [onSuccess, onError] = getCurrentPosition.mock.calls[0]
  if (success) {
    onSuccess({ coords: { latitude: 10, longitude: 106 } })
  } else {
    onError({ code: 1 })
  }
  expect(await pending).toEqual(success ? { latitude: 10, longitude: 106 } : null)
})
