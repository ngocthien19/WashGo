import { useId, useRef, useState } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '~/components/ui/tooltip'

// Render the original element so flex/grid sizing and click targets stay intact.
export default function OverflowTooltip({ children }) {
  const target = useRef(null)
  const id = useId()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const interactive = children.props.onClick || children.props.role || ['button', 'a', 'input', 'select'].includes(children.type)
  const updateOpen = next => {
    if (!next || !target.current) {
      setOpen(false)
      return
    }
    const nodes = [target.current, ...target.current.querySelectorAll('.truncate, [class*="line-clamp-"]')]
    const clipped = nodes.filter(node => node.matches('.truncate, [class*="line-clamp-"]') && node.clientWidth > 0 &&
      (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1))
    const content = [...new Set(clipped.map(node => node.textContent.trim()).filter(Boolean))].join('\n')
    setText(content)
    setOpen(!!content)
  }
  return (
    <Tooltip
      open={open}
      onOpenChange={updateOpen}
    >
      <TooltipTrigger
        ref={target}
        render={children}
        tabIndex={children.props.tabIndex ?? (interactive ? undefined : 0)}
        aria-describedby={[children.props['aria-describedby'], open ? id : null].filter(Boolean).join(' ') || undefined}
      />
      {open && (
        <TooltipContent
          id={id}
          className="max-h-72 max-w-[min(32rem,calc(100vw-2rem))] overflow-y-auto whitespace-pre-wrap break-words text-left text-sm leading-6"
        >
          {text}
        </TooltipContent>
      )}
    </Tooltip>
  )
}
