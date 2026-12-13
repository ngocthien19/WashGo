import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { notificationApi as api } from '~/apis/notifications/notificationApi'
import { USER_ROLES } from '~/utils/config/constants'
import { NotificationContext } from './NotificationContext'
import NotificationInbox from './NotificationInbox'
import NotificationCenter from './NotificationCenter'
vi.mock('~/apis/notifications/notificationApi', () => ({ notificationApi: { list: vi.fn(), filter: vi.fn(), read: vi.fn(), readAll: vi.fn(), remove: vi.fn(), removeAll: vi.fn(), categoryCounts: vi.fn() } }))
vi.mock('~/apis/notifications/notificationOrders', async original => ({ ...await original(), resolveNotificationOrders: vi.fn(async rows => rows), isStorageNotification: () => false }))
vi.mock('~/utils/notifications/notifications', () => ({ notify: { error: vi.fn() } }))
const row = { id: 'notification-1', title: 'Order ready for pickup', content: 'Please collect your items', isRead: false, createdOn: 1793923200, type: 1, linkType: 'order', linkId: '11111111-1111-4111-8111-111111111111' }
const page = patch => ({ list: [row], total: 1, currentPage: 1, totalPages: 1, ...patch })
let context
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); vi.stubGlobal('IntersectionObserver', class {
    observe() {} unobserve() {} disconnect() {}
  }); api.list.mockResolvedValue(page()); api.filter.mockResolvedValue(page()); api.categoryCounts.mockResolvedValue([]); for (const key of ['read', 'readAll', 'remove', 'removeAll']) {
    api[key].mockResolvedValue({})
  } context = { role: USER_ROLES.MERCHANT, revision: 0, unread: 1, refresh: vi.fn(), suppress: vi.fn(), resolveHref: () => '/target' }
})
const mount = (props = {}, center = false) => {
  const cb = { onNavigate: vi.fn(), onChange: vi.fn(), onCounts: vi.fn() }; render(<MemoryRouter>
    <NotificationContext.Provider value={context}>
      {center ? <NotificationCenter {...props} /> : (
        <NotificationInbox
          {...cb}
          {...props}
        />
      )}
    </NotificationContext.Provider>
  </MemoryRouter>); return cb
}
const ready = () => screen.findByText(row.content)
const button = key => screen.getByRole('button', { name: i18n.t(`customer.notification.${key}`), exact: true })
it.each(Object.values(USER_ROLES))('loads notification content for %s without exposing mutation controls as navigation', async role => {
  context.role = role; mount(); await ready(); expect(screen.getByText(row.content)).toBeInTheDocument(); expect(api.read).not.toHaveBeenCalled(); expect(api.remove).not.toHaveBeenCalled()
})
it('retries a failed list and leaves the current page usable', async () => {
  api.list.mockRejectedValueOnce(new Error('common.somethingWentWrongPleaseTryAgain')); mount(); expect(await screen.findByRole('alert')).toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: i18n.t('common.tryAgain') })); await ready(); expect(api.list).toHaveBeenCalledTimes(2)
})
it('marks an unread notification read before navigating, even if marking fails', async () => {
  api.read.mockRejectedValueOnce(new Error('offline')); const cb = mount(); await ready(); fireEvent.click(button('viewDetails')); await waitFor(() => expect(cb.onNavigate).toHaveBeenCalledOnce()); expect(api.read).toHaveBeenCalledWith(row.id); expect(context.refresh).toHaveBeenCalledOnce()
})
it('opens an already read item without another mutation', async () => {
  api.list.mockResolvedValue(page({ list: [{ ...row, isRead: true }] })); const cb = mount(); await ready(); fireEvent.click(button('viewDetails')); expect(cb.onNavigate).toHaveBeenCalledOnce(); expect(api.read).not.toHaveBeenCalled(); expect(context.suppress).toHaveBeenCalledWith([row.id])
})
it('moves back a page when marking the last unread item read', async () => {
  const cb = mount({ page: 2, unreadOnly: true }); await ready(); fireEvent.click(button('markRead')); await waitFor(() => expect(cb.onChange).toHaveBeenCalledWith({ page: 1, unreadOnly: true })); expect(context.suppress).toHaveBeenCalledWith([row.id], undefined)
})
it('moves back when deleting the only item on the last page', async () => {
  const cb = mount({ page: 2 }); await ready(); fireEvent.click(button('delete')); await waitFor(() => expect(cb.onChange).toHaveBeenCalledWith({ page: 1, unreadOnly: false })); expect(api.remove).toHaveBeenCalledWith(row.id)
})
it('reads all and resets to the first page with an all-items suppression timestamp', async () => {
  const cb = mount({ page: 2 }); await ready(); fireEvent.click(button('readAll')); await waitFor(() => expect(cb.onChange).toHaveBeenCalledWith({ page: 1, unreadOnly: false })); expect(context.suppress).toHaveBeenCalledWith([], expect.any(Number)); expect(api.readAll).toHaveBeenCalledOnce()
})
it('requires confirmation to delete all notifications', async () => {
  const cb = mount(); await ready(); fireEvent.click(button('deleteAll')); expect(api.removeAll).not.toHaveBeenCalled(); const dialog = await screen.findByRole('dialog'); fireEvent.click(within(dialog).getByRole('button', { name: i18n.t('customer.notification.deleteAll') })); await waitFor(() => expect(cb.onChange).toHaveBeenCalledWith({ page: 1, unreadOnly: false })); expect(api.removeAll).toHaveBeenCalledOnce()
})
it('serializes repeated read-all actions while the first request is pending', async () => {
  let complete; api.readAll.mockImplementation(() => new Promise(resolve => {
    complete = resolve
  })); mount(); await ready(); fireEvent.click(button('readAll')); expect(button('readAll')).toBeDisabled(); fireEvent.click(button('readAll')); expect(api.readAll).toHaveBeenCalledOnce(); complete({}); await waitFor(() => expect(button('readAll')).toBeEnabled())
})
it('passes server-side filters and reports category counts back to its parent', async () => {
  const counts = [{ type: 1, total: 1 }]; api.filter.mockResolvedValue(page({ counts })); const filters = { keyword: 'pickup' }; const cb = mount({ filters, showResultCount: true }); await ready(); expect(api.filter).toHaveBeenCalledWith({ ...filters, page: 1, unreadOnly: false }, expect.any(AbortSignal)); expect(cb.onCounts).toHaveBeenCalledWith(counts)
})
it.each([false, true])('keeps unread filtering in the notification center, advanced=%s', async advanced => {
  mount({ advanced }, true); await ready(); fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.notification.unread'), exact: true })); await waitFor(() => expect((advanced ? api.filter : api.list).mock.calls.at(-1)[advanced ? 0 : 1]).toEqual(advanced ? expect.objectContaining({ unreadOnly: true, page: 1 }) : true))
})
it('supports the compact feed without the full inbox toolbar', async () => {
  mount({ compact: true }); await ready(); expect(screen.queryByRole('button', { name: i18n.t('customer.notification.readAll') })).not.toBeInTheDocument(); expect(api.list).toHaveBeenCalledWith(1, false, expect.any(AbortSignal))
})
