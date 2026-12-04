import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import './auto-scroll-row.css'

interface AutoScrollRowProps {
  /** Accessible name of the row, also used in the button labels. */
  label: string
  /** The <li> items of the row. */
  children: ReactNode
  /** Width of one item, any CSS length. */
  itemWidth: string
  /** Milliseconds between two automatic steps; rows on one page can differ so they do not move in lockstep. */
  interval?: number
  className?: string
  listClassName?: string
}

function canAnimate(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * One row that shows a few items and moves on by itself, one item at a time, and back to the start after the last.
 * It is a plain horizontal scroller underneath, so swiping, the trackpad and the keyboard still work. It holds still
 * while the pointer or the keyboard focus is on it (that is how a learner stops it to read), while it is off screen,
 * while the tab is hidden, and always under reduced motion. Items are never duplicated, so every button in them is a
 * real one.
 */
export function AutoScrollRow({ label, children, itemWidth, interval = 3200, className, listClassName }: AutoScrollRowProps) {
  const trackRef = useRef<HTMLUListElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [overflowing, setOverflowing] = useState(false)
  const [playing] = useState(canAnimate)
  const [held, setHeld] = useState(false)
  const [inView, setInView] = useState(false)

  /** Moves on by one item, or back to the first one after the last. */
  const step = useCallback(() => {
    const track = trackRef.current
    if (!track || typeof track.scrollTo !== 'function') return
    const first = track.firstElementChild as HTMLElement | null
    const gap = Number.parseFloat(getComputedStyle(track).columnGap) || 0
    const distance = (first?.offsetWidth ?? track.clientWidth) + gap
    const atEnd = track.scrollLeft >= track.scrollWidth - track.clientWidth - 4
    track.scrollTo({ left: atEnd ? 0 : track.scrollLeft + distance, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    const track = trackRef.current
    const root = rootRef.current
    if (!track || !root) return
    const measure = () => setOverflowing(track.scrollWidth > track.clientWidth + 4)
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(track)
    let io: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.4 })
      io.observe(root)
    }
    return () => {
      resize.disconnect()
      io?.disconnect()
    }
  }, [children])

  useEffect(() => {
    if (!playing || held || !inView || !overflowing) return
    const id = window.setInterval(() => {
      if (!document.hidden) step()
    }, interval)
    return () => window.clearInterval(id)
  }, [playing, held, inView, overflowing, interval, step])

  const style = { '--asr-item': itemWidth } as CSSProperties

  return (
    <div
      ref={rootRef}
      className={`asr${overflowing ? ' is-overflowing' : ''}${className ? ` ${className}` : ''}`}
      style={style}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHeld(true) }}
      onPointerLeave={() => setHeld(false)}
      onPointerDown={() => setHeld(true)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeld(false) }}
    >
      <ul ref={trackRef} className={`asr__track${listClassName ? ` ${listClassName}` : ''}`}>{children}</ul>
    </div>
  )
}
