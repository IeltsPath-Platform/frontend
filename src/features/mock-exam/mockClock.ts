import { useEffect, useState } from 'react'
import { warningFor, type ClockWarning } from '@/features/learning-path/placement/examClock'

export { warningFor }
export type { ClockWarning }

/** Seconds left until `deadline` by the server's clock; never negative. */
export function secondsLeft(deadline: number, serverNow: number, receivedAt: number, now: number): number {
  const serverTimeNow = serverNow + (now - receivedAt)
  return Math.max(0, Math.ceil((deadline - serverTimeNow) / 1000))
}

export const warningText = (warning: ClockWarning) =>
  warning === 'ten' ? 'Còn 10 phút cho phần này.' : warning === 'five' ? 'Còn 5 phút cho phần này.' : null

/**
 * A countdown to a server deadline that does not trust the browser clock: `serverNow` was read together with the
 * deadline, so only the time elapsed since then (measured by the browser) is added to it.
 */
export function useCountdown(deadline: number | null, serverNow: number, receivedAt: number): number | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (deadline === null) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [deadline])
  return deadline === null ? null : secondsLeft(deadline, serverNow, receivedAt, now)
}

