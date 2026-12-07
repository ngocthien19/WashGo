import { expect, it, vi } from 'vitest'
import { CHATBOT_CONFIG } from '../config/constants'
import { beginInteraction, blocksInteraction, getInteractionCount, getInteractionCancel, subscribeInteractions } from './interactionLock'

it.each(['/first-message', '/conversation-id/messages'])('keeps AI reply %s local to the chatbox', action => {
  const url = `${CHATBOT_CONFIG.ENDPOINT}${action}`
  expect(blocksInteraction({ method: 'post', url })).toBe(false)
  expect(blocksInteraction({ method: 'POST', url: `${url}?retry=true` })).toBe(false)
  expect(blocksInteraction({ method: 'delete', url })).toBe(true)
})

it.each(['/conversation-id', '/first-message/extra', '/conversation-id/messages/extra'])('still locks other chatbot mutations %s', action => {
  expect(blocksInteraction({ method: 'post', url: `${CHATBOT_CONFIG.ENDPOINT}${action}` })).toBe(true)
})

it('keeps overlapping work locked until every lease settles; release is idempotent', () => {
  const notify = vi.fn(), cancel = vi.fn()
  const unsubscribe = subscribeInteractions(notify)
  const first = beginInteraction({ cancel })
  expect(getInteractionCancel()).toBe(cancel)
  const second = beginInteraction()
  expect(getInteractionCount()).toBe(2)
  expect(getInteractionCancel()).toBeUndefined()
  first(); first()
  expect(getInteractionCount()).toBe(1)
  second()
  expect(getInteractionCount()).toBe(0)
  expect(notify).toHaveBeenCalledTimes(4)
  unsubscribe()
})

it.each(['/auth/login', '/auth/google', '/files/videos', '/payment/orders/id/checkout', '/rating/id/publish', '/merchant-profile/update-requests', '/wash-order/id/shipper-collect', '/notification/read-all'])('locks submitted action %s', url => {
  expect(blocksInteraction({ method: 'post', url })).toBe(true)
})

it.each(['/wash-order/filter', '/shipper-tasks/summary', '/wash-order/mine', '/wash-order/apply-voucher', '/finance/revenue-report', '/finance/settlements/quote', '/shipper/id/tasks', '/wash-order/id/actuals/preview'])('keeps background read/quote %s interactive', url => {
  expect(blocksInteraction({ method: 'post', url })).toBe(false)
  expect(blocksInteraction({ method: 'get', url })).toBe(false)
  expect(blocksInteraction({ method: 'delete', url })).toBe(true)
})
