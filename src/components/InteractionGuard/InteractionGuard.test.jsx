import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import InteractionGuard from './InteractionGuard'
import { beginInteraction } from '~/utils/ui/interactionLock'

it('blocks background clicks, typing and wheel until settled, including separate portals', () => {
  const click = vi.fn()
  const view = render(<>
    <button onClick={click}>Other action</button>
    <input aria-label="Email" />
    <InteractionGuard />
  </>)
  const portal = document.createElement('button')
  portal.onclick = click
  document.body.appendChild(portal)
  let finish
  act(() => {
    finish = beginInteraction()
  })
  expect(screen.getByRole('status')).toBeVisible()
  expect(view.container.inert).toBe(true)
  fireEvent.click(screen.getByText('Other action'))
  fireEvent.click(portal)
  expect(click).not.toHaveBeenCalled()
  expect(fireEvent(view.container.querySelector('input'), new Event('beforeinput', { bubbles: true, cancelable: true }))).toBe(false)
  expect(fireEvent.wheel(document.body)).toBe(false)
  act(() => finish())
  expect(view.container.inert).toBeFalsy()
  fireEvent.click(screen.getByText('Other action'))
  expect(click).toHaveBeenCalledTimes(1)
  portal.remove()
})

it('allows cancelling only a pre-request Google wait', () => {
  let finish
  const cancel = vi.fn(() => finish())
  render(<InteractionGuard />)
  act(() => {
    finish = beginInteraction({ cancel })
  })
  fireEvent.click(screen.getByRole('button'))
  expect(cancel).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('status')).toBeNull()
})
