import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ADDRESS_MAP } from '~/utils/config/constants'
const mocks = vi.hoisted(() => ({ get: vi.fn(), create: vi.fn(), province: vi.fn() }))
vi.mock('axios', async original => {
  const actual = await original(); return { ...actual, default: { ...actual.default, create: mocks.create } }
})
vi.mock('./provinceApi', () => ({ provinceApi: { resolve: mocks.province } }))
vi.mock('~/utils/http/authorizedAxios', () => ({ API_URL: 'http://fixture.test/api', default: {} }))
let api
const position = { latitude: 10.7761234, longitude: 106.7012345 }
const response = properties => ({ data: { features: [{ properties: { street: 'Test Street', housenumber: '12', district: 'Test Ward', state: 'Old City', countrycode: 'vn', ...properties } }] } })
const reverse = async (point = position, signal) => {
  const result = api.reverse(point, signal).then(value => ({ value }), error => ({ error })); await vi.runAllTimersAsync(); return result
}
beforeEach(async () => {
  vi.resetModules(); vi.clearAllMocks(); vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-12T00:00:00Z'))
  mocks.create.mockReturnValue({ get: mocks.get }); mocks.get.mockResolvedValue(response()); mocks.province.mockResolvedValue('Ho Chi Minh City')
  api = (await import('./addressApi')).addressApi
})
afterEach(() => vi.useRealTimers())
it('uses an external client without credentials and resolves the current province boundary', async () => {
  const { value } = await reverse(); expect(value).toEqual({ address: '12 Test Street, Test Ward', district: '', city: 'Ho Chi Minh City', boundaryStatus: 'matched' })
  expect(mocks.create).toHaveBeenCalledWith({ timeout: ADDRESS_MAP.REQUEST_TIMEOUT_MS, withCredentials: false })
  expect(mocks.get).toHaveBeenCalledWith(ADDRESS_MAP.REVERSE_URL, { signal: undefined, params: { lat: position.latitude.toFixed(ADDRESS_MAP.COORDINATE_PRECISION), lon: position.longitude.toFixed(ADDRESS_MAP.COORDINATE_PRECISION), lang: 'default', limit: 1, radius: ADDRESS_MAP.REVERSE_RADIUS_KM } })
})
it('caches the rounded coordinate result instead of repeating a geocoder request', async () => {
  const first = await reverse(); const second = await reverse(); expect(second.value).toEqual(first.value); expect(mocks.get).toHaveBeenCalledOnce(); expect(mocks.province).toHaveBeenCalledOnce()
})
it('spaces consecutive requests and evicts the oldest coordinates when its cache is full', async () => {
  await reverse(); const firstTime = Date.now()
  for (let n = 1; n <= ADDRESS_MAP.CACHE_LIMIT; n++) {
    await reverse({ latitude: 11 + n / 1000, longitude: 106 })
  }
  expect(Date.now() - firstTime).toBeGreaterThanOrEqual(ADDRESS_MAP.REQUEST_INTERVAL_MS * ADDRESS_MAP.CACHE_LIMIT)
  const before = mocks.get.mock.calls.length; await reverse(); expect(mocks.get).toHaveBeenCalledTimes(before + 1)
})
it.each([null, {}, { latitude: 100, longitude: 106 }, { latitude: 10, longitude: Infinity }])('rejects invalid position %j before any network request', async point => {
  const { error } = await reverse(point); expect(error.message).toBe('customer.addressMap.invalidPosition'); expect(mocks.get).not.toHaveBeenCalled()
})
it('honors an already aborted signal', async () => {
  const controller = new AbortController(); controller.abort(); const { error } = await reverse(position, controller.signal); expect(error.code).toBe('ERR_CANCELED'); expect(mocks.get).not.toHaveBeenCalled()
})
it('cancels a throttled request before it reaches the geocoder', async () => {
  await reverse(); const controller = new AbortController(); const result = api.reverse({ latitude: 11, longitude: 106 }, controller.signal).catch(error => error); controller.abort(); await vi.runAllTimersAsync(); expect((await result).code).toBe('ERR_CANCELED'); expect(mocks.get).toHaveBeenCalledOnce()
})
it.each([{ data: {} }, { data: { features: [] } }, { data: { features: [{ properties: { type: 'country', countrycode: 'vn' } }] } }])('rejects an unusable geocoder result %j', async value => {
  mocks.get.mockResolvedValue(value); expect((await reverse()).error.message).toBe('customer.addressMap.noResult')
})
it('keeps the geocoder city when no current boundary can be matched', async () => {
  mocks.province.mockResolvedValue(null); const { value } = await reverse(); expect(value.boundaryStatus).toBe('unavailable'); expect(value.city).toBe('Old City')
})
it('does not cache a failed boundary lookup so a later request can recover', async () => {
  mocks.province.mockRejectedValueOnce(new Error('offline')).mockResolvedValue('Current City'); expect((await reverse()).value.boundaryStatus).toBe('error'); expect((await reverse()).value.city).toBe('Current City'); expect(mocks.get).toHaveBeenCalledTimes(2)
})
it('does not query Vietnam boundaries for an address in another country', async () => {
  mocks.get.mockResolvedValue(response({ countrycode: 'us' })); const { value } = await reverse(); expect(value.city).toBe('Old City'); expect(mocks.province).not.toHaveBeenCalled()
})
it('propagates boundary cancellation instead of treating it as a recoverable lookup failure', async () => {
  const controller = new AbortController(); mocks.province.mockImplementation(async () => {
    controller.abort(); throw new Error('cancelled')
  }); expect((await reverse(position, controller.signal)).error.message).toBe('cancelled')
})
