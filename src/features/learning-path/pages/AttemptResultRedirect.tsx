import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { MY_AI_RESULT_REPORTS_PATH } from '@/features/ai-result-report/aiResultReportPaths'
import { placementResultPath } from '@/features/practice/history/submissionHistoryView'
import { learningApi, toApiError } from '../api'
import { LoadingState } from '../components/PageState'

/**
 * Opens the result of a test attempt whose kind the address does not say: a placement test has its own report, any other
 * test (topic, course, official practice) opens the test result. A link that only knows the attempt (a notification, a
 * list of reports) points here. When the kind cannot be told (the server is down), the learner's list of reports opens,
 * rather than a guess.
 */
export function AttemptResultRedirect() {
  const { attemptId = '' } = useParams()
  const [resolved, setResolved] = useState<{ attemptId: string; to: string } | null>(null)

  useEffect(() => {
    if (!attemptId) return
    let active = true
    learningApi.getPlacementResult(attemptId).then(
      () => { if (active) setResolved({ attemptId, to: placementResultPath(attemptId) }) },
      (reason: unknown) => {
        if (!active) return
        // The server answers a test that is not a placement test with a client error: its own result page opens.
        const status = toApiError(reason).status
        setResolved({ attemptId, to: status >= 400 && status < 500 ? `/learn/tests/${encodeURIComponent(attemptId)}/result` : MY_AI_RESULT_REPORTS_PATH })
      },
    )
    return () => { active = false }
  }, [attemptId])

  if (!attemptId) return <Navigate replace to={MY_AI_RESULT_REPORTS_PATH} />
  if (resolved?.attemptId !== attemptId) return <LoadingState label="Đang mở kết quả…" />
  return <Navigate replace to={resolved.to} />
}
