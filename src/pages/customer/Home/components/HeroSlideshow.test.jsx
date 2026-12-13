import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import HeroSlideshow from './HeroSlideshow'
const motion = vi.hoisted(() => ({
  visible: true,
  reduced: false,
  decode: vi.fn()
}))
vi.mock('framer-motion', () => ({
  motion: {
    div: ({
      children
    }) => (
      <div>
        {children}
      </div>
    )
  },
  useInView: () => motion.visible,
  useReducedMotion: () => motion.reduced
}))
beforeEach(() => {
  vi.useFakeTimers()
  motion.visible = true
  motion.reduced = false
  motion.decode = vi.fn().mockResolvedValue()
  vi.stubGlobal('Image', class {
    decode = motion.decode
  })
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: false
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const active = view => view.container.querySelector('img[data-hero-active-photo]').getAttribute('src')
it('keeps the current photograph until the next image is decoded, then cycles', async () => {
  let ready
  motion.decode.mockImplementationOnce(() => new Promise(resolve => {
    ready = resolve
  }))
  const view = render(<HeroSlideshow />)
  const first = active(view)
  await act(async () => vi.advanceTimersByTimeAsync(4000))
  expect(active(view)).toBe(first)
  await act(async () => ready())
  expect(active(view)).not.toBe(first)
  await act(async () => vi.advanceTimersByTimeAsync(4000))
  expect(view.container.querySelectorAll('img')).toHaveLength(2)
})
it.each(['hidden', 'reduced', 'outside', 'failed'])('does not advance or fetch unnecessarily when %s', async mode => {
  if (mode === 'reduced') {
    motion.reduced = true
  }
  if (mode === 'outside') {
    motion.visible = false
  }
  if (mode === 'failed') {
    motion.decode.mockRejectedValue(new Error('image failed'))
  }
  if (mode === 'hidden') {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true
    })
  }
  const view = render(<HeroSlideshow />)
  const first = active(view)
  await act(async () => vi.advanceTimersByTimeAsync(8000))
  expect(active(view)).toBe(first)
  if (['outside', 'reduced'].includes(mode)) {
    expect(motion.decode).not.toHaveBeenCalled()
  }
})
it('resumes after the tab becomes visible and cancels pending slides on unmount', async () => {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: true
  })
  const view = render(<HeroSlideshow />)
  const first = active(view)
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: false
  })
  act(() => document.dispatchEvent(new Event('visibilitychange')))
  await act(async () => vi.advanceTimersByTimeAsync(4000))
  expect(active(view)).not.toBe(first)
  view.unmount()
  await act(async () => vi.advanceTimersByTimeAsync(4000))
})
