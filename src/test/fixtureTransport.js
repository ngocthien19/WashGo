import axios from 'axios'
import authorizedAxios from '~/utils/http/authorizedAxios'

// Reuse the same contract fixtures as browser tests. Every request is handled in
// memory; an unmatched request fails here and can never reach a backend.
export function fixtureTransport() {
  const handlers = []
  const calls = []
  const previous = authorizedAxios.defaults.adapter
  const page = {
    addInitScript: async () => {},
    route: async (pattern, handler) => handlers.push({ pattern, handler })
  }
  authorizedAxios.defaults.adapter = async config => {
    const url = new URL(config.url.replace(/^\//, ''), 'http://fixture.test/api/')
    for (const [key, value] of Object.entries(config.params || {})) {
      if (value != null) {
        url.searchParams.set(key, String(value))
      }
    }
    const body = config.data
    const method = config.method.toUpperCase()
    const request = {
      url: () => url.href, method: () => method,
      headers: () => Object.fromEntries(Object.entries(config.headers).map(([key, value]) => [key.toLowerCase(), value])),
      postData: () => body,
      postDataJSON: () => typeof body === 'string' ? JSON.parse(body) : body,
      postDataBuffer: () => Buffer.from(body || '')
    }
    calls.push({ path: url.pathname.replace(/^\/api/, ''), method, body: request.postDataJSON(), signal: config.signal })
    let response
    const route = {
      request: () => request,
      fulfill: async ({ json, body: raw, status = 200, contentType = 'application/json' }) => {
        response = { data: json === undefined ? raw : JSON.stringify(json), status, statusText: String(status), headers: { 'content-type': contentType }, config, request }
      },
      abort: async () => {
        throw new axios.AxiosError('Mock network failure', 'ERR_NETWORK', config)
      },
      fallback: async () => {}
    }
    const handler = handlers.findLast(entry => entry.pattern === '**/api/**')
    if (!handler) {
      throw new Error(`No fixture for ${method} ${url.pathname}`)
    }
    await handler.handler(route)
    if (!response) {
      throw new Error(`Unmatched fixture ${method} ${url.pathname}`)
    }
    if (response.status >= 400) {
      throw new axios.AxiosError('Mock HTTP failure', 'ERR_BAD_RESPONSE', config, request, response)
    }
    return response
  }
  return { page, calls, restore: () => {
    authorizedAxios.defaults.adapter = previous
  } }
}
