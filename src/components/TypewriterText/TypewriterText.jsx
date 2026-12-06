import { useEffect, useMemo, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import './typewriter.css'

const CHARACTER_DELAY_MS = 85
const PAUSE_MS = 3000

export default function TypewriterText({ texts, className = 'text-primary' }) {
  const reduceMotion = useReducedMotion()
  const phraseKey = JSON.stringify(texts)
  return (
    <span className={className}>
      <span className="sr-only">
        {texts[0]}
      </span>
      <span
        aria-hidden="true"
        className="inline-grid w-full min-w-0 max-w-full grid-cols-[minmax(0,1fr)] pr-2 align-bottom [&>span]:min-w-0"
      >
        {texts.map(text => (
          <span
            key={text}
            className="invisible col-start-1 row-start-1"
          >
            {text}
          </span>
        ))}
        {reduceMotion ? (
          <span className="col-start-1 row-start-1">
            {texts[0]}
          </span>
        ) : (
          <TypingText
            key={phraseKey}
            phraseKey={phraseKey}
          />
        )}
      </span>
    </span>
  )
}

function TypingText({ phraseKey }) {
  const [{ index, count }, setProgress] = useState({ index: 0, count: 0 })
  const phrases = useMemo(() => {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    return JSON.parse(phraseKey).map(text => Array.from(segmenter.segment(text), part => part.segment))
  }, [phraseKey])
  const characters = phrases[index] || []
  useEffect(() => {
    if (!phrases.length || phrases.some(phrase => !phrase.length)) {
      return
    }
    let next = 0
    let current = 0
    let direction = 1
    let timer
    const step = () => {
      next += direction
      const completed = next === phrases[current].length
      const atBoundary = completed || next === 0
      if (atBoundary) {
        direction *= -1
      }
      if (next === 0) {
        current = (current + 1) % phrases.length
      }
      setProgress({ index: current, count: next })
      timer = window.setTimeout(step, completed ? PAUSE_MS : CHARACTER_DELAY_MS)
    }
    timer = window.setTimeout(step, CHARACTER_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [phrases])
  return (
    <span className="col-start-1 row-start-1">
      {characters.slice(0, count).join('')}
      {characters.length > 0 && <span className="hero-typewriter-caret" />}
    </span>
  )
}
