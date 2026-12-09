import { ApiError } from '@/features/learning-path/api/apiError'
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
