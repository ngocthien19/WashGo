import { CHATBOT_CONFIG } from '../config/constants'

// Leases allow one action to span multiple HTTP requests (e.g. Google fallback).
const operations = new Map()
const listeners = new Set()
const emit = () => listeners.forEach(listener => listener())
export const getInteractionCount = () => operations.size
export const subscribeInteractions = listener => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const getInteractionCancel = () => operations.size === 1 ? [...operations.values()][0]?.cancel : undefined
export function beginInteraction(options = {}) {
  const token = Symbol()
  operations.set(token, options)
  emit()
  return () => {
    if (operations.delete(token)) {
      emit()
    }
  }
}

// These POSTs read/filter/quote data; background refreshes must not freeze the UI.
const readPostEndings = /\/(filter|summary|preview|quote|mine|history|paged|revenue-report|tasks|plan|auto-suggest|column-distinct-values|apply-voucher)\/?$/
export function blocksInteraction(config) {
  const method = (config.method || 'get').toLowerCase()
  if (['get', 'head', 'options'].includes(method)) {
    return false
  }
  const path = new URL(config.url, 'http://washgo.local').pathname
  // Chat replies use the chatbox's own pending state, without freezing the page.
  if (method === 'post' && path.startsWith(`${CHATBOT_CONFIG.ENDPOINT}/`)) {
    const action = path.slice(CHATBOT_CONFIG.ENDPOINT.length)
    if (action === '/first-message' || /^\/[^/]+\/messages$/.test(action)) {
      return false
    }
  }
  return method !== 'post' || !readPostEndings.test(path)
}
