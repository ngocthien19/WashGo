import axios from 'axios'
import { expect, it, vi } from 'vitest'
import client, { configureAxiosSession } from './authorizedAxios'
import { getInteractionCount } from '~/utils/ui/interactionLock'

const response = (config, data = {}) => ({ config, status: 200, data, headers: {} })
it('tracks concurrent writes independently while reads do not acquire a lock', async () => {
  let releaseFirst, releaseSecond
  const first = client.post('/service', {}, { adapter: config => new Promise(resolve => {
    releaseFirst = () => resolve(response(config))
  }) })
  const second = client.put('/merchant-profile', {}, { adapter: config => new Promise(resolve => {
    releaseSecond = () => resolve(response(config))
  }) })
  await vi.waitFor(() => expect(getInteractionCount()).toBe(2))
  await client.post('/wash-order/filter', {}, { adapter: config => Promise.resolve(response(config)) })
  expect(getInteractionCount()).toBe(2)
  releaseFirst(); await first
  expect(getInteractionCount()).toBe(1)
  releaseSecond(); await second
  expect(getInteractionCount()).toBe(0)
})

it.each(['ERR_NETWORK', 'ECONNABORTED', 'ERR_CANCELED'])('unlocks a submitted request on %s', async code => {
  await expect(client.post('/auth/login', {}, { skipAuth: true, adapter: config => Promise.reject(new axios.AxiosError('Failed', code, config)) })).rejects.toBeTruthy()
  expect(getInteractionCount()).toBe(0)
})

it('holds a write lease across token refresh and releases it once after retry', async () => {
  let auth = { accessToken: 'old', refreshToken: 'refresh' }, finishRefresh, calls = 0
  configureAxiosSession({ getAuth: () => auth, setSession: value => {
    auth = value
  }, clearSession: vi.fn() })
  const refresh = vi.spyOn(axios, 'post').mockImplementation(() => new Promise(resolve => {
    finishRefresh = () => resolve({ data: { succeeded: true, data: { accessToken: 'new', refreshToken: 'next' } } })
  }))
  try {
    const pending = client.post('/wash-order/id/cancel', {}, { adapter: config => {
      if (++calls === 1) {
        return Promise.reject(new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, { status: 401, data: {}, config }))
      }
      return Promise.resolve(response(config))
    } })
    await vi.waitFor(() => expect(finishRefresh).toBeTypeOf('function'))
    expect(getInteractionCount()).toBe(1)
    finishRefresh()
    await pending
    expect(calls).toBe(2)
    expect(getInteractionCount()).toBe(0)
  } finally {
    refresh.mockRestore()
  }
})
