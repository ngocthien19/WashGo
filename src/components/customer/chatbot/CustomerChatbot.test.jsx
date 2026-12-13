import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { customerChatbotApi as api } from '~/apis/customer/customerChatbotApi'
import { CHATBOT_CONFIG as CONFIG } from '~/utils/config/constants'
import CustomerChatbot from './CustomerChatbot'
vi.mock('react-redux', () => ({ useSelector: fn => fn({ auth: { user: { id: 'customer', fullName: 'Test Customer' } } }) }))
vi.mock('~/apis/customer/customerChatbotApi', async original => ({ ...await original(), customerChatbotApi: { conversations: vi.fn(), messages: vi.fn(), send: vi.fn(), lookup: vi.fn(), remove: vi.fn() } }))
const empty = { items: [], hasMore: false, nextCursor: null }
const item = { id: 'conversation', title: 'My previous question', createdAt: '2026-12-01T00:00:00Z' }
const turn = (requestId, status = CONFIG.COMPLETED) => ({ conversationId: item.id, messageId: 'message', requestId, status, answer: 'Here is your answer', cards: [], sources: [] })
const button = key => screen.getByRole('button', { name: i18n.t(`chatbot.${key}`), exact: true })
const mount = (path = '/') => render(<MemoryRouter initialEntries={[path]}>
  <CustomerChatbot onOpenTerms={vi.fn()} />
</MemoryRouter>)
const open = async () => {
  fireEvent.click(button('open')); await screen.findByRole('dialog')
}
const send = async (message = 'How does laundry work?') => {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: message } }); fireEvent.click(button('send')); await act(async () => {})
}
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en')
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 }); window.scrollTo = vi.fn()
  api.conversations.mockResolvedValue(empty); api.messages.mockResolvedValue(empty); api.remove.mockResolvedValue()
  api.send.mockImplementation(async (id, payload) => turn(payload.requestId))
  api.lookup.mockImplementation(async (id, requestId) => turn(requestId))
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: vi.fn(success => success({ coords: { latitude: 10.7, longitude: 106.7 } })) } })
})
it('loads history only when opened, rejects empty messages silently, and reuses the open widget', async () => {
  mount(); expect(api.conversations).not.toHaveBeenCalled(); await open()
  expect(api.conversations).toHaveBeenCalledOnce(); expect(button('send')).toBeDisabled()
  fireEvent.submit(document.querySelector('form')); await act(async () => {})
  expect(api.send).not.toHaveBeenCalled(); expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  fireEvent.click(button('close')); await open(); expect(api.conversations).toHaveBeenCalledOnce()
})
it('fills a suggested prompt and displays the answer with the user message', async () => {
  mount(); await open(); fireEvent.click(screen.getByRole('button', { name: i18n.t('chatbot.suggestions.services') }))
  expect(screen.getByRole('textbox')).toHaveValue(i18n.t('chatbot.suggestions.services'))
  fireEvent.click(button('send'))
  expect(await screen.findByText('Here is your answer')).toBeInTheDocument()
  expect(screen.getByRole('textbox')).toHaveValue('')
  expect(api.send.mock.calls[0][1].context).toEqual({})
})
it('locks only the composer during a send and allows starting a new conversation afterwards', async () => {
  let complete; api.send.mockImplementation((id, payload) => new Promise(resolve => {
    complete = () => resolve(turn(payload.requestId))
  }))
  mount(); await open(); await send()
  expect(screen.getByRole('textbox')).toBeDisabled(); expect(button('new')).toBeDisabled()
  fireEvent.submit(document.querySelector('form')); expect(api.send).toHaveBeenCalledOnce()
  await act(async () => complete())
  expect(screen.getByRole('textbox')).toBeEnabled()
  fireEvent.click(button('new')); expect(screen.queryByText('Here is your answer')).not.toBeInTheDocument()
  expect(screen.getByText(i18n.t('chatbot.welcome'))).toBeInTheDocument()
})
it('shares GPS and a selected order only after explicit opt-in and can turn them off', async () => {
  const orderId = '11111111-1111-4111-8111-111111111111'
  mount(`/customer/orders/${orderId}`); await open()
  expect(navigator.geolocation.getCurrentPosition).not.toHaveBeenCalled()
  fireEvent.click(button('shareLocation')); await waitFor(() => expect(button('locationShared')).toHaveAttribute('aria-pressed', 'true'))
  fireEvent.click(button('useOrder')); await send()
  expect(api.send.mock.calls[0][1].context).toEqual({ location: { latitude: 10.7, longitude: 106.7 }, selectedOrderId: orderId })
  await screen.findByText('Here is your answer')
  fireEvent.click(button('locationShared')); fireEvent.click(button('useOrder')); await send('Another question')
  expect(api.send.mock.calls[1][1].context).toEqual({})
})
it('shows location permission errors without sending or automatically retrying', async () => {
  navigator.geolocation.getCurrentPosition.mockImplementation((success, failure) => failure({ code: 1 }))
  mount(); await open(); fireEvent.click(button('shareLocation'))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(api.send).not.toHaveBeenCalled(); expect(navigator.geolocation.getCurrentPosition).toHaveBeenCalledOnce()
})
it('pages history, opens messages and confirms deletion before removing a conversation', async () => {
  api.conversations.mockResolvedValueOnce({ items: [item], hasMore: true, nextCursor: 'next' }).mockResolvedValue(empty)
  api.messages.mockResolvedValue({ items: [{ id: 'old', role: 1, content: 'Previous message' }], hasMore: false })
  mount(); await open(); fireEvent.click(button('history')); await screen.findByText(item.title)
  fireEvent.click(button('more')); await waitFor(() => expect(api.conversations).toHaveBeenLastCalledWith('next'))
  fireEvent.click(screen.getByText(item.title)); expect(await screen.findByText('Previous message')).toBeInTheDocument()
  fireEvent.click(button('history')); fireEvent.click(button('delete'))
  expect(api.remove).not.toHaveBeenCalled()
  fireEvent.click(button('cancel')); expect(api.remove).not.toHaveBeenCalled()
  fireEvent.click(button('delete')); fireEvent.click(screen.getAllByRole('button', { name: i18n.t('chatbot.delete'), exact: true }).at(-1))
  await waitFor(() => expect(api.remove).toHaveBeenCalledWith(item.id))
  expect(screen.queryByText(item.title)).not.toBeInTheDocument()
})
it('recovers history and message read errors without losing the ability to retry', async () => {
  api.conversations.mockRejectedValueOnce({ response: { status: 429 } }).mockResolvedValue({ ...empty, items: [item] })
  api.messages.mockRejectedValueOnce({ response: { status: 400, data: { meta: { code: 'InvalidCursor' } } } }).mockResolvedValue(empty)
  mount(); await open(); fireEvent.click(button('history'))
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('chatbot.quotaError'))
  fireEvent.click(button('refresh')); await screen.findByText(item.title); fireEvent.click(screen.getByText(item.title))
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('chatbot.cursorError'))
  fireEvent.click(button('refresh')); await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  expect(api.messages).toHaveBeenLastCalledWith(item.id, null)
})
it('checks a processing turn using its request ID instead of sending another message', async () => {
  api.send.mockImplementation(async (id, payload) => turn(payload.requestId, CONFIG.PROCESSING))
  mount(); await open(); await send()
  expect(await screen.findByText(i18n.t('chatbot.processing'))).toBeInTheDocument()
  fireEvent.click(button('check')); await screen.findByText('Here is your answer')
  expect(api.send).toHaveBeenCalledOnce(); expect(api.lookup).toHaveBeenCalledWith(item.id, api.send.mock.calls[0][1].requestId)
})
it('offers editing of a definitely rejected question instead of replaying it automatically', async () => {
  api.send.mockRejectedValue({ response: { status: 429 } })
  mount(); await open(); await send('Please help')
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('chatbot.editRetry') }))
  expect(screen.getByRole('textbox')).toHaveValue('Please help'); expect(api.send).toHaveBeenCalledOnce()
})
it('provides scoped scroll controls and hides the page control while the widget is open', async () => {
  mount(); Object.defineProperty(window, 'scrollY', { configurable: true, value: 500 }); fireEvent.scroll(window)
  fireEvent.click(button('toTop')); expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
  await open(); expect(screen.queryByRole('button', { name: i18n.t('chatbot.toTop') })).not.toBeInTheDocument()
  const area = screen.getByRole('region', { name: i18n.t('chatbot.messages') })
  Object.defineProperties(area, { scrollHeight: { configurable: true, value: 1000 }, clientHeight: { configurable: true, value: 200 }, scrollTop: { configurable: true, writable: true, value: 100 } })
  fireEvent.scroll(area)
  fireEvent.click(button('toBottom')); expect(area.scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: 'smooth' })
  expect(within(area).getByText(i18n.t('chatbot.welcome'))).toBeInTheDocument()
})
