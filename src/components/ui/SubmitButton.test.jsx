import { act, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import i18n from '~/i18n'
import SubmitButton from './SubmitButton'
import InteractionGuard from '~/components/InteractionGuard/InteractionGuard'
import { beginInteraction } from '~/utils/ui/interactionLock'

let release = []
afterEach(() => {
  act(() => release.forEach(finish => finish()))
  release = []
})

it('keeps the submit label and disabled guard with only one global progress indicator', () => {
  const view = render(<>
    <SubmitButton loading>Save changes</SubmitButton>
    <InteractionGuard />
  </>)
  const button = view.container.querySelector('button')
  expect(button).toHaveTextContent(i18n.t('common.processing'))
  expect(button).toBeDisabled()
  act(() => {
    release.push(beginInteraction(), beginInteraction())
  })
  expect(button).toHaveTextContent('Save changes')
  expect(button).toBeDisabled()
  expect(button.querySelector('span[aria-hidden="true"]')).toBeNull()
  expect(screen.getAllByText(i18n.t('common.processing'))).toHaveLength(1)
  expect(document.querySelector('[data-interaction-overlay] span.text-primary')).not.toBeNull()
  act(() => release[0]())
  expect(button).toHaveTextContent('Save changes')
  act(() => release[1]())
  expect(screen.queryByRole('status')).toBeNull()
  // A local read/validation can still need inline progress after global work ends.
  expect(button).toHaveTextContent(i18n.t('common.processing'))
  expect(button).toBeDisabled()
  view.rerender(<>
    <SubmitButton loading={false}>Save changes</SubmitButton>
    <InteractionGuard />
  </>)
  expect(button).toHaveTextContent('Save changes')
  expect(button).toBeEnabled()
})
