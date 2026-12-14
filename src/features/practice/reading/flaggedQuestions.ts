/** The questions a learner bookmarked in one attempt, kept in this browser so an unfinished attempt reopens with them. */
const KEY_PREFIX = 'ielts:reading-flags:'

export function readFlaggedQuestions(attemptId: string): ReadonlySet<string> {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(KEY_PREFIX + attemptId) ?? '[]')
    return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

export function saveFlaggedQuestions(attemptId: string, itemIds: ReadonlySet<string>) {
  try {
    if (itemIds.size === 0) window.localStorage.removeItem(KEY_PREFIX + attemptId)
    else window.localStorage.setItem(KEY_PREFIX + attemptId, JSON.stringify([...itemIds]))
  } catch { /* private mode: the marks last as long as the page */ }
}
