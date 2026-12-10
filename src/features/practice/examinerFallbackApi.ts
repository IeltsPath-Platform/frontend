import { ApiError } from '@/features/learning-path/api/apiError'
import { apiRequest } from '@/lib/httpClient'
import { getWritingSubmission } from './writing/writingApi'

/** Read the saved submission: only the server decides whether it can be sent. */
export async function writingFallbackAfterFailure(error: ApiError): Promise<string | null> {
  const id = error.details.submissionId
  if (!id) return null
  try {
    const submission = await getWritingSubmission(id)
    return submission.examinerFallbackAvailable ? id : null
  } catch {
    return null
  }
}

/** Sends a submission the AI could not grade to the teachers' shared queue; returns the number of sends left today. */
export async function sendExaminerFallback(submissionId: string, skill: 'WRITING' | 'SPEAKING'): Promise<number> {
  const path = skill === 'WRITING' ? 'writing-submissions' : 'speaking-practice/submissions'
  const result = await apiRequest<{ remainingToday: number }>(`/api/learning/${path}/${encodeURIComponent(submissionId)}/examiner-fallback`, {
    method: 'POST', auth: true, ...(skill === 'SPEAKING' ? { body: { consent: true } } : {}),
  })
  return result.remainingToday
}
