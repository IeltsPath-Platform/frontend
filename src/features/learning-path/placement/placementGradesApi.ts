import type { WritingSubmission } from '@/features/practice/writing/writingApi'
import { apiRequest } from '@/lib/httpClient'

/** The detail Learning keeps behind the bands of a placement test. */
export interface PlacementGrades {
  /** Null when no recording was sent; `result` has the shape of a Speaking practice result. */
  speaking: { status: string; result: unknown } | null
  /** The graded essays, each in the shape of a Writing practice result. */
  writing: { attemptItemId: string; submission: WritingSubmission }[]
}

export function getPlacementGrades(attemptId: string): Promise<PlacementGrades> {
  return apiRequest<PlacementGrades>(`/api/learning/placement-grades/${encodeURIComponent(attemptId)}`, { auth: true })
}
