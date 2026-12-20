import { toApiError } from '../api/apiError'

export const PLACEMENT_POLL_INTERVAL_MS = 2_000
export const PLACEMENT_POLL_ATTEMPTS = 45

/** How long the page keeps asking for a result. A few tests handed in together are graded one after the other, for minutes. */
export const PLACEMENT_GRADING_WAIT_MS = 5 * 60_000
/** After the longest wait the page still asks, rarely, so a late result appears by itself. */
export const PLACEMENT_SLOW_POLL_INTERVAL_MS = 30_000
/** Failed requests in a row before the page stops asking; one lost connection says nothing about the grading. */
export const PLACEMENT_MAX_FAILURES = 10

export type PlacementWait = { outcome: 'graded' | 'slow' | 'left' } | { outcome: 'failed'; message: string }

const pause = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms) })

/** No answer, a timeout, or a server that cannot serve right now. */
function isTemporary(status: number) {
  return status === 0 || status === 429 || status >= 500
}

/**
 * Asks for the result until it exists: it is not found until every essay and recording is graded. `isLive` turns false when
 * the learner leaves the page. {@code slow} asks rarely and without an end, for a grading past the longest wait.
 */
export async function waitForPlacementResult(load: () => Promise<unknown>, isLive: () => boolean, slow = false): Promise<PlacementWait> {
  const deadline = slow ? Infinity : Date.now() + PLACEMENT_GRADING_WAIT_MS
  let failures = 0
  while (isLive()) {
    try {
      await load()
      return { outcome: isLive() ? 'graded' : 'left' }
    } catch (reason) {
      const error = toApiError(reason)
      if (error.code === 'NOT_FOUND') failures = 0
      else {
        failures += 1
        if (!isTemporary(error.status) || failures >= PLACEMENT_MAX_FAILURES) return { outcome: 'failed', message: error.message }
      }
    }
    if (Date.now() >= deadline) return { outcome: 'slow' }
    await pause(slow ? PLACEMENT_SLOW_POLL_INTERVAL_MS : PLACEMENT_POLL_INTERVAL_MS)
  }
  return { outcome: 'left' }
}
