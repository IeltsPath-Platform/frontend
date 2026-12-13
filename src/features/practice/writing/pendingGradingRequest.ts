const PREFIX = 'writing-request:'

/** An essay on its way to the AI, kept so that a reload or a lost answer continues that grading instead of paying twice. */
export interface PendingGradingRequest {
  id: string
  essay: string
  questionVersionId: string
}

export function loadPendingRequest(draftKey: string): PendingGradingRequest | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + draftKey)
    return raw ? (JSON.parse(raw) as PendingGradingRequest) : null
  } catch { return null }
}

export function savePendingRequest(draftKey: string, request: PendingGradingRequest) {
  try { window.localStorage.setItem(PREFIX + draftKey, JSON.stringify(request)) } catch { /* private mode: the id lives in memory only */ }
}

export function forgetPendingRequest(draftKey: string) {
  try { window.localStorage.removeItem(PREFIX + draftKey) } catch { /* nothing stored */ }
}
