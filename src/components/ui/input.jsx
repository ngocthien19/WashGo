import { cn } from '~/lib/utils'
import { UI_TRANSITIONS } from '~/utils/config/constants'

function Input({ className, type, blockWhitespace = false, onChange, onKeyDown, ...props }) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none placeholder:text-muted-foreground enabled:hover:border-primary/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 disabled:pointer-events-none disabled:cursor-default disabled:caret-transparent disabled:select-none disabled:opacity-50 aria-invalid:border-destructive',
        UI_TRANSITIONS.INPUT,
        className
      )}
      {...props}
      onKeyDown={event => {
        if (blockWhitespace && event.key.length === 1 && /\s/u.test(event.key)) {
          event.preventDefault()
        }
        onKeyDown?.(event)
      }}
      onChange={event => {
        if (blockWhitespace) {
          const input = event.target
          const start = input.selectionStart
          const end = input.selectionEnd
          const value = input.value
          const clean = value.replace(/\s/gu, '')
          if (clean !== value) {
            input.value = clean
            if (start != null && end != null) {
              input.setSelectionRange(value.slice(0, start).replace(/\s/gu, '').length, value.slice(0, end).replace(/\s/gu, '').length)
            }
          }
        }
        onChange?.(event)
      }}
    />
  )
}

export { Input }
