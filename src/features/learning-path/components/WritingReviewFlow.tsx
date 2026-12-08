import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpenCheck, Info, Loader2, RefreshCw, SkipForward, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ReviewDetail, ReviewSubmissionResult } from '~types/learningPath'
import { learningApi, toApiError } from '../api'
import { newRequestId } from '../lib/requestId'
import { reportApiError, resolvePendingReview } from '../lib/reviewGate'
import {
  shortPromptOf,
  writingReviewDecisionMessage,
  writingReviewOutcome,
  type WritingOutcome,
  type WritingOutcomeKind,
} from '../lib/writingReview'
import { ReviewShortWriting } from './ReviewShortWriting'
import { WritingReviewReminder } from './WritingReviewReminder'
import '../review-writing.css'

const OUTCOME_ICON: Record<WritingOutcomeKind, LucideIcon> = {
  DONE: BookOpenCheck,
  RETRY: RefreshCw,
  NOW_OPTIONAL: Info,
  SKIPPED: SkipForward,
}

interface WritingReviewFlowProps {
  review: ReviewDetail
  /** Where "Học tiếp" leads: the lesson or topic the review came from. */
  resumeTo: string
  /** Leaves the reminder for the prompt (the theory check, which takes no answers). */
  onConfirmTheory: () => void
  confirming: boolean
  confirmError: string | null
  /** Reads the review again, which opens the reminder with the newest failed sentence after a failed prompt. */
  onAdvance: () => void
  advancing: boolean
  advanceError: string | null
  onReload: () => void
}

/**
 * A pending Writing criterion review: first a reminder (theory and the learner's own failed sentence), then one short
 * prompt written and graded by the AI, then the decision. A pass finishes the review, a failed prompt goes back to the
 * reminder with a new prompt, and a second failed prompt or no prompt left makes a blocking review optional.
 */
export function WritingReviewFlow({
  review, resumeTo, onConfirmTheory, confirming, confirmError, onAdvance, advancing, advanceError, onReload,
}: WritingReviewFlowProps) {
  const [result, setResult] = useState<ReviewSubmissionResult | null>(null)
  const [deciding, setDeciding] = useState(false)
  const [decideError, setDecideError] = useState<string | null>(null)
  // One id for the whole prompt, so handing in again after a failure is answered from the stored decision.
  const [decisionRequestId] = useState(() => newRequestId())
  const wasBlocking = review.blocking !== false

  if (review.stage === 'THEORY') {
    return (
      <WritingReviewReminder
        busy={confirming}
        error={confirmError}
        failedEssay={review.writing?.failedEssay ?? null}
        failedSentence={review.writing?.failedSentence ?? null}
        onContinue={onConfirmTheory}
        theory={review.theory}
      />
    )
  }

  const attempt = review.writing?.attempt ?? null
  const essay = shortPromptOf(attempt)
  const set = review.set
  if (!attempt || !essay || !set) {
    return (
      <section className="lp-review-retry" role="status">
        <p>Chưa mở được đề viết ngắn cho bài ôn này. Hãy tải lại để thử lại.</p>
        <Button className="lp-btn" onClick={onReload} type="button"><RefreshCw aria-hidden="true" />Tải lại</Button>
      </section>
    )
  }

  async function decide() {
    if (deciding || !set) return
    setDeciding(true)
    setDecideError(null)
    try {
      const outcome = await learningApi.submitReview(review.reviewId, {
        requestId: decisionRequestId,
        setId: set.setId,
        answers: [],
      })
      // A review that stopped blocking no longer holds the lessons back, even though it is still open.
      if (outcome.status !== 'PENDING' || outcome.blocking === false) resolvePendingReview(review.reviewId)
      setResult(outcome)
    } catch (reason) {
      const error = toApiError(reason)
      reportApiError(error)
      setDecideError(writingReviewDecisionMessage(error))
      if (error.code === 'REVIEW_SET_CLOSED' || error.code === 'REVIEW_REQUIRED') onReload()
    } finally {
      setDeciding(false)
    }
  }

  const outcome = result ? writingReviewOutcome(result, wasBlocking) : null

  return (
    <div className="lp-wr-flow">
      <ReviewShortWriting
        attemptId={attempt.attemptId}
        decideError={decideError}
        decided={result !== null}
        deciding={deciding}
        essay={essay}
        onDecide={decide}
      />
      {outcome ? (
        <WritingOutcomePanel
          advanceError={advanceError}
          advancing={advancing}
          onAdvance={onAdvance}
          outcome={outcome}
          resumeTo={resumeTo}
        />
      ) : null}
    </div>
  )
}

function WritingOutcomePanel({ outcome, resumeTo, onAdvance, advancing, advanceError }: {
  outcome: WritingOutcome
  resumeTo: string
  onAdvance: () => void
  advancing: boolean
  advanceError: string | null
}) {
  const Icon = OUTCOME_ICON[outcome.kind]
  return (
    <section
      aria-labelledby="lp-wr-outcome-title"
      className={`lp-done${outcome.kind === 'DONE' ? '' : ' lp-done--review'}`}
      role="status"
    >
      <span className="lp-done__icon" aria-hidden="true"><Icon size={24} /></span>
      <div className="lp-done__body">
        <h2 id="lp-wr-outcome-title">{outcome.title}</h2>
        <p>{outcome.text}</p>
        {advanceError ? <p className="lp-error" role="alert">{advanceError}</p> : null}
      </div>
      <div className="lp-done__actions">
        {outcome.kind === 'RETRY' ? (
          <Button className="lp-btn lp-btn--accent lp-btn--cta" disabled={advancing} onClick={onAdvance} type="button">
            {advancing ? <Loader2 aria-hidden="true" className="lp-spin" /> : <RefreshCw aria-hidden="true" />}
            {advancing ? 'Đang tải…' : 'Xem lại phần nhắc và làm đề mới'}
          </Button>
        ) : (
          <>
            <Button asChild className="lp-btn lp-btn--accent lp-btn--cta">
              <Link to={resumeTo}>Học tiếp<ArrowRight aria-hidden="true" /></Link>
            </Button>
            {outcome.kind === 'NOW_OPTIONAL' ? (
              <Button asChild className="lp-btn">
                <Link to="/learn/review-basket">Mở giỏ ôn</Link>
              </Button>
            ) : null}
          </>
        )}
      </div>
    </section>
  )
}
