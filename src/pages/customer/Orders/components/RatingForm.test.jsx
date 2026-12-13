import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { customerRatingApi as api } from '~/apis/customer/customerRatingApi'
import { imageApi } from '~/apis/files/imageApi'
import { videoApi } from '~/apis/files/videoApi'
import RatingForm from './RatingForm'
vi.mock('~/apis/customer/customerRatingApi', () => ({ customerRatingApi: { create: vi.fn(), getByOrder: vi.fn(), operation: vi.fn() } }))
vi.mock('~/apis/files/imageApi', () => ({ imageApi: { upload: vi.fn() } }))
vi.mock('~/apis/files/videoApi', () => ({ videoApi: { upload: vi.fn() } }))
const saved = { id: 'rating', overallStars: 5 }
const operationId = '12345678-1234-4234-8234-123456789012'
const mount = () => {
  const callbacks = { onSaved: vi.fn(), onBusy: vi.fn(), onClose: vi.fn() }; render(<RatingForm
    orderId="order-1"
    {...callbacks}
  />); return callbacks
}
const submit = () => fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.rating.submit') }))
const stars = () => fireEvent.click(within(screen.getByRole('group', { name: i18n.t('customer.rating.overallStars') })).getAllByRole('button')[4])
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en')
  api.create.mockResolvedValue(saved); api.getByOrder.mockResolvedValue(null); api.operation.mockResolvedValue(null)
  imageApi.upload.mockResolvedValue({ url: '/uploaded/image.jpg' }); videoApi.upload.mockResolvedValue({ url: '/uploaded/video.mp4' })
  vi.spyOn(crypto, 'randomUUID').mockReturnValue(operationId)
  URL.createObjectURL = vi.fn(file => `blob:${file.name}`); URL.revokeObjectURL = vi.fn()
})
it('requires an overall rating and clears the error when a star is selected', async () => {
  mount(); submit()
  expect(await screen.findByText(i18n.t('customer.rating.starsRequired'))).toBeInTheDocument()
  expect(api.create).not.toHaveBeenCalled()
  stars()
  expect(screen.queryByText(i18n.t('customer.rating.starsRequired'))).not.toBeInTheDocument()
  submit(); await waitFor(() => expect(api.create).toHaveBeenCalledOnce())
})
it('submits trimmed comments and optional criteria; selecting the criterion twice clears it', async () => {
  const callbacks = mount(); stars()
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Good service  ' } })
  fireEvent.click(document.querySelector('summary'))
  const groups = within(document.querySelector('details')).getAllByRole('group')
  const option = within(groups[0]).getAllByRole('button')[2]
  fireEvent.click(option); fireEvent.click(option)
  const selected = within(groups[1]).getAllByRole('button')[3]
  fireEvent.click(selected)
  submit()
  await waitFor(() => expect(callbacks.onSaved).toHaveBeenCalledWith(saved))
  const payload = api.create.mock.calls[0][0]
  expect(payload).toMatchObject({ orderId: 'order-1', operationId, overallStars: 5, comment: 'Good service', imageUrls: [], videoUrls: [] })
  expect(Object.values(payload).filter(value => value === 4)).toHaveLength(1)
  expect(callbacks.onBusy.mock.calls).toEqual([[true], [false]])
})
it('uploads image and video once before creating the review with their returned URLs', async () => {
  mount(); stars()
  fireEvent.change(screen.getByLabelText(i18n.t('customer.sync.videos')), { target: { files: [new File(['video'], 'review.mp4', { type: 'video/mp4' })] } })
  const input = document.querySelector('input[accept*="image"]')
  fireEvent.change(input, { target: { files: [new File(['image'], 'review.jpg', { type: 'image/jpeg' })] } })
  submit()
  await waitFor(() => expect(api.create).toHaveBeenCalledOnce())
  expect(api.create.mock.calls[0][0]).toMatchObject({ comment: null, imageUrls: ['/uploaded/image.jpg'], videoUrls: ['/uploaded/video.mp4'] })
  expect(imageApi.upload).toHaveBeenCalledOnce(); expect(videoApi.upload).toHaveBeenCalledOnce()
})
it('locks editing and duplicate submit until the first write finishes', async () => {
  let complete; api.create.mockImplementation(() => new Promise(resolve => {
    complete = resolve
  }))
  const callbacks = mount(); stars(); submit()
  await waitFor(() => expect(api.create).toHaveBeenCalledOnce())
  expect(screen.getByRole('textbox')).toBeDisabled()
  expect(screen.getByRole('button', { name: i18n.t('common.close') })).toBeDisabled()
  fireEvent.submit(document.querySelector('form'))
  expect(api.create).toHaveBeenCalledOnce()
  await act(async () => complete(saved))
  expect(callbacks.onSaved).toHaveBeenCalledOnce()
})
it.each([400, 422])('allows a deliberate retry after a definite rejection %s', async status => {
  api.create.mockRejectedValueOnce({ response: { status, data: { message: 'Rejected' } } })
  mount(); stars(); submit()
  await screen.findByText('Rejected')
  expect(screen.queryByRole('button', { name: i18n.t('customer.rating.checkSaved') })).not.toBeInTheDocument()
  submit(); await waitFor(() => expect(api.create).toHaveBeenCalledTimes(2))
})
it.each([{}, { response: { status: 500 } }])('blocks repost after an uncertain result and recovers through operation lookup (%j)', async failure => {
  api.create.mockRejectedValue(failure); api.operation.mockResolvedValue(saved)
  const callbacks = mount(); stars(); submit()
  const check = await screen.findByRole('button', { name: i18n.t('customer.rating.checkSaved') })
  expect(screen.getByRole('textbox')).toBeDisabled()
  fireEvent.submit(document.querySelector('form')); expect(api.create).toHaveBeenCalledOnce()
  fireEvent.click(check)
  await waitFor(() => expect(callbacks.onSaved).toHaveBeenCalledWith(saved))
  expect(api.operation).toHaveBeenCalledWith(operationId, 'order-1')
  expect(api.getByOrder).not.toHaveBeenCalled()
})
it.each([saved, null])('reconciles an AlreadyRated response against the saved review (%j)', async existing => {
  api.create.mockRejectedValue({ response: { status: 409, data: { meta: { code: 'AlreadyRated' } } } })
  api.getByOrder.mockResolvedValue(existing)
  const callbacks = mount(); stars(); submit()
  await waitFor(() => expect(api.getByOrder).toHaveBeenCalledWith('order-1'))
  if (existing) {
    await waitFor(() => expect(callbacks.onSaved).toHaveBeenCalledWith(saved))
  } else {
    expect(await screen.findByRole('button', { name: i18n.t('customer.rating.checkSaved') })).toBeEnabled()
  }
})
it('falls back to order lookup when operation lookup fails, and retains the unresolved state', async () => {
  api.create.mockRejectedValue(new Error('offline')); api.operation.mockRejectedValue(new Error('offline'))
  const callbacks = mount(); stars(); submit()
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('customer.rating.checkSaved') }))
  await waitFor(() => expect(api.getByOrder).toHaveBeenCalledWith('order-1'))
  expect(callbacks.onSaved).not.toHaveBeenCalled()
  expect(screen.getByRole('textbox')).toBeDisabled()
  api.getByOrder.mockResolvedValue(saved)
  fireEvent.click(screen.getByRole('button', { name: i18n.t('customer.rating.checkSaved') }))
  await waitFor(() => expect(callbacks.onSaved).toHaveBeenCalledWith(saved))
  expect(api.create).toHaveBeenCalledOnce()
})
it('shows lookup failure without unlocking uncertain writes', async () => {
  api.create.mockRejectedValue(new Error('offline')); api.getByOrder.mockRejectedValue(new Error('common.somethingWentWrongPleaseTryAgain'))
  mount(); stars(); submit()
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('customer.rating.checkSaved') }))
  await screen.findByText(i18n.t('common.somethingWentWrongPleaseTryAgain'))
  expect(screen.getByRole('textbox')).toBeDisabled()
  expect(api.create).toHaveBeenCalledOnce()
})
it('closes without submitting an untouched form', () => {
  const callbacks = mount(); fireEvent.click(screen.getByRole('button', { name: i18n.t('common.close') }))
  expect(callbacks.onClose).toHaveBeenCalledOnce(); expect(api.create).not.toHaveBeenCalled()
})
