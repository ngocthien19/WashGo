import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { addressApi } from '~/apis/location/addressApi'
import useGeolocation from '~/hooks/useGeolocation'
import { ADDRESS_MAP, LOCKER_MAP } from '~/utils/config/constants'
import AddressPickerDialog from './AddressPickerDialog'
const leaflet = vi.hoisted(() => ({ events: null, tiles: null, map: { invalidateSize: vi.fn(), getContainer: () => document.body, getCenter: () => ({ lat: 10, lng: 106 }), setView: vi.fn(), zoomIn: vi.fn(), zoomOut: vi.fn() } }))
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => (
    <div>
      {children}
    </div>
  ),
  TileLayer: ({ eventHandlers }) => {
    leaflet.tiles = eventHandlers; return null
  },
  CircleMarker: ({ children }) => (
    <div>
      {children}
    </div>
  ), Tooltip: ({ children }) => (
    <span>
      {children}
    </span>
  ),
  useMapEvents: events => {
    leaflet.events = events; return leaflet.map
  }, useMap: () => leaflet.map
}))
vi.mock('~/apis/location/addressApi', () => ({ addressApi: { reverse: vi.fn() } }))
vi.mock('~/hooks/useGeolocation', () => ({ default: vi.fn() }))
const point = { latitude: 10, longitude: 106 }
let location
beforeEach(async () => {
  vi.clearAllMocks(); await i18n.changeLanguage('en'); location = { position: null, locating: false, locationError: '', requestLocation: vi.fn().mockResolvedValue(point) }; useGeolocation.mockReturnValue(location)
  addressApi.reverse.mockResolvedValue({ address: '123 Test Street', city: 'Test City', boundaryStatus: 'matched' })
})
afterEach(() => vi.useRealTimers())
const mount = () => {
  const cb = { onClose: vi.fn(), onApply: vi.fn() }; const view = render(<AddressPickerDialog {...cb} />); return { ...view, ...cb }
}
const center = () => fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.addressMap.pickCenter') }))
const flush = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ADDRESS_MAP.DEBOUNCE_MS)
  })
}
it('looks up only a selected point and applies the resolved address with coordinates', async () => {
  vi.useFakeTimers(); const cb = mount(); expect(addressApi.reverse).not.toHaveBeenCalled(); expect(screen.getByRole('button', { name: i18n.t('customer.addressMap.apply') })).toBeDisabled()
  center(); await flush(); expect(screen.getByText('123 Test Street')).toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.addressMap.apply') })); expect(cb.onApply).toHaveBeenCalledWith(expect.objectContaining({ address: '123 Test Street', position: point }))
})
it('aborts a previous lookup and ignores a late response when selecting another point', async () => {
  vi.useFakeTimers(); let first; addressApi.reverse.mockImplementationOnce(() => new Promise(resolve => {
    first = resolve
  }))
  mount(); center(); await flush(); const signal = addressApi.reverse.mock.calls[0][1]
  act(() => leaflet.events.click({ latlng: { lat: 11, lng: 107 } })); await flush(); expect(signal.aborted).toBe(true)
  await act(async () => first({ address: 'Stale address' })); expect(screen.queryByText('Stale address')).not.toBeInTheDocument(); expect(screen.getByText('123 Test Street')).toBeInTheDocument()
})
it.each(['customer.addressMap.lookupError', 'unexpected network error'])('allows retry after geocoding error: %s', async message => {
  vi.useFakeTimers(); addressApi.reverse.mockRejectedValueOnce(new Error(message)); mount(); center(); await flush(); expect(screen.getByRole('button', { name: i18n.t('customer.addressMap.apply') })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: i18n.t('common.tryAgain') })); await flush(); expect(screen.getByText('123 Test Street')).toBeInTheDocument()
})
it.each(['error', 'unavailable'])('shows province boundary warning %s and permits address review', async boundaryStatus => {
  vi.useFakeTimers(); addressApi.reverse.mockResolvedValue({ address: 'Test address', boundaryStatus }); mount(); center(); await flush()
  expect(screen.getByText(i18n.t(`customer.addressMap.${boundaryStatus === 'error' ? 'boundaryError' : 'boundaryUnavailable'}`))).toBeInTheDocument(); expect(screen.getByRole('button', { name: i18n.t('customer.addressMap.apply') })).toBeEnabled()
})
it('asks for GPS only on request and focuses the selected position', async () => {
  const cb = mount(); expect(location.requestLocation).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.useMyLocation') })); await waitFor(() => expect(leaflet.map.setView).toHaveBeenCalledWith([10, 106], LOCKER_MAP.ZOOM, { animate: false })); cb.unmount()
})
it('does not override a manual selection with a late GPS response', async () => {
  let finish; location.requestLocation.mockImplementation(() => new Promise(resolve => {
    finish = resolve
  })); const cb = mount(); fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.useMyLocation') })); center(); await act(async () => finish({ latitude: 12, longitude: 108 })); expect(leaflet.map.setView).not.toHaveBeenCalled(); cb.unmount()
})
it('cancels outstanding lookups when the dialog unmounts', async () => {
  vi.useFakeTimers(); addressApi.reverse.mockReturnValue(new Promise(() => {})); const cb = mount(); center(); await flush(); cb.unmount(); expect(addressApi.reverse.mock.calls[0][1].aborted).toBe(true)
})
it('supports map zoom controls and closing without applying', () => {
  const cb = mount(); fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.zoomIn') })); fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.zoomOut') })); expect(leaflet.map.zoomIn).toHaveBeenCalled(); expect(leaflet.map.zoomOut).toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.addressMap.cancel') })); expect(cb.onClose).toHaveBeenCalled(); expect(cb.onApply).not.toHaveBeenCalled()
})
it('reports unavailable map tiles and retries the tile source', () => {
  mount(); act(() => leaflet.tiles.tileerror()); expect(screen.getByText(i18n.t('customer.addressMap.tileError'))).toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: i18n.t('common.tryAgain') })); expect(screen.queryByText(i18n.t('customer.addressMap.tileError'))).not.toBeInTheDocument(); act(() => leaflet.tiles.tileload())
})
