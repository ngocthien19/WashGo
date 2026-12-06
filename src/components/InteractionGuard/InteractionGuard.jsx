import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import Spinner from '~/components/ui/spinner'
import { Button } from '~/components/ui/button'
import { getInteractionCancel, getInteractionCount, subscribeInteractions } from '~/utils/ui/interactionLock'

export default function InteractionGuard() {
  const { t } = useTranslation()
  const count = useSyncExternalStore(subscribeInteractions, getInteractionCount, () => 0)
  const busy = count > 0
  const overlay = useRef(null)
  useLayoutEffect(() => {
    const block = event => {
      const scrolling = event.type === 'wheel' || event.type === 'touchmove'
      if (getInteractionCount() && (scrolling || !event.target.closest?.('[data-interaction-overlay]'))) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }
    const events = ['click', 'pointerdown', 'keydown', 'submit', 'beforeinput', 'wheel', 'touchmove']
    events.forEach(name => document.addEventListener(name, block, { capture: true, passive: false }))
    return () => events.forEach(name => document.removeEventListener(name, block, true))
  }, [])
  useLayoutEffect(() => {
    if (!busy) {
      return
    }
    const focused = document.activeElement
    const previous = new Map()
    const disable = () => {
      for (const element of document.body.children) {
        if (!element.hasAttribute('data-interaction-overlay') && !previous.has(element)) {
          previous.set(element, element.inert)
          element.inert = true
        }
      }
    }
    disable()
    const target = overlay.current?.querySelector('button') || overlay.current
    target?.focus({ preventScroll: true })
    const observer = new MutationObserver(disable)
    observer.observe(document.body, { childList: true })
    return () => {
      observer.disconnect()
      previous.forEach((inert, element) => {
        element.inert = inert
      })
      if (focused?.isConnected && !focused.closest('[inert]')) {
        focused.focus({ preventScroll: true })
      }
    }
  }, [busy])
  if (!count) {
    return null
  }
  const cancel = getInteractionCancel()
  return createPortal(
    <div
      ref={overlay}
      tabIndex={-1}
      data-interaction-overlay=""
      className="fixed inset-0 z-[2147483647] grid cursor-wait place-items-center bg-background/35 backdrop-blur-[1px]"
      aria-busy="true"
    >
      <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-5 text-card-foreground shadow-lg">
        <div
          role="status"
          className="flex items-center gap-3 text-sm font-medium"
        >
          <Spinner
            decorative
            size={20}
            className="text-primary"
          />
          {t('common.processing')}
        </div>
        {cancel && (
          <Button
            variant="outline"
            onClick={cancel}
          >
            {t('auth.cancelGoogleWait')}
          </Button>
        )}
      </div>
    </div>, document.body)
}
