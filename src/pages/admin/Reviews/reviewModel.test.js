import { expect, it } from 'vitest'
import { canModerate, canPublishForCustomers, canPublishReview, canRefreshPublicVideos, readReviewQuery, reviewActionSchema, reviewFilter, reviewPublication, writeReviewQuery } from './reviewModel'

it('rejects invalid URL filters and bounds keyword/page without guessing a merchant', () => {
  expect(readReviewQuery(new URLSearchParams({ keyword: `  ${'x'.repeat(110)}  `, page: '-1', stars: '6', isHidden: 'yes', merchantId: 'not-id', from: 'bad-date', to: '2026-11-01' }))).toEqual({ keyword: 'x'.repeat(100), page: 1, stars: '', isHidden: '', merchantId: '', from: '', to: '' })
  expect(readReviewQuery(new URLSearchParams())).toEqual({ keyword: '', page: 1, stars: '', isHidden: '', merchantId: '', from: '', to: '' })
})

it('roundtrips valid filters and sends typed server values', () => {
  const merchantId = '10000000-0000-4000-8000-000000000001'
  const query = readReviewQuery(new URLSearchParams({ keyword: '  vest  ', page: '3', stars: '4', isHidden: 'false', merchantId }))
  expect(writeReviewQuery(query)).toEqual({ keyword: 'vest', page: 3, stars: '4', isHidden: 'false', merchantId })
  expect(reviewFilter(query)).toMatchObject({ keyword: 'vest', page: 3, take: 12, stars: 4, isHidden: false, merchantId })
  expect(reviewFilter({ ...query, isHidden: 'true' }).isHidden).toBe(true)
  expect(reviewFilter(readReviewQuery(new URLSearchParams()))).toMatchObject({ keyword: undefined, merchantId: undefined, stars: undefined, isHidden: undefined, page: 1 })
  expect(writeReviewQuery({ keyword: '', page: 1 })).toEqual({})
})

it('requires current versions and explicit per-action capabilities for moderation', () => {
  for (const row of [undefined, {}, { version: '' }, { version: ' ' }, { version: 'v1', isHidden: false, canHide: false }]) {
    expect(canModerate(row, true)).toBe(false)
    expect(canPublishReview(row)).toBe(false)
    expect(canRefreshPublicVideos(row)).toBe(false)
    expect(canPublishForCustomers(row)).toBe(false)
  }
  expect(canModerate({ version: 'v1', isHidden: false, canHide: true }, true)).toBe(true)
  expect(canModerate({ version: 'v1', isHidden: true, canShow: true }, false)).toBe(true)
  expect(canModerate({ version: 'v1', isHidden: true, canHide: true }, true)).toBe(false)
})

it('does not infer approval or publication rights from another capability', () => {
  const row = { version: 'v1', isHidden: false, canPublish: true }
  expect(canPublishReview(row)).toBe(true)
  expect(canPublishReview({ ...row, isHidden: true })).toBe(false)
  expect(canPublishReview({ ...row, contentApprovedAt: '2026-11-01' })).toBe(false)
  expect(canPublishForCustomers(row)).toBe(false)
  expect(canPublishForCustomers({ ...row, canPublishForCustomers: true })).toBe(true)
  expect(canPublishForCustomers({ ...row, canPublishForGuests: true })).toBe(true)
  expect(canPublishForCustomers({ ...row, isHidden: true, canPublishForCustomers: true })).toBe(false)
  expect(canPublishForCustomers({ ...row, publicApprovedAt: '2026-11-01', canPublishForCustomers: true })).toBe(false)
  expect(canRefreshPublicVideos({ ...row, publicApprovedAt: '2026-11-01', canRefreshPublicVideos: true })).toBe(true)
  expect(canPublishForCustomers({ ...row, publicApprovedAt: '2026-11-01', canRefreshPublicVideos: true })).toBe(true)
  expect(canRefreshPublicVideos({ ...row, publicApprovedAt: '2026-11-01' })).toBe(false)
})

it('requires confirmation and a bounded reason when hiding, but permits an optional reason when showing', async () => {
  for (const value of [{ reason: '', confirmed: true }, { reason: 'x'.repeat(501), confirmed: true }, { reason: 'reason', confirmed: false }]) {
    await expect(reviewActionSchema(true).validate(value)).rejects.toThrow()
  }
  expect(await reviewActionSchema(true).validate({ reason: '  Evidence checked  ', confirmed: true })).toEqual({ reason: 'Evidence checked', confirmed: true })
  expect(await reviewActionSchema(false).validate({ reason: '', confirmed: true })).toEqual({ reason: '', confirmed: true })
  await expect(reviewActionSchema(false).validate({ reason: 'x'.repeat(501), confirmed: true })).rejects.toThrow()
})

it('presents publication only when both approval milestones exist and preserves hidden state', () => {
  expect(reviewPublication({})).toEqual({ label: 'pendingApproval', date: null })
  expect(reviewPublication({ contentApprovedAt: '2026-11-01' })).toEqual({ label: 'pendingApproval', date: null })
  expect(reviewPublication({ isHidden: true })).toEqual({ label: 'hidden', date: null })
  expect(reviewPublication({ isHidden: true, moderatedAt: '2026-11-02' })).toEqual({ label: 'hidden', date: '2026-11-02' })
  expect(reviewPublication({ contentApprovedAt: '2026-11-01', publicApprovedAt: '2026-11-02' })).toEqual({ label: 'approvedPublished', date: '2026-11-02' })
  expect(reviewPublication({ contentApprovedAt: '2026-11-01', publicApprovedAt: '2026-11-02', guestApprovedAt: '2026-11-03' })).toEqual({ label: 'approvedPublished', date: '2026-11-03' })
})
