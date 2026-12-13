import { StudyActivityTracker } from '@/features/study-time/StudyActivityTracker'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ArrowRight, Ban, BookOpenCheck, Loader2, RefreshCw, SkipForward } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LearnTrail, type TrailItem } from '../components/LearnTrail'
import { courseTopicPath, topicPagePath, type ReviewNavigationState, type ReviewOrigin } from '../lib/routes'
import { lessonPracticePath } from '../lib/lessonPractice'
import { reviewReasonText } from '../lib/reviewReason'
import type {
  AnswerInput,
  ExerciseBlockData,
  Question,
  ReviewDetail,
  ReviewSet,
  ReviewSubmissionResult,
} from '~types/learningPath'
import { learningApi, toApiError } from '../api'
import { AudioBlock } from '../components/blocks/AudioBlock'
import { ErrorHintNote } from '../components/blocks/ErrorHintNote'
import { ExerciseBlock, type GradedOutcome } from '../components/blocks/ExerciseBlock'
import { RewardSummary } from '../components/RewardSummary'
import { PassageBlock } from '../components/blocks/PassageBlock'
import { DiagnosisPanel, WaitingPanel } from '../components/DiagnosisPanel'
import { ApiErrorState, PageSkeleton } from '../components/PageState'
import { LessonSummary } from '../components/resources/LessonSummary'
import { WritingReviewFlow } from '../components/WritingReviewFlow'
import { newRequestId } from '../lib/requestId'
import { reportApiError, resolvePendingReview } from '../lib/reviewGate'
import { useApiResource } from '../lib/useApiResource'
import { isWritingReview } from '../lib/writingReview'

export function ReviewPage() {
  const location = useLocation()
  const savedOrigin = (location.state as ReviewNavigationState | null)?.reviewOrigin
  const missingCourseTopicId = savedOrigin && !savedOrigin.course ? savedOrigin.topicId : null
  const originCourse = useApiResource(`review-course:${missingCourseTopicId ?? ''}`, async () => {
    if (!missingCourseTopicId) return null
    return (await learningApi.listTopics()).find((topic) => topic.id === missingCourseTopicId)?.course ?? null
  })
  const reviewOrigin = savedOrigin && originCourse.data
    ? { ...savedOrigin, course: savedOrigin.course ?? originCourse.data }
    : savedOrigin
  const { reviewId = '' } = useParams()
  const resource = useApiResource(`review:${reviewId}`, () => learningApi.getReview(reviewId))
  // A review does not carry the name of its point; the basket that lists it does. A finished review is no longer listed.
  const basket = useApiResource(`review-name:${reviewId}`, () => learningApi.getReviewBasket())

  if (resource.status === 'loading') return <PageSkeleton label="Đang tải bài ôn…" variant="article" />
  if (resource.status === 'error' && resource.error) return <ApiErrorState error={resource.error} onRetry={resource.reload} />
  if (!resource.data) return null
  const pointName = [basket.data?.required, basket.data?.weak, basket.data?.consolidate, basket.data?.due]
    .flatMap((items): Array<{ reviewId: string | null; name: string }> => items ?? [])
    .find((item) => item.reviewId === reviewId)?.name
  const review = pointName
    ? { ...resource.data, knowledgePoint: { ...resource.data.knowledgePoint, title: pointName } }
    : resource.data
  return (
    <ReviewView
      isSpeaking={review.skill === 'SPEAKING'}
      key={`${review.reviewId}:${review.stage}:${review.set?.setId ?? 'theory'}:${review.status}:${review.state ?? 'ACTIVE'}`}
      onAdvance={async () => {
        const next = await learningApi.getReview(review.reviewId)
        resource.mutate((current) => current.reviewId === next.reviewId ? next : current)
      }}
      onReload={resource.reload}
      review={review}
      reviewOrigin={reviewOrigin}
    />
  )
}

function resumePath(review: Pick<ReviewDetail, 'resumeLessonId' | 'topicId'>) {
  if (review.resumeLessonId) return `/learn/lessons/${review.resumeLessonId}`
  if (review.topicId) return topicPagePath(review.topicId)
  return '/learn'
}

function toExerciseBlock(title: string, questions: Question[], code: string, setId: string): ExerciseBlockData {
  return {
    id: setId,
    sortOrder: 1,
    type: 'EXERCISE',
    title,
    instructions: 'Trả lời các câu dưới đây.',
    knowledgePointCode: code,
    questions,
    state: 'NOT_ATTEMPTED',
    savedAnswers: null,
    solutions: null,
  }
}

