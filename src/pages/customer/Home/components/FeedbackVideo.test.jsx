import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { customerReviewApi } from '~/apis/customer/customerReviewApi'
import FeedbackVideo from './FeedbackVideo'

vi.mock('~/apis/customer/customerReviewApi', () => ({ customerReviewApi: { video: vi.fn() } }))
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
})
afterEach(() => vi.restoreAllMocks())

it('loads only after play is clicked and releases the video when the modal closes', async () => {
  const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:review-video')
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  customerReviewApi.video.mockResolvedValue(new Blob(['video'], { type: 'video/webm' }))
  render(<FeedbackVideo
    reviewId="review"
    path="path"
    index={0}
  />)
  expect(customerReviewApi.video).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Review video 1' }))
  await waitFor(() => expect(document.querySelector('video')).toHaveAttribute('src', 'blob:review-video'))
  expect(document.querySelector('video')).toHaveAttribute('controls')
  const signal = customerReviewApi.video.mock.calls[0][2]
  fireEvent.click(screen.getByRole('button', { name: 'Close', exact: true }))
  await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:review-video'))
  expect(signal.aborted).toBe(true)
  expect(create).toHaveBeenCalledTimes(1)
  expect(document.querySelector('video')).toBeNull()
})

it('retries an unavailable video and discards a result arriving after the dialog closes', async () => {
  const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:unused')
  let finish
  customerReviewApi.video.mockRejectedValueOnce(new Error('Unavailable'))
    .mockImplementationOnce(() => new Promise(resolve => {
      finish = resolve
    }))
  render(<FeedbackVideo
    reviewId="review"
    path="path"
    index={0}
  />)
  fireEvent.click(screen.getByRole('button', { name: 'Review video 1' }))
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(customerReviewApi.video).toHaveBeenCalledTimes(2))
  const signal = customerReviewApi.video.mock.calls[1][2]
  fireEvent.click(screen.getByRole('button', { name: 'Close', exact: true }))
  await waitFor(() => expect(signal.aborted).toBe(true))
  await act(async () => finish(new Blob(['video'], { type: 'video/webm' })))
  expect(create).not.toHaveBeenCalled()
})
