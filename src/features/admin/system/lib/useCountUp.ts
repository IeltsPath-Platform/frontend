import { useEffect, useRef, useState } from 'react'

const DURATION_MS = 800

/** Counts from the number last shown to `value`; jumps straight to it when the person asked for reduced motion. */
export function useCountUp(value: number): number {
  const [still] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true)
  const [shown, setShown] = useState(0)
  const last = useRef(0)

  useEffect(() => {
    if (still) return
    const from = last.current
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(1, Math.max(0, now - start) / DURATION_MS)
      last.current = Math.round(from + (value - from) * (1 - (1 - progress) ** 3))
      setShown(last.current)
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [still, value])

  return still ? value : shown
}
