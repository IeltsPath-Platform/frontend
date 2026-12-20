import type { WritingSubmission } from '@/features/practice/writing/writingApi'
import { apiRequest } from '@/lib/httpClient'

/** The detail Learning keeps behind the bands of a placement test. */
export interface TestGrades {
  /**
   * Null when no recording was sent; `result` has the shape of a Speaking practice result. `failureCode` says why a FAILED
   * one has no grade, `NO_SPEECH` when the recordings are silent.
   */
  speaking: { status: string; result: unknown; failureCode?: string | null } | null
  /** The graded essays, each in the shape of a Writing practice result. */
  writing: { attemptItemId: string; submission: WritingSubmission }[]
}

export function getTestGrades(attemptId: string): Promise<TestGrades> {
  return apiRequest<TestGrades>(`/api/learning/test-grades/${encodeURIComponent(attemptId)}`, { auth: true })
}