function ReviewView({ review, isSpeaking, onAdvance, onReload, reviewOrigin }: {
  review: ReviewDetail
  /** A Speaking set has no passage or audio, so its questions fill the whole block instead of sitting in the right half. */
  isSpeaking: boolean
  onAdvance: () => Promise<void>
  onReload: () => void
  reviewOrigin?: ReviewOrigin
}) {
  const [result, setResult] = useState<ReviewSubmissionResult | null>(null)
  const [advancing, setAdvancing] = useState(false)
  const [advanceError, setAdvanceError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const status = result?.status ?? review.status
  // The set that just failed ended the review's hold on the path: it is still open, but as an optional review.
  const movedToBasket = result?.status === 'PENDING' && result.blocking === false && review.blocking !== false
  // Keep the submitted set visible until the learner explicitly moves to the server's next stage.
  const stage = review.stage
  // A Writing criterion review is written, not answered: its own flow replaces the theory gate and the question set.
  const writing = review.status === 'PENDING' && isWritingReview(review) && (review.state ?? 'ACTIVE') === 'ACTIVE'
  const set = !writing && review.status === 'PENDING' && stage === 'PRACTICE' ? review.set : null
  const showTheoryGate = !writing && review.status === 'PENDING' && stage === 'THEORY'
  // The theory step asks its quick-check questions first; the learner sees the answers, then moves on to the practice
  // set. A theory step without questions only asks the learner to confirm that it was read.
  const quickCheck = showTheoryGate ? review.quickCheck ?? [] : []
  const [theoryChecked, setTheoryChecked] = useState(false)
  const parents: TrailItem[] = [{ label: 'Khóa học', to: '/learn' }]
  if (reviewOrigin) {
    if (reviewOrigin.course) {
      parents.push({ label: reviewOrigin.course.title, to: courseTopicPath(reviewOrigin.course.id, reviewOrigin.topicId) })
    }
    parents.push(
      { label: reviewOrigin.topicTitle, to: topicPagePath(reviewOrigin.topicId) },
      { label: reviewOrigin.lessonLabel, to: lessonPracticePath(reviewOrigin.lessonId) },
    )
  } else if (review.resumeLessonId) {
    parents.push({ label: 'Bài học', to: lessonPracticePath(review.resumeLessonId) })
  } else if (review.topicId) {
    parents.push({ label: 'Danh sách bài học', to: topicPagePath(review.topicId) })
  }

  async function submitPractice(activeSet: ReviewSet, answers: AnswerInput[]) {
    try {
      const outcome = await learningApi.submitReview(review.reviewId, {
        requestId: newRequestId(),
        setId: activeSet.setId,
        answers,
      })
      // A review that moved to the basket no longer holds the lessons back, even though it is still open.
      if (outcome.status !== 'PENDING' || outcome.blocking === false) resolvePendingReview(review.reviewId)
      setResult(outcome)
      return outcome
    } catch (reason) {
      const error = toApiError(reason)
      reportApiError(error)
      if (error.code === 'REVIEW_SET_CLOSED' || error.code === 'REVIEW_REQUIRED') onReload()
      throw error
    }
  }

  async function advanceReview() {
    if (advancing) return
    setAdvancing(true)
    setAdvanceError(null)
    try {
      await onAdvance()
    } catch (reason) {
      const error = toApiError(reason)
      reportApiError(error)
      setAdvanceError(`${error.message} Hãy thử tiếp tục.`)
    } finally {
      setAdvancing(false)
    }
  }

  /** Grades the quick check. The server moves the review to its practice step, but the page stays to show the answers. */
  async function submitQuickCheck(answers: AnswerInput[]): Promise<GradedOutcome> {
    try {
      const checked = await learningApi.submitTheoryCheck(review.reviewId, { requestId: newRequestId(), answers })
      setTheoryChecked(true)
      const percent = checked.total > 0 ? Math.round((checked.correct / checked.total) * 100) : 100
      return { passed: percent >= 70, percent, correctCount: checked.correct, totalCount: checked.total, results: checked.results }
    } catch (reason) {
      const error = toApiError(reason)
      reportApiError(error)
      throw error
    }
  }

  /** A theory step without quick-check questions only asks the learner to confirm that the theory was read. */
  async function confirmTheory() {
    setConfirming(true)
    setConfirmError(null)
    try {
      await learningApi.submitTheoryCheck(review.reviewId, { requestId: newRequestId(), answers: [] })
      onReload()
    } catch (reason) {
      const error = toApiError(reason)
      reportApiError(error)
      setConfirmError(error.message)
    } finally {
      setConfirming(false)
    }
  }

  return (
    <article className="lp-page lp-review-page" aria-labelledby="lp-review-title">
      <StudyActivityTracker sourceType="REVIEW" sourceId={review.reviewId} enabled={status === 'PENDING'} />
      <LearnTrail
        items={[
          ...parents,
          { label: `Bài ôn · ${review.knowledgePoint.title}` },
        ]}
      />
      <header className="lp-review-head">
        <p className="lp-eyebrow">
          {review.blocking === false ? 'Bài ôn tự chọn' : 'Bài ôn bắt buộc'}
          {stage ? ` · Bước ${stage === 'THEORY' ? (writing ? 'nhắc lại' : 'đọc lý thuyết') : (writing ? 'viết bài' : 'luyện tập')}` : ''}
        </p>
        <h1 id="lp-review-title">{review.knowledgePoint.title}</h1>
        {review.status === 'PENDING' && review.failedSets > 0 ? (
          <p>Số {writing ? 'đề' : 'bộ'} chưa đạt: {review.failedSets}{review.maxFailedSets !== null ? `/${review.maxFailedSets}` : ''}.</p>
        ) : null}
        {status === 'PENDING' && reviewReasonText(review) ? <p className="lp-review-reason">{reviewReasonText(review)}</p> : null}
      </header>

      {status === 'PENDING' && review.errorTrap ? <ErrorHintNote hint={review.errorTrap} variant="review" /> : null}

      {status === 'PENDING' && review.state === 'DIAGNOSING' && review.diagnosticSessionId ? (
        <DiagnosisPanel onChanged={onReload} review={review} />
      ) : null}
      {status === 'PENDING' && review.state === 'WAITING_ON_PREREQUISITES' ? <WaitingPanel review={review} /> : null}
      {status === 'SKIPPED' && review.diagnosticSessionId ? (
        <DiagnosisPanel onChanged={onReload} review={review} rootSkipped />
      ) : null}

      {writing ? (
        <WritingReviewFlow
          advanceError={advanceError}
          advancing={advancing}
          confirmError={confirmError}
          confirming={confirming}
          onAdvance={() => void advanceReview()}
          onConfirmTheory={() => void confirmTheory()}
          onReload={onReload}
          resumeTo={resumePath(review)}
          review={review}
        />
      ) : review.theory.length > 0 ? (
        <section className="lp-theory" aria-labelledby="lp-theory-title">
          <h2 id="lp-theory-title"><BookOpenCheck aria-hidden="true" size={20} />Lý thuyết cần nhớ</h2>
          <LessonSummary markdown={review.theory.join('\n\n')} />
        </section>
      ) : review.theoryScope === 'NO_LESSON' ? (
        <p className="lp-hint" role="note">
          Kiến thức này chưa có bài học trong lộ trình của bạn. Hãy làm bộ câu hỏi và đọc lời giải sau khi nộp.
        </p>
      ) : null}

      {quickCheck.length > 0 ? (
        <section aria-label="Kiểm tra nhanh lý thuyết">
          <ExerciseBlock
            allowResubmit={false}
            block={toExerciseBlock('Kiểm tra nhanh', quickCheck, review.knowledgePoint.code, `${review.reviewId}:quick-check`)}
            onSubmit={submitQuickCheck}
          />
          {theoryChecked ? (
            <div className="lp-complete-bar">
              <p>Xem lại đáp án và giải thích ở trên, rồi sang bước luyện tập.</p>
              <Button className="lp-btn lp-btn--accent lp-btn--cta" onClick={onReload} type="button">
                Tiếp tục luyện ôn<ArrowRight aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}

      {showTheoryGate && quickCheck.length === 0 ? (
        <section className="lp-complete-bar" aria-label="Xác nhận đã đọc lý thuyết">
          <p>Xác nhận đã đọc lý thuyết để sang bước luyện tập.</p>
          <Button
            className="lp-btn lp-btn--accent lp-btn--cta"
            disabled={confirming}
            type="button"
            onClick={() => void confirmTheory()}
          >
            Tiếp tục luyện ôn
          </Button>
          {confirmError ? <p className="lp-error" role="alert">{confirmError}</p> : null}
        </section>
      ) : null}

      {set ? (
        <section
          className={`lp-split${isSpeaking && !set.audio?.mediaUrl && set.passage.paragraphs.length === 0 && !set.passage.title ? ' lp-split--single' : ''}`}
          aria-label="Bộ câu hỏi ôn"
        >
          <div className="lp-split__passage">
            {set.audio?.mediaUrl ? <AudioBlock audio={set.audio} title="Audio ôn"
        refreshAudioUrl={async () => (await learningApi.getReview(review.reviewId)).set?.audio?.mediaUrl ?? null} /> : null}
            {set.passage.paragraphs.length > 0 || set.passage.title ? <PassageBlock passage={set.passage} /> : null}
          </div>
          <div className="lp-split__work">
            <ExerciseBlock
              allowResubmit={false}
              block={toExerciseBlock(
                `Bộ ${set.attemptNumber}${set.maxAttempts ? `/${set.maxAttempts}` : ''} · ${set.packageCode}`,
                set.questions,
                review.knowledgePoint.code,
                set.setId,
              )}
              failedFooter={movedToBasket ? (
                <div className="lp-review-retry">
                  <p>
                    Bài ôn này đã chuyển vào giỏ ôn, bạn có thể học tiếp. Bạn vẫn có thể quay lại ôn điểm này bất cứ lúc nào.
                  </p>
                  <Button asChild className="lp-btn lp-btn--accent">
                    <Link to={resumePath(review)}>Học tiếp<ArrowRight aria-hidden="true" /></Link>
                  </Button>
                  <Button asChild className="lp-btn">
                    <Link to="/learn/review-basket">Mở giỏ ôn</Link>
                  </Button>
                </div>
              ) : result?.status === 'PENDING' ? (
                <div className="lp-review-retry">
                  <p>
                    Đã dùng {result.failedSets}{review.maxFailedSets !== null ? `/${review.maxFailedSets}` : ''} bộ.
                    {' '}Tiếp tục khi bạn đã xem xong kết quả.
                  </p>
                  <Button className="lp-btn" disabled={advancing} onClick={() => void advanceReview()} type="button">
                    {advancing ? <Loader2 aria-hidden="true" className="lp-spin" /> : <RefreshCw aria-hidden="true" />}
                    {advancing ? 'Đang tải…' : 'Làm bộ tiếp theo'}
                  </Button>
                  {advanceError ? <p className="lp-error" role="alert">{advanceError}</p> : null}
                </div>
              ) : null}
              onSubmit={(answers) => submitPractice(set, answers)}
            />
            <RewardSummary gamification={result?.gamification ?? null} />
          </div>
        </section>
      ) : null}
      {status === 'DONE' || status === 'SKIPPED' || status === 'CANCELLED' ? <ReviewOutcome review={review} status={status} /> : null}
    </article>
  )
}

/** What a finished review says of itself: done, skipped to let the learner go on, or cancelled with the grading that raised it. */
const OUTCOME = {
  DONE: { title: 'Đã hoàn thành bài ôn', text: 'Lộ trình đã mở lại. Bạn có thể học tiếp.', Icon: BookOpenCheck, quiet: false },
  SKIPPED: { title: 'Đã bỏ qua bài ôn', text: 'Bài ôn được bỏ qua để bạn tiếp tục học.', Icon: SkipForward, quiet: true },
  CANCELLED: {
    title: 'Đã hủy bài ôn',
    text: 'Bài ôn đã bị hủy vì kết quả chấm AI tạo ra nó đã được xem xét lại theo báo cáo của bạn. Bạn có thể học tiếp.',
    Icon: Ban,
    quiet: true,
  },
} as const

function ReviewOutcome({ review, status }: { review: ReviewDetail; status: 'DONE' | 'SKIPPED' | 'CANCELLED' }) {
  const outcome = OUTCOME[status]
  return (
    <section className={`lp-done${outcome.quiet ? ' lp-done--review' : ''}`} role="status" aria-labelledby="lp-review-outcome">
      <span className="lp-done__icon" aria-hidden="true"><outcome.Icon size={24} /></span>
      <div className="lp-done__body">
        <h2 id="lp-review-outcome">{outcome.title}</h2>
        <p>{outcome.text}</p>
      </div>
      <div className="lp-done__actions">
        <Button asChild className="lp-btn lp-btn--accent lp-btn--cta">
          <Link to={resumePath(review)}>Học tiếp<ArrowRight aria-hidden="true" /></Link>
        </Button>
      </div>
    </section>
  )
}
