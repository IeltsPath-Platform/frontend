import type { FreePracticeNavigationState } from './routes'

type Origin = NonNullable<FreePracticeNavigationState['freePractice']>

/**
 * Where the practice sets opened in a tab of their own came from. A new tab gets no navigation state, so the name of the set
 * and the way back are left here for it, by attempt. Only the latest few are kept.
 */
const STORAGE_KEY = 'ieltspath:practice-origins'
const KEPT = 20

function readAll(): [string, Origin][] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(value) ? value as [string, Origin][] : []
  } catch {
    return []
  }
}

/** What {@link openPracticeTab} left for an attempt; undefined when it was opened another way. */
export function readPracticeOrigin(attemptId: string): Origin | undefined {
  return readAll().find(([id]) => id === attemptId)?.[1]
}

/**
 * Opens a practice set in a new tab, so the page the learner is reading stays as it is. False when the browser blocked the
 * tab; the caller then opens the set in this one.
 */
export function openPracticeTab(path: string, state: FreePracticeNavigationState): boolean {
  const attemptId = path.split('/').at(-1) ?? ''
  if (state.freePractice) {
    try {
      const others = readAll().filter(([id]) => id !== attemptId)
      localStorage.setItem(STORAGE_KEY, JSON.stringify([[attemptId, state.freePractice], ...others].slice(0, KEPT)))
    } catch {
      // A full or blocked storage only costs the name and the way back, never the practice.
    }
  }
  const tab = window.open(path, '_blank')
  if (!tab) return false
  tab.opener = null
  return true
}
