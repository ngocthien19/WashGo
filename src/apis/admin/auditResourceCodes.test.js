import { beforeEach, expect, it, vi } from 'vitest'
import { resolveAuditCodes } from './auditResourceCodes'
import { adminReviewApi } from './adminReviewApi'
import authorizedAxios from '~/utils/http/authorizedAxios'
vi.mock('./adminReviewApi', () => ({ adminReviewApi: { detail: vi.fn() } }))
vi.mock('~/utils/http/authorizedAxios', () => ({ default: { get: vi.fn() } }))
beforeEach(() => vi.clearAllMocks())
const id = '11111111-1111-4111-8111-111111111111'
const row = { resourceType: 'OrderRating', resourceId: id, resourceCode: 'WG[number]', reason: 'Phone [number]' }
it('deduplicates review lookup per response and preserves original audit values', async () => {
  adminReviewApi.detail.mockResolvedValue({ id, orderCode: 'WG2611141234' })
  const signal = new AbortController().signal
  const rows = await resolveAuditCodes([row, { ...row, action: 'Show' }, { ...row, resourceType: 'User' }], signal)
  expect(adminReviewApi.detail).toHaveBeenCalledExactlyOnceWith(id, signal)
  expect(rows[0]).toMatchObject({ displayResourceCode: 'WG2611141234', resourceCode: 'WG[number]', reason: 'Phone [number]' })
  expect(rows[1].displayResourceCode).toBe('WG2611141234')
  expect(rows[2]).not.toHaveProperty('displayResourceCode')
  expect(row).not.toHaveProperty('displayResourceCode')
})
it('keeps the audit available if an old review is unavailable and skips unmasked codes', async () => {
  adminReviewApi.detail.mockRejectedValue(new Error('unavailable'))
  expect(await resolveAuditCodes([row])).toEqual([row])
  adminReviewApi.detail.mockClear()
  const valid = { ...row, resourceCode: 'WG2611141234' }
  expect(await resolveAuditCodes([valid, { ...row, resourceId: 'invalid' }])).toEqual([valid, { ...row, resourceId: 'invalid' }])
  expect(adminReviewApi.detail).not.toHaveBeenCalled()
})

it('resolves order, complaint and refund references by the correct resource endpoint without cross-resource collisions', async () => {
  authorizedAxios.get.mockImplementation(async path => ({ data: { succeeded: true, data: { id, orderCode: path.startsWith('/incident') ? 'WG-INCIDENT-ORDER' : path.startsWith('/payment') ? 'WG-REFUND-ORDER' : 'WG2611282330' } } }))
  const input = ['Order', 'WashOrder', 'Order', 'Incident', 'RefundRequest', 'User'].map(resourceType => ({ ...row, resourceType }))
  const result = await resolveAuditCodes(input)
  expect(authorizedAxios.get).toHaveBeenCalledTimes(3)
  expect(result.slice(0, 3).map(value => value.displayResourceCode)).toEqual(['WG2611282330', 'WG2611282330', 'WG2611282330'])
  expect(result[3].displayResourceCode).toBe('WG-INCIDENT-ORDER')
  expect(result[4].displayResourceCode).toBe('WG-REFUND-ORDER')
  expect(result[5]).not.toHaveProperty('displayResourceCode')
  expect(result.every(value => value.reason === 'Phone [number]' && value.resourceCode === 'WG[number]')).toBe(true)
})

it('does not fabricate a code for denied, missing, mismatched or still-masked details', async () => {
  const order = { ...row, resourceType: 'Order' }
  authorizedAxios.get.mockRejectedValueOnce({ response: { status: 404 } })
  expect(await resolveAuditCodes([order])).toEqual([order])
  authorizedAxios.get.mockResolvedValueOnce({ data: { succeeded: true, data: { id: 'other', orderCode: 'WG2611282330' } } })
  expect(await resolveAuditCodes([order])).toEqual([order])
  authorizedAxios.get.mockResolvedValueOnce({ data: { succeeded: true, data: { id, orderCode: 'WG[number]' } } })
  expect(await resolveAuditCodes([order])).toEqual([order])
})

it('propagates an aborted lookup rather than completing an old response', async () => {
  const controller = new AbortController()
  const error = new Error('aborted')
  authorizedAxios.get.mockImplementation(async () => {
    controller.abort(); throw error
  })
  await expect(resolveAuditCodes([{ ...row, resourceType: 'Order' }], controller.signal)).rejects.toBe(error)
})
