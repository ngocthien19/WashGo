import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import useOrderRealtime from '~/hooks/useOrderRealtime'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { expect, it, vi } from 'vitest'
import NotificationProvider from './NotificationProvider'
import { useNotifications } from './NotificationContext'
import { notificationHref } from './notificationModel'
import { NOTIFICATION_CONFIG } from '~/utils/config/constants'
import { notify } from '~/utils/notifications/notifications'

vi.mock('~/utils/notifications/notifications', () => ({ notify: { info: vi.fn() } }))

const mock = vi.hoisted(() => ({ handlers: {}, unread: vi.fn(), start: vi.fn(async () => {}), stop: vi.fn(async () => {}), options: null, reconnected: null }))
vi.mock('~/apis/notifications/notificationApi', () => ({
  notificationApi: { unread: mock.unread },
  isNotification: (item) => Boolean(item?.id)
}))
vi.mock('@microsoft/signalr', () => ({
  LogLevel: { None: 6 },
  HubConnectionBuilder: class {
    withUrl(url, options) {
      mock.options = options; return this
    }
    configureLogging() {
      return this
    }
    withAutomaticReconnect() {
      return this
    }
    build() {
      return {
        on: (name, callback) => {
          mock.handlers[name] = callback
        },
        off: (name) => {
          delete mock.handlers[name]
        },
        start: mock.start, stop: mock.stop,
        onreconnecting: () => {}, onclose: () => {},
        onreconnected: (callback) => {
          mock.reconnected = callback
        }
      }
    }
  }
}))
function Status() {
  const { unread, live } = useNotifications()
  return (
    <p>
      {String(live)}
      :
      {unread}
    </p>
  )
}
function FilePickerDraft() {
  const revision = useOrderRealtime()
  return (
    <>
      <output data-testid="order-revision">
        {revision}
      </output>
      <input
        type="file"
        aria-label="Choose media"
      />
      <textarea
        aria-label="Draft"
        defaultValue="Keep this draft"
      />
    </>
  )
}

