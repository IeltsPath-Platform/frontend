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
    localStorage.removeItem(uploadsKey(attemptId))
  } catch {
    // Nothing depends on the removal.
  }
}

/** Recordings already uploaded but not yet handed in, so a reload does not lose them. */
const uploadsKey = (attemptId: string) => `ieltspath:placement-speaking-uploads:${attemptId}`

/** Item id → media reference of its newest uploaded take. */
export function readSpeakingUploads(attemptId: string): Record<string, string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(uploadsKey(attemptId)) ?? '{}')
    return value && typeof value === 'object' ? value as Record<string, string> : {}
  } catch {
    return {}
  }
}

/** Keeps the upload of an item's take, or drops it when `mediaReference` is null (the take was replaced). */
export function rememberSpeakingUpload(attemptId: string, itemId: string, mediaReference: string | null) {
  try {
    const uploads = readSpeakingUploads(attemptId)
    if (mediaReference) uploads[itemId] = mediaReference
    else delete uploads[itemId]
    localStorage.setItem(uploadsKey(attemptId), JSON.stringify(uploads))
  } catch {
    // A full or blocked storage only costs recovery after a reload, never the hand-in.
  }
}
