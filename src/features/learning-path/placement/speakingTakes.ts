/**
 * Which submission holds each spoken answer of an attempt, so the final review can play it back, also after a reload.
 * Only ids are kept in the browser; the audio stays on the server.
 */
const storageKey = (attemptId: string) => `ieltspath:placement-speaking:${attemptId}`

/** Item id → submission id; empty when nothing was handed in from this browser. */
export function readSpeakingTakes(attemptId: string): Record<string, string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey(attemptId)) ?? '{}')
    return value && typeof value === 'object' ? value as Record<string, string> : {}
  } catch {
    return {}
  }
}

export function rememberSpeakingTake(attemptId: string, itemId: string, submissionId: string) {
  try {
    localStorage.setItem(storageKey(attemptId), JSON.stringify({ ...readSpeakingTakes(attemptId), [itemId]: submissionId }))
  } catch {
    // A full or blocked storage only costs the playback in the review, never the hand-in.
  }
}

export function forgetSpeakingTakes(attemptId: string) {
  try {
    localStorage.removeItem(storageKey(attemptId))
  } catch {
    // Nothing depends on the removal.
  }
}
