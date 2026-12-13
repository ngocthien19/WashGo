import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useImperativeHandle } from 'react'
import i18n from '~/i18n'
import { LOCKER_MAP } from '~/utils/config/constants'
import LockerMap from './LockerMap'
const state = vi.hoisted(() => ({
  tiles: null,
  map: {
    invalidateSize: vi.fn(),
    getContainer: () => document.body,
    setView: vi.fn(),
    fitBounds: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn()
  },
  open: vi.fn(),
  close: vi.fn()
}))
vi.mock('react-leaflet', () => ({
  MapContainer: ({
    children
  }) => (
    <div>
      {children}
    </div>
  ),
  TileLayer: ({
    eventHandlers
  }) => {
    state.tiles = eventHandlers
    return null
  },
  Marker: ({
    ref,
    children,
    alt,
    eventHandlers
  }) => {
    useImperativeHandle(ref, () => ({
      getElement: () => null,
      openPopup: state.open,
      closePopup: state.close
    }))
    return (
      <div>
        <button
          aria-label={alt}
          onClick={eventHandlers.click}
        >
          Marker
        </button>
        {children}
      </div>
    )
  },
  CircleMarker: ({
    children
  }) => (
    <div>
      {children}
    </div>
  ),
  Popup: ({
    children
  }) => (
    <div>
      {children}
    </div>
  ),
  Tooltip: ({
    children
  }) => (
    <span>
      {children}
    </span>
  ),
  useMap: () => state.map
}))
const lockers = [{
  id: 'one',
  name: 'First locker',
  latitude: 10,
  longitude: 106,
  address: 'Test address',
  availableSlotCount: 4
}, {
  id: 'two',
  name: 'Second locker',
  latitude: 11,
  longitude: 107,
  availableSlotCount: 0
}]
beforeEach(async () => {
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
})
afterEach(() => vi.useRealTimers())
it('renders valid locations, selects markers and exposes directions to the correct place', () => {
  const select = vi.fn()
  render(<LockerMap
    lockers={[...lockers, {
      id: 'bad',
      name: 'Invalid locker'
    }]}
    selectedId="one"
    onSelect={select}
  />)
  expect(screen.queryByText('Invalid locker')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('customer.location') + 'Second locker'
  }))
  expect(select).toHaveBeenCalledWith('two')
  expect(state.map.setView).toHaveBeenCalledWith([10, 106], LOCKER_MAP.ZOOM, {
    animate: false
  })
  expect(screen.getAllByRole('link')[0]).toHaveAttribute('href', expect.stringContaining('10'))
  expect(state.open).toHaveBeenCalled()
})
it('fits all locations with the opted-in user position and supports returning to GPS', () => {
  render(<LockerMap
    lockers={lockers}
    position={{
      latitude: 12,
      longitude: 108
    }}
    fitPosition
  />)
  expect(state.map.fitBounds).toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('customer.backToMyLocation')
  }))
  expect(state.map.setView).toHaveBeenCalledWith([12, 108], LOCKER_MAP.ZOOM, {
    animate: false
  })
  expect(screen.getByText(i18n.t('customer.yourLocation'))).toBeInTheDocument()
})
it('does not invent coordinates and supports a map containing only the user location', () => {
  const view = render(<LockerMap lockers={[]} />)
  expect(screen.getByText(i18n.t('customer.lockerCoordinatesAreNotAvailableYet'))).toBeInTheDocument()
  view.rerender(<LockerMap
    lockers={[]}
    position={{
      latitude: 10,
      longitude: 106
    }}
  />)
  expect(screen.getByRole('region', {
    name: i18n.t('customer.lockerLocationMap')
  })).toBeInTheDocument()
})
it('reports tile errors, retries and clears the error after a successful load', () => {
  render(<LockerMap lockers={lockers} />)
  act(() => state.tiles.tileerror())
  fireEvent.click(screen.getByRole('button', {
    name: i18n.t('customer.reloadMap')
  }))
  act(() => {
    state.tiles.loading()
    state.tiles.tileload()
    state.tiles.load()
  })
  expect(screen.queryByText(i18n.t('customer.theMapBackgroundCouldNotLoadTryAgainOr'))).not.toBeInTheDocument()
})
it('reports stalled tiles without discarding the usable location list', async () => {
  vi.useFakeTimers()
  render(<LockerMap
    lockers={lockers}
    showAvailability={false}
    openSelectedPopup={false}
  />)
  await act(async () => vi.advanceTimersByTimeAsync(LOCKER_MAP.TILE_TIMEOUT_MS))
  expect(screen.getByText(i18n.t('customer.theMapBackgroundCouldNotLoadTryAgainOr'))).toBeInTheDocument()
  expect(screen.getByText('First locker')).toBeInTheDocument()
})
