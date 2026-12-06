import { beforeEach, describe, expect, it, vi } from 'vitest'
import authorizedAxios from '~/utils/http/authorizedAxios'
import { adminReviewApi } from './adminReviewApi'
import { readReviewQuery, reviewFilter, canModerate, canPublishReview, canPublishForCustomers, reviewActionSchema, reviewPublication } from '~/pages/admin/Reviews/reviewModel'

vi.mock('~/utils/http/authorizedAxios', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }))
const id = '10000000-0000-4000-8000-000000000001', orderId = '20000000-0000-4000-8000-000000000001'
const row = { id, orderId, orderCode: 'WG-REVIEW', overallStars: 4, isHidden: false, createdOn: 1794391200, imageUrls: [], videoUrls: [] }
const ok = data => ({ data: { succeeded: true, data } })
beforeEach(() => vi.clearAllMocks())

describe('admin reviews contract', () => {
  it('permits public video refresh only with the server capability and a current version', async () => {
    const published = { ...row, version: 'video-v1', contentApprovedAt: '2026-11-14T00:00:00Z', publicApprovedAt: '2026-11-14T01:00:00Z', guestApprovedAt: '2026-11-14T01:00:00Z', canRefreshPublicVideos: true }
    expect(canPublishForCustomers(published)).toBe(true)
    for (const changes of [{ isHidden: true }, { version: '' }, { canRefreshPublicVideos: false }, { canRefreshPublicVideos: undefined }]) {
      expect(canPublishForCustomers({ ...published, ...changes })).toBe(false)
    }
    authorizedAxios.post.mockResolvedValue(ok({ ...published, version: 'video-v2', canRefreshPublicVideos: false }))
    const result = await adminReviewApi.publish(published, null, 'video-operation', true)
    expect(result.publicApprovedAt).toBe(published.publicApprovedAt)
    expect(authorizedAxios.post).toHaveBeenCalledWith(`/rating/${id}/publish`, { reason: null, expectedVersion: 'video-v1', operationId: 'video-operation', publishForCustomers: true, publishForGuests: true })
  })
  it('shows one publication state without treating partial approval as public', () => {
    expect(reviewPublication(row)).toEqual({ label: 'pendingApproval', date: null })
    expect(reviewPublication({ ...row, contentApprovedAt: '2026-11-14T00:00:00Z', publicApprovedAt: '2026-11-14T01:00:00Z' }).label).toBe('approvedPublished')
    const published = { ...row, contentApprovedAt: '2026-11-14T00:00:00Z', publicApprovedAt: '2026-11-14T01:00:00Z', guestApprovedAt: '2026-11-21T01:00:00Z' }
    expect(reviewPublication(published)).toEqual({ label: 'approvedPublished', date: published.guestApprovedAt })
    expect(reviewPublication({ ...published, isHidden: true, moderatedAt: '2026-11-21T02:00:00Z' })).toEqual({ label: 'hidden', date: '2026-11-21T02:00:00Z' })
    expect(reviewPublication({ ...published, isHidden: false }).label).toBe('approvedPublished')
  })
  it('requires separate public capability and explicit approval, including lookup verification', async () => {
    const ready = { ...row, version: 'v1', canPublishForCustomers: true, contentApprovedAt: '2026-11-14T00:00:00Z' }
    expect(canPublishReview(ready)).toBe(false)
    expect(canPublishForCustomers(ready)).toBe(true)
    expect(canPublishForCustomers({ ...ready, isHidden: true })).toBe(false)
    expect(canPublishForCustomers({ ...ready, canPublishForCustomers: undefined })).toBe(false)
    const approved = { ...ready, publicApprovedAt: '2026-11-14T01:00:00Z', guestApprovedAt: '2026-11-14T01:00:00Z', version: 'v2' }
    authorizedAxios.post.mockResolvedValue(ok(approved))
    await adminReviewApi.publish(ready, null, 'public-operation', true)
    expect(authorizedAxios.post).toHaveBeenCalledWith(`/rating/${id}/publish`, { reason: null, expectedVersion: 'v1', operationId: 'public-operation', publishForCustomers: true, publishForGuests: true })
    authorizedAxios.get.mockResolvedValue(ok({ operationId: 'public-operation', state: 'Completed', action: 'Publish', resourceId: id, result: { succeeded: true, data: ready } }))
    await expect(adminReviewApi.lookup({ operationId: 'public-operation', action: 'Publish', publishForCustomers: true, items: [{ id }] }, false)).rejects.toThrow()
    authorizedAxios.post.mockResolvedValue(ok(ready))
    await expect(adminReviewApi.publish(ready, null, 'other-operation', true)).rejects.toMatchObject({ uncertain: true })
  })
  it('uses one public action for guests and keeps incomplete guest approvals unresolved', async () => {
    const legacy = { ...row, version: 'v1', contentApprovedAt: '2026-11-14T00:00:00Z', publicApprovedAt: '2026-11-14T01:00:00Z', canPublishForCustomers: false, canPublishForGuests: true }
    expect(canPublishForCustomers(legacy)).toBe(false)
    expect(canPublishForCustomers({ ...legacy, guestApprovedAt: '2026-11-21T01:00:00Z' })).toBe(false)
    authorizedAxios.post.mockResolvedValue(ok(legacy))
    await expect(adminReviewApi.publish(legacy, null, 'unified-operation', true)).rejects.toMatchObject({ uncertain: true })
    const command = { operationId: 'unified-operation', action: 'Publish', publishForCustomers: true, publishForGuests: true, items: [{ id }] }
    authorizedAxios.get.mockResolvedValue(ok({ operationId: command.operationId, state: 'Completed', action: 'Publish', resourceId: id, result: { succeeded: true, data: legacy } }))
    await expect(adminReviewApi.lookup(command, false)).rejects.toThrow()
    const approved = { ...legacy, guestApprovedAt: '2026-11-21T01:00:00Z' }
    authorizedAxios.get.mockResolvedValue(ok({ operationId: command.operationId, state: 'Completed', action: 'Publish', resourceId: id, result: { succeeded: true, data: approved } }))
    expect(await adminReviewApi.lookup(command, false)).toMatchObject({ guestApprovedAt: approved.guestApprovedAt })
  })
  it('preserves false visibility and converts Vietnam calendar dates before server paging', () => {
    const query = readReviewQuery(new URLSearchParams('isHidden=false&stars=4&from=2026-11-01&to=2026-11-02&page=3'))
    expect(reviewFilter(query)).toMatchObject({ isHidden: false, stars: 4, page: 3, take: 12, fromDate: Date.parse('2026-11-01T00:00:00+07:00') / 1000, toDate: Date.parse('2026-11-02T23:59:59+07:00') / 1000 })
  })
  it('rejects invalid URL choices and reversed dates', () => {
    expect(readReviewQuery(new URLSearchParams('stars=0&isHidden=0&merchantId=bad&page=-1&from=2026-11-02&to=2026-11-01'))).toMatchObject({ stars: '', isHidden: '', merchantId: '', page: 1, from: '', to: '' })
  })
  it('accepts legacy read-only rows without inventing moderation permission', async () => {
    authorizedAxios.post.mockResolvedValue({ data: { succeeded: true, list: [row], total: 25 } })
    expect(await adminReviewApi.list({ page: 2, take: 12, isHidden: false, actorId: 'unsupported' })).toMatchObject({ totalPages: 3, currentPage: 2 })
    expect(authorizedAxios.post.mock.calls[0][1]).not.toHaveProperty('actorId')
    expect(canModerate(row, true)).toBe(false)
    expect(canModerate({ ...row, version: 'opaque', canHide: true }, true)).toBe(true)
    expect(canModerate({ ...row, version: 'opaque', canHide: true, isHidden: true }, true)).toBe(false)
  })
  it('treats a missing summary endpoint as unavailable rather than zero counts', async () => {
    authorizedAxios.post.mockRejectedValue({ response: { status: 404 } })
    expect(await adminReviewApi.summary({ page: 2, take: 12 })).toEqual({ unavailable: true })
    expect(authorizedAxios.post.mock.calls[0][1]).toEqual({})
  })
  it('does not mask malformed statistics or ordinary server failures as unsupported', async () => {
    authorizedAxios.post.mockResolvedValue(ok({ total: 2, visible: 2, hidden: 1, averageStars: 4 }))
    await expect(adminReviewApi.summary({})).rejects.toThrow('admin.invalidResponse')
    authorizedAxios.post.mockRejectedValue({ response: { status: 500 } })
    await expect(adminReviewApi.summary({})).rejects.toEqual({ response: { status: 500 } })
  })
  it('falls back to the list snapshot for display only when detail is unavailable', async () => {
    authorizedAxios.get.mockRejectedValue({ response: { status: 404 } })
    expect(await adminReviewApi.preview(row)).toEqual({ row, fresh: false })
    authorizedAxios.get.mockResolvedValue(ok({ ...row, id: orderId }))
    await expect(adminReviewApi.preview(row)).rejects.toThrow('admin.invalidResponse')
  })
  it('requires a version and keeps hide commands scoped with explicit destination and operation', async () => {
    await expect(adminReviewApi.visibility(row, true, 'reason', 'operation')).rejects.toThrow('admin.sync.missingVersion')
    expect(authorizedAxios.patch).not.toHaveBeenCalled()
    authorizedAxios.patch.mockResolvedValue(ok({ ...row, isHidden: true, version: 'v2' }))
    await adminReviewApi.visibility({ ...row, version: 'v1' }, true, 'reason', 'operation')
    expect(authorizedAxios.patch).toHaveBeenCalledWith(`/rating/${id}/visibility`, { isHidden: true, reason: 'reason', expectedVersion: 'v1', operationId: 'operation' })
  })
  it('only enables publishing for a visible unpublished versioned review', () => {
    expect(canPublishReview({ ...row, version: 'v1', canPublish: true })).toBe(true)
    expect(canPublishReview({ ...row, version: 'v1', canPublish: true, isHidden: true })).toBe(false)
    expect(canPublishReview({ ...row, version: 'v1', canPublish: true, contentApprovedAt: '2026-11-14T00:00:00Z' })).toBe(false)
  })
  it('publishes independently of visibility with version and operation guards', async () => {
    const approved = { ...row, contentApprovedAt: '2026-11-14T00:00:00Z', version: 'v2' }
    authorizedAxios.post.mockResolvedValue(ok(approved))
    await adminReviewApi.publish({ ...row, version: 'v1' }, null, 'publish-operation')
    expect(authorizedAxios.post).toHaveBeenCalledWith(`/rating/${id}/publish`, { reason: null, expectedVersion: 'v1', operationId: 'publish-operation' })
    authorizedAxios.get.mockResolvedValue(ok({ operationId: 'publish-operation', state: 'Completed', action: 'Publish', resourceId: id, result: { succeeded: true, data: approved } }))
    await expect(adminReviewApi.lookup({ operationId: 'publish-operation', action: 'Publish', items: [{ id }] }, false)).resolves.toMatchObject({ contentApprovedAt: approved.contentApprovedAt, isHidden: false })
  })
  it('preserves public batch flags and original legacy operation scopes', async () => {
    const command = { operationId: 'public-batch', action: 'Publish', publishForCustomers: true, publishForGuests: true, reason: null, items: [{ id, expectedVersion: 'v1' }] }
    const result = { operationId: command.operationId, state: 'Completed', items: [{ id, succeeded: true, statusCode: 200, outcome: 'Changed' }] }
    authorizedAxios.post.mockResolvedValue(ok(result))
    await expect(adminReviewApi.batch(command)).resolves.toEqual(result)
    expect(authorizedAxios.post).toHaveBeenCalledWith('/rating/batch', command)
    authorizedAxios.get.mockResolvedValue(ok({ operationId: command.operationId, state: 'Completed', action: 'Batch', resourceId: 'batch', result: { succeeded: true, data: result } }))
    await expect(adminReviewApi.lookup(command, true)).resolves.toEqual(result)
    const legacy = { operationId: 'legacy-publish', action: 'Publish', items: [{ id }] }
    authorizedAxios.get.mockResolvedValue(ok({ operationId: legacy.operationId, state: 'Completed', action: 'Publish', resourceId: id, result: { succeeded: true, data: { ...row, contentApprovedAt: '2026-11-14T00:00:00Z' } } }))
    await expect(adminReviewApi.lookup(legacy, false)).resolves.toMatchObject({ id })
    expect(legacy).not.toHaveProperty('publishForGuests')
    expect(authorizedAxios.post).toHaveBeenCalledTimes(1)
  })
  it('does not retry a batch after an ambiguous write and failed lookup', async () => {
    authorizedAxios.post.mockRejectedValue({ response: { status: 500 } })
    authorizedAxios.get.mockRejectedValue({ response: { status: 404 } })
    await expect(adminReviewApi.batch({ operationId: 'operation', action: 'Hide', reason: 'reason', items: [{ id, expectedVersion: 'v1' }] })).rejects.toMatchObject({ uncertain: true })
    expect(authorizedAxios.post).toHaveBeenCalledTimes(1)
    expect(authorizedAxios.get).toHaveBeenCalledWith('/admin-operations/Rating/operation')
  })
  it('validates hide reason and explicit confirmation while restoring needs no reason', async () => {
    await expect(reviewActionSchema(true).validate({ reason: '  ', confirmed: true })).rejects.toThrow()
    await expect(reviewActionSchema(true).validate({ reason: 'a'.repeat(501), confirmed: true })).rejects.toThrow()
    await expect(reviewActionSchema(false).validate({ reason: '', confirmed: false })).rejects.toThrow()
    await expect(reviewActionSchema(false).validate({ reason: '', confirmed: true })).resolves.toBeTruthy()
  })
})
