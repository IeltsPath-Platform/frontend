import type { AiResultSubject } from './aiResultReportApi'

/** The list of the learner's own reports: a tab of "Lịch sử nộp bài". */
export const MY_AI_RESULT_REPORTS_PATH = '/submission-history?tab=ai-reports'

/** What a link to the result of a report needs: the subject, and the attempt of a test essay. */
export interface ReportedResult {
  subjectType: string
  subjectId: string
  attemptId?: string | null
}

/**
 * Where the result a report is about opens: an essay or a Speaking submission by its id, a test essay by its attempt, the
 * Speaking of a placement test by its placement attempt.
 */
export function resultPathOf(result: ReportedResult): string | null {
  switch (result.subjectType as AiResultSubject['subjectType']) {
    case 'WRITING_SUBMISSION':
      return `/practice/writing/submissions/${encodeURIComponent(result.subjectId)}/result`
    case 'SPEAKING_SUBMISSION':
      return `/practice/speaking/submissions/${encodeURIComponent(result.subjectId)}/result`
    case 'ASSESSMENT_ESSAY':
      // The attempt is a topic or course test or a placement test: the page decides which result it opens.
      return result.attemptId ? `/learn/results/${encodeURIComponent(result.attemptId)}` : null
    case 'PLACEMENT_SPEAKING':
      return `/placement/results/${encodeURIComponent(result.subjectId)}`
    default:
      return null
  }
}
