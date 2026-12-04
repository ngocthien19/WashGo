import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import HeroTypewriter from './HeroTypewriter'

const motion = vi.hoisted(() => ({ reduced: false }))
vi.mock('framer-motion', () => ({ useReducedMotion: () => motion.reduced }))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  motion.reduced = false
})

it('types Vietnamese graphemes, pauses for three seconds, erases and immediately starts typing again', () => {
  vi.useFakeTimers()
  const text = 'tiện lợi mỗi ngày.'
  const { container } = render(<HeroTypewriter texts={[text]} />)
  const visibleText = () => container.querySelector('[aria-hidden] > :last-child').textContent
  expect(screen.getByText(text, { selector: '.sr-only' })).toBeInTheDocument()
  expect(visibleText()).toBe('')
  act(() => vi.advanceTimersByTime(500))
  expect(visibleText()).toBe('tiện ')
  act(() => vi.advanceTimersByTime(text.length * 85 - 500))
  expect(visibleText()).toBe(text)
  act(() => vi.advanceTimersByTime(2999))
  expect(visibleText()).toBe(text)
  act(() => vi.advanceTimersByTime(1))
  expect(visibleText()).toBe(text.slice(0, -1))
  act(() => vi.advanceTimersByTime((text.length - 1) * 85))
  expect(visibleText()).toBe('')
  act(() => vi.advanceTimersByTime(84))
  expect(visibleText()).toBe('')
  act(() => vi.advanceTimersByTime(1))
  expect(visibleText()).toBe('t')
  expect(vi.getTimerCount()).toBe(1)
})

it('restarts for a translated phrase and cleans up when leaving the page', () => {
  vi.useFakeTimers()
  const { container, rerender, unmount } = render(<HeroTypewriter texts={['Xin chào']} />)
  act(() => vi.advanceTimersByTime(200))
  rerender(<HeroTypewriter texts={['Everyday convenience.']} />)
  expect(container.querySelector('[aria-hidden] > :last-child').textContent).toBe('')
  expect(vi.getTimerCount()).toBe(1)
  unmount()
  expect(vi.getTimerCount()).toBe(0)
})

it('shows the whole phrase immediately when reduced motion is enabled', () => {
  vi.useFakeTimers()
  motion.reduced = true
  const { container } = render(<HeroTypewriter texts={['tiện lợi mỗi ngày.', 'thêm thời gian cho bạn.']} />)
  expect(container.querySelector('[aria-hidden] > :last-child')).toHaveTextContent('tiện lợi mỗi ngày.')
  expect(container.querySelector('.hero-typewriter-caret')).toBeNull()
  expect(vi.getTimerCount()).toBe(0)
})

it('cycles through all five phrases and returns to the first without a pause after erasing', () => {
  vi.useFakeTimers()
  const texts = ['tiện lợi mỗi ngày.', 'sạch thơm mỗi ngày.', 'nhẹ gánh giặt giũ.', 'thêm giờ thảnh thơi.', 'gửi nhận dễ dàng.']
  const { container } = render(<HeroTypewriter texts={texts} />)
  const visibleText = () => container.querySelector('[aria-hidden] > :last-child').textContent
  for (const text of [...texts, texts[0]]) {
    act(() => vi.advanceTimersByTime(text.length * 85))
    expect(visibleText()).toBe(text)
    act(() => vi.advanceTimersByTime(3000 + (text.length - 1) * 85))
    expect(visibleText()).toBe('')
  }
})
