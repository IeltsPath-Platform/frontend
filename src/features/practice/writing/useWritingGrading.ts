import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HttpError, isTemporaryFailure } from '@/lib/httpClient'
import { forgetPendingRequest, loadPendingRequest, savePendingRequest, type PendingGradingRequest } from './pendingGradingRequest'
import { getGradingTerms, submitFreeWriting } from './writingApi'
import type { GradingTerms, WritingMode, WritingTask } from './writingApi'
import { clearDraft, storeResultContext } from './writingText'
import { isEntitlementUnavailable, isPremiumRequired } from '../lib/premiumErrors'
import { useToast } from '@/components/toast/toastContext'
import { toApiError } from '@/features/learning-path/api/apiError'
import { writingFallbackAfterFailure } from '../examinerFallbackApi'

const ERRORS: Record<string, string> = {
  ESSAY_EMPTY: 'Bài viết đang trống.',
  ESSAY_TOO_SHORT: 'Bài viết còn quá ngắn để chấm.',
  ESSAY_TOO_LONG: 'Bài viết quá dài để chấm.',
  GRADING_UNAVAILABLE: 'Hệ thống chấm bài đang bận, point chưa bị trừ. Hãy thử lại sau.',
  GRADING_IN_PROGRESS: 'Bài này đang được chấm. Hãy đợi trong giây lát.',
  DAILY_LIMIT_REACHED: 'Bạn đã dùng hết số lần chấm bài trong hôm nay.',
  PAYMENT_UNAVAILABLE: 'Chưa thanh toán được point. Hãy thử lại sau.',
}

/**
 * Sending the essay to the AI grader: the confirm step, the cost, and what to show when it goes wrong. `terms` stays null
 * until the server has sent them: the price is never guessed.
 */
export function useWritingGrading({ task, mode, draftKey, essay, seconds, retryPath, onPointsShort }: {
  task: WritingTask
  mode: WritingMode
  draftKey: string
  essay: string
  seconds: number
  retryPath: string
  /** Called when the grader refused because the balance is under the cost. */
  onPointsShort: () => void
}) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const [terms, setTerms] = useState<GradingTerms | null>(null)
  const [termsLoading, setTermsLoading] = useState(true)
  const [grading, setGrading] = useState(false)
  const [error, setError] = useState('')
  const [premiumRequired, setPremiumRequired] = useState(false)
  /** The saved essay the AI could not grade and a teacher may take; null while there is none. */
  const [failedId, setFailedId] = useState<string | null>(null)
  // One id per essay text: a resend of the same essay continues the same grading instead of paying twice. It is also
  // kept on the device while the server has not answered, so a reload does not lose it.
  const request = useRef<PendingGradingRequest | null>(null)

  const loadTerms = useCallback((signal?: AbortSignal) => getGradingTerms(signal)
    .then((found) => { if (!signal?.aborted) setTerms(found) })
    .catch(() => undefined)
    .finally(() => { if (!signal?.aborted) setTermsLoading(false) }), [])

  useEffect(() => {
    const controller = new AbortController()
    void loadTerms(controller.signal)
    return () => controller.abort()
  }, [loadTerms])

  function reloadTerms() {
    setTermsLoading(true)
    void loadTerms()
  }

  async function grade() {
    if (grading || !terms) return
    const known = request.current ?? loadPendingRequest(draftKey)
    const sending = known?.essay === essay && known.questionVersionId === task.questionVersionId
      ? known : { essay, id: crypto.randomUUID(), questionVersionId: task.questionVersionId }
    request.current = sending
    savePendingRequest(draftKey, sending)
    setGrading(true)
    setError('')
    try {
      const result = await submitFreeWriting({
        requestId: sending.id, packageVersionId: task.packageVersionId,
        questionVersionId: task.questionVersionId, essayText: essay,
      })
      storeResultContext(result.submissionId, { seconds, timeLimitSeconds: task.timeLimitSeconds, title: task.title, mode, retryPath })
      clearDraft(draftKey)
      forgetPendingRequest(draftKey)
      void navigate(`/practice/writing/submissions/${result.submissionId}/result`, { replace: true })
    } catch (cause) {
      // An earlier essay on this task is graded and not paid yet: its page reads it, and pays for it, first.
      const unpaid = cause instanceof HttpError && cause.code === 'ESSAY_PAYMENT_PENDING'
        ? (cause.body as { submissionId?: string } | null)?.submissionId : undefined
      if (unpaid) {
        forgetPendingRequest(draftKey)
        toast({ title: (cause as HttpError).message, tone: 'error' })
        setGrading(false)
        void navigate(`/practice/writing/submissions/${unpaid}/result`)
        return
      }
      // The server answered, so nothing is lost: only an unanswered send, or one still being graded, keeps its id.
      if (!isTemporaryFailure(cause) && !(cause instanceof HttpError && cause.code === 'GRADING_IN_PROGRESS')) {
        forgetPendingRequest(draftKey)
      }
      const saved = await writingFallbackAfterFailure(toApiError(cause))
      if (saved) {
        forgetPendingRequest(draftKey)
        // The learner stays on the editor: the essay is kept and a popup offers the AI again or a teacher.
        storeResultContext(saved, { seconds, timeLimitSeconds: task.timeLimitSeconds, title: task.title, mode, retryPath })
        setFailedId(saved)
        setGrading(false)
        return
      }
      setFailedId(null)
      if (cause instanceof HttpError && (cause.status === 402 || cause.code === 'INSUFFICIENT_POINTS')) onPointsShort()
      else if (isPremiumRequired(cause)) setPremiumRequired(true)
      else if (isEntitlementUnavailable(cause)) toast({ title: cause.message, tone: 'error' })
      else setError(cause instanceof HttpError ? ERRORS[cause.code ?? ''] ?? cause.message : 'Chưa chấm được bài. Hãy thử lại.')
      setGrading(false)
    }
  }

  /** A teacher has the essay: the draft is no longer needed and the result page shows the wait. */
  function finishSentToExaminer() {
    if (!failedId) return
    clearDraft(draftKey)
    forgetPendingRequest(draftKey)
    void navigate(`/practice/writing/submissions/${failedId}/result`, { replace: true })
  }

  return { terms, termsLoading, reloadTerms, grading, error, premiumRequired, failedId,
    closePremiumRequired: () => setPremiumRequired(false), clearError: () => setError(''),
    closeFailed: () => setFailedId(null), finishSentToExaminer, grade }
}