it.each(['Customer', 'Admin', 'Merchant', 'Shipper'])('keeps %s data and drafts stable on file picker, tab and application focus changes', async role => {
  vi.useFakeTimers()
  mock.start.mockResolvedValue()
  mock.unread.mockResolvedValue(2)
  const store = configureStore({ reducer: { auth: (state = { user: { id: `file-${role}`, role }, accessToken: 'token' }) => state } })
  let view
  try {
    view = render(<Provider store={store}>
      <NotificationProvider>
        <FilePickerDraft />
      </NotificationProvider>
    </Provider>)
    await act(async () => {})
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250)
    })
    const before = mock.unread.mock.calls.length
    const revision = screen.getByTestId('order-revision').textContent
    const draft = screen.getByRole('textbox', { name: 'Draft' })
    for (const eventType of ['cancel', 'change']) {
      fireEvent.click(screen.getByLabelText('Choose media'))
      act(() => {
        // Both browser event orderings must leave the same form intact.
        if (eventType === 'cancel') {
          screen.getByLabelText('Choose media').dispatchEvent(new Event(eventType, { bubbles: true }))
        }
        window.dispatchEvent(new Event('focus'))
        if (eventType === 'change') {
          screen.getByLabelText('Choose media').dispatchEvent(new Event(eventType, { bubbles: true }))
        }
      })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(250)
      })
      expect(mock.unread.mock.calls.length).toBe(before)
      expect(screen.getByTestId('order-revision')).toHaveTextContent(revision)
      expect(screen.getByRole('textbox', { name: 'Draft' })).toBe(draft)
      expect(draft).toHaveValue('Keep this draft')
    }
    act(() => {
      window.dispatchEvent(new Event('blur'))
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      document.dispatchEvent(new Event('visibilitychange'))
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new Event('focus'))
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250)
    })
    expect(mock.unread.mock.calls.length).toBe(before)
    expect(screen.getByTestId('order-revision').textContent).toBe(revision)
    act(() => mock.reconnected())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250)
    })
    expect(mock.unread.mock.calls.length).toBeGreaterThan(before)
    expect(screen.getByTestId('order-revision').textContent).not.toBe(revision)
  } finally {
    view?.unmount()
    vi.restoreAllMocks()
    vi.useRealTimers()
  }
})
it('reconciles counts on realtime events and reconnect, uses current token and cleans up', async () => {
  mock.unread.mockResolvedValue(2)
  const store = configureStore({ reducer: { auth: (state = { user: { id: 'a' }, accessToken: 'old' }, action) => action.type === 'token' ? { ...state, accessToken: 'new' } : state } })
  const view = render(<Provider store={store}>
    <NotificationProvider>
      <Status />
    </NotificationProvider>
  </Provider>)
  await screen.findByText('true:2')
  expect(notify.info).not.toHaveBeenCalled()
  expect(mock.options.accessTokenFactory()).toBe('old')
  act(() => store.dispatch({ type: 'token' }))
  expect(mock.options.accessTokenFactory()).toBe('new')
  mock.unread.mockResolvedValue(3)
  const incoming = { id: 'new', title: 'Laundry ready', isRead: false, type: 8 }
  act(() => mock.handlers.notification(incoming))
  await screen.findByText('true:3')
  expect(notify.info).toHaveBeenCalledExactlyOnceWith('customer.notification.incoming', { title: 'Laundry ready' }, expect.objectContaining({ id: 'notification-new' }))
  act(() => mock.handlers.notification(incoming))
  act(() => mock.handlers.notification({ ...incoming, id: 'already-read', isRead: true }))
  expect(notify.info).toHaveBeenCalledTimes(1)
  act(() => mock.handlers.notificationState({ action: 'deleted', ids: ['deleted-before-push'], unreadCount: 3 }))
  act(() => mock.handlers.notification({ ...incoming, id: 'deleted-before-push' }))
  expect(notify.info).toHaveBeenCalledTimes(1)
  mock.unread.mockResolvedValue(0)
  act(() => mock.handlers.notificationState({ action: 'readAll', ids: [], unreadCount: 0 }))
  await screen.findByText('true:0')
  expect(notify.info).toHaveBeenCalledTimes(1)
  act(() => mock.reconnected())
  await screen.findByText('true:0')
  act(() => mock.handlers.notification(incoming))
  expect(notify.info).toHaveBeenCalledTimes(1)
  view.unmount()
  await waitFor(() => expect(mock.stop).toHaveBeenCalled())
  expect(mock.handlers.notification).toBeUndefined()
  expect(mock.handlers.notificationState).toBeUndefined()
  expect(mock.handlers.orderChanged).toBeUndefined()
  expect(mock.handlers.orderScopeChanged).toBeUndefined()
})
it('routes only supported internal targets with valid identifiers', () => {
  const id = '11111111-1111-4111-8111-111111111111'
  expect(notificationHref({ linkType: 'order', linkId: id })).toBe(`/orders/${id}`)
  expect(notificationHref({ linkType: 'incident', linkId: id })).toBe(`/complaints/${id}`)
  expect(notificationHref({ linkType: 'https://example.com', linkId: id })).toBeNull()
  expect(notificationHref({ linkType: 'order', linkId: '../profile' })).toBeNull()
})

it('refreshes a visible Admin inbox when realtime is unavailable without announcing historical items', async () => {
  vi.useFakeTimers()
  notify.info.mockClear()
  mock.start.mockRejectedValue(new Error('Hub unavailable'))
  mock.unread.mockResolvedValue(1)
  const store = configureStore({ reducer: { auth: (state = { user: { id: 'admin', role: 'Admin' }, accessToken: 'token' }) => state } })
  let view
  try {
    view = render(<Provider store={store}>
      <NotificationProvider>
        <Status />
      </NotificationProvider>
    </Provider>)
    await act(async () => {})
    const before = mock.unread.mock.calls.length
    act(() => {
      window.dispatchEvent(new Event('focus'))
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250)
    })
    expect(mock.unread.mock.calls.length).toBe(before)
    mock.unread.mockResolvedValue(2)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(NOTIFICATION_CONFIG.RETRY_MS)
    })
    expect(mock.unread.mock.calls.length).toBeGreaterThan(before)
    expect(screen.getByText('false:2')).toBeInTheDocument()
    expect(notify.info).not.toHaveBeenCalled()
  } finally {
    view?.unmount()
    mock.start.mockResolvedValue()
    vi.useRealTimers()
  }
})
