import { useEffect, useState } from 'react'
import { listWorkItems } from '../api/workQueueApi'

/** Sent after an examiner decided a report, so every count on screen reads again at once. */
export const AI_REPORTS_CHANGED = 'ai-result-reports-changed'
const REFRESH_MS = 5 * 60 * 1000

export function announceAiReportsChanged() {
  window.dispatchEvent(new Event(AI_REPORTS_CHANGED))
}

/**
 * How many learners' reports of AI results wait for an examiner (open or taken, not decided), for the badge on the
 * examiner's "Việc cần làm". Read on mount, every five minutes and after a decision; null while unknown or when the
 * count cannot be read, so the menu shows no number rather than a wrong one.
 */
export function useOpenAiReportCount(enabled: boolean): number | null {
  const [count, setCount] = useState<number | null>(null)
  useEffect(() => {
    if (!enabled) return
    let controller = new AbortController()
    const load = () => {
      controller.abort()
      controller = new AbortController()
      listWorkItems({ queue: 'EXAMINER', kind: 'AI_RESULT_REPORT', status: 'ACTIVE', page: 0, size: 1 }, controller.signal)
        .then((page) => setCount(page.totalElements))
        .catch(() => {
          if (!controller.signal.aborted) setCount(null)
        })
    }
    load()
    const timer = window.setInterval(load, REFRESH_MS)
    window.addEventListener(AI_REPORTS_CHANGED, load)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      window.removeEventListener(AI_REPORTS_CHANGED, load)
    }
  }, [enabled])
  return enabled ? count : null
}
