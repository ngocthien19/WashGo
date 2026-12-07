import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import OverflowTooltip from './OverflowTooltip'

const measure = (node, { width = 100, scrollWidth = 250, height = 20, scrollHeight = 20 } = {}) => {
  for (const [key, value] of Object.entries({ clientWidth: width, scrollWidth, clientHeight: height, scrollHeight })) {
    Object.defineProperty(node, key, { configurable: true, value })
  }
}

it('reveals clipped text on hover and keyboard focus without adding a layout wrapper', async () => {
  const user = userEvent.setup()
  const { container } = render(<OverflowTooltip>
    <p className="truncate">Full service name</p>
  </OverflowTooltip>)
  const text = screen.getByText('Full service name')
  measure(text)
  expect(container.firstElementChild).toBe(text)
  await user.hover(text)
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Full service name')
  await user.unhover(text)
  await user.tab()
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Full service name')
})

it('does not show an overflow tooltip when text fits', async () => {
  const user = userEvent.setup()
  render(<OverflowTooltip>
    <span className="truncate">Short text</span>
  </OverflowTooltip>)
  const text = screen.getByText('Short text')
  measure(text, { scrollWidth: 90 })
  await user.hover(text)
  await user.tab()
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
})

it('exposes multiple clipped lines through a clickable card and preserves its action', async () => {
  const user = userEvent.setup(), click = vi.fn()
  render(<OverflowTooltip>
    <button onClick={click}>
      <span className="line-clamp-2">Full locker address</span>
      <span className="truncate">Full locker name</span>
    </button>
  </OverflowTooltip>)
  measure(screen.getByText('Full locker address'), { scrollWidth: 100, height: 40, scrollHeight: 80 })
  measure(screen.getByText('Full locker name'))
  const card = screen.getByRole('button')
  await user.hover(card)
  const tip = await screen.findByRole('tooltip')
  expect(tip).toHaveTextContent('Full locker address')
  expect(tip).toHaveTextContent('Full locker name')
  await user.click(card)
  expect(click).toHaveBeenCalledTimes(1)
})
