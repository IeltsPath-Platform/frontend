import { StudyActivityTracker } from '@/features/study-time/StudyActivityTracker'
import { Fragment, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowRight, CheckCircle2, CircleDot, Loader2, Lock, ShieldAlert } from 'lucide-react'
import { Spinner } from '@/components/loading/Loading'
import { Button } from '@/components/ui/button'
import type {
  AnswerInput,
  ExerciseBlockData,
  LessonPracticeSets,
  PracticeAttemptView,
  PracticeSetItem,
  PracticeSubmissionResult,
  ReviewRef,
} from '~types/learningPath'
import { learningApi, toApiError, userMessage } from '../api'
import { AudioBlock } from './blocks/AudioBlock'
import { ExerciseBlock } from './blocks/ExerciseBlock'
import { PassageBlock } from './blocks/PassageBlock'
import { PracticeAttemptReview } from './PracticeAttemptReview'
import { PracticeEssays } from './PracticeEssays'
import { PracticeSpeaking } from './PracticeSpeaking'
import { PracticeReviewNotice } from './PracticeReviewNotice'
import { ApiErrorState, PageSkeleton } from './PageState'
import { RewardSummary } from './RewardSummary'
import { newRequestId } from '../lib/requestId'
import { startStudyPointPractice } from '../lib/studyPointPractice'
import { reportApiError, reviewRefsFromSubmission, setPendingReviews } from '../lib/reviewGate'
import { useNamedReviews } from '../lib/reviewNames'
import { useApiResource } from '../lib/useApiResource'
import type { ReviewOrigin } from '../lib/routes'
import { StatusArt } from '@/components/StatusArt'

type ItemMeta = { label: string; tone: 'success' | 'accent' | 'locked'; icon: typeof Lock }

const ITEM_META: Partial<Record<PracticeSetItem['status'], ItemMeta>> = {
  IN_PROGRESS: { label: 'Đang làm', tone: 'accent', icon: CircleDot },
  PASSED: { label: 'Đã đạt', tone: 'success', icon: CheckCircle2 },
  LOCKED: { label: 'Chưa mở', tone: 'locked', icon: Lock },
}

/** A set of only Writing has one graded essay, so a percentage of right answers says nothing about the band. */
function writingOnly(item: PracticeSetItem): boolean {
  return item.skills?.length === 1 && item.skills[0] === 'WRITING'
}

/**
 * A submitted set has done its part for the lesson, passed or not: a failed one only waits for the review it created.
 * A blocking review holds the lesson, a suggested one only invites the learner back. Once the reviews are finished,
 * the set is done and is never required again.
 */
function itemMeta(item: PracticeSetItem, review: 'BLOCKING' | 'SUGGESTED' | 'NONE'): ItemMeta | undefined {
  if (item.status !== 'ATTEMPTED') return ITEM_META[item.status]
  if (review === 'BLOCKING') return { label: 'Cần làm bài ôn', tone: 'accent', icon: ShieldAlert }
  if (review === 'SUGGESTED') return { label: 'Nên ôn lại', tone: 'accent', icon: CircleDot }
  return { label: 'Đã xong', tone: 'success', icon: CheckCircle2 }
}

const PRACTICE_STATUS_TEXT: Record<string, string> = {
  REQUIRED: 'Bắt buộc: làm hết các bộ dưới đây, và bài ôn nếu có, để hoàn thành bài và mở bài tiếp theo.',
  PASSED: 'Đã đạt phần luyện tập của bài, bài tiếp theo đã mở. Các bộ còn lại là tùy chọn để luyện thêm.',
  LOCKED: 'Chưa mở',
}
/** Shown on a set the learner has already handed in: the redo is practice only, it moves neither mastery nor XP. */
const REDO_NOTE = 'Bạn đã làm bộ này trước đó, nên lần làm lại này chỉ để luyện thêm: kết quả không được ghi vào mức thành thạo và không tính XP.'
const SOFT_PASS_TEXT ='Bài tiếp theo đã mở. Nên làm các bài ôn gợi ý để củng cố điểm còn yếu.'

/** The Practice of a lesson: the pending reviews it created, then its sets. */
export function LessonPractice({ lessonId, onChanged, reviewOrigin }: {
  lessonId: string
  onChanged?: () => void
  reviewOrigin?: ReviewOrigin
}) {
  const resource = useApiResource(`practice:${lessonId}`, () => learningApi.getLessonPracticeSets(lessonId))
  const reviews = useApiResource(`practice-reviews:${lessonId}`, async () =>
    (await learningApi.getPendingReviews()).filter((review) => review.lessonId === lessonId))
  const namedReviews = useNamedReviews(reviews.data ?? [])
  const reloadAll = () => {
    resource.reload()
    reviews.reload()
    onChanged?.()
  }

  // The pending reviews decide what the section shows first, so wait for them too instead of letting them pop in later.
  if (resource.status === 'loading' || reviews.status === 'loading') {
    return (
      <div className="lp-practice-loading">
        <p className="lp-practice-loading__label"><Spinner /> Đang tải bài luyện tập…</p>
        <PageSkeleton label="Đang tải bài luyện tập…" variant="list" />
      </div>
    )
  }
  if (resource.status === 'error' && resource.error) return <ApiErrorState error={resource.error} onRetry={resource.reload} />
  if (!resource.data) return null
  return (
    <PracticeView
      catalog={resource.data}
      onReload={reloadAll}
      reviewOrigin={reviewOrigin}
      reviews={namedReviews}
    />
  )
}

function PracticeView({ catalog, onReload, reviewOrigin, reviews }: {
  catalog: LessonPracticeSets
  onReload: () => void
  reviewOrigin?: ReviewOrigin
  reviews: ReviewRef[]
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const [active, setActive] = useState<{ item: PracticeSetItem; attempt: PracticeAttemptView } | null>(null)
  const [startingId, setStartingId] = useState<string | null>(null)
  const [reviewing, setReviewing] = useState<PracticeSetItem | null>(null)
  const [submission, setSubmission] = useState<PracticeSubmissionResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function startSet(item: PracticeSetItem) {
    if (item.status === 'LOCKED' || item.accessLevel === 'PREMIUM') return
    setStartingId(item.packageId)
    setError(null)
    setSubmission(null)
    try {
      const attempt = await learningApi.startPracticeAttempt(catalog.lessonId, item.packageId)
      setActive({ item, attempt })
    } catch (reason) {
      const apiError = toApiError(reason)
      // No hearts: the owl's popup takes over, so the list shows no error of its own.
      reportApiError(apiError)
      if (apiError.code !== 'HEARTS_DEPLETED') setError(userMessage(apiError))
    } finally {
      setStartingId(null)
    }
  }

  async function submit(answers: AnswerInput[]) {
    if (!active) throw new Error('Chưa có attempt')
    try {
      const outcome = await learningApi.submitPracticeAttempt(active.attempt.attemptId, {
        requestId: newRequestId(),
        answers,
      })
      setSubmission(outcome)
      if (outcome.reviewsCreated.length > 0) {
        setPendingReviews(reviewRefsFromSubmission(outcome.reviewsCreated, catalog.lessonId))
      }
      return {
        passed: outcome.passed,
        percent: Math.round(outcome.percent * (outcome.percent <= 1 ? 100 : 1)),
        correctCount: outcome.correct,
        totalCount: outcome.total,
        results: outcome.results,
      }
    } catch (reason) {
      const apiError = toApiError(reason)
      reportApiError(apiError)
      throw apiError
    }
  }

  if (reviewing?.lastAttemptId) {
    return <PracticeAttemptReview attemptId={reviewing.lastAttemptId} item={reviewing} onBack={() => setReviewing(null)} />
  }

  if (active) {
    const percentDisplay = submission
      ? Math.round(submission.percent * (submission.percent <= 1 ? 100 : 1))
      : null
    const hasEssays = active.attempt.essays.length > 0
    // A set of essays only has no questions to answer: it is handed in once every essay is graded.
    const essayOnly = hasEssays && active.attempt.questions.length === 0
    const recordedItems = active.attempt.recorded ?? []
    const hasRecorded = recordedItems.length > 0
    // A set of recorded answers only has nothing to choose: it is handed in once the answer is graded.
    const recordedOnly = hasRecorded && !hasEssays && active.attempt.questions.length === 0
    const backToList = () => { setActive(null); setSubmission(null); onReload() }
    const speaking = hasRecorded ? (
      <PracticeSpeaking
        attemptId={active.attempt.attemptId}
        done={submission ? (
          <>
            <p role="status">
              {submission.passed
                ? 'Bài nói đạt. Bộ luyện tập đã được ghi nhận.'
                : 'Bài nói chưa đạt, nhưng bộ này vẫn được tính là đã làm.'}
            </p>
            <Button className="lp-btn lp-btn--accent" onClick={backToList} type="button">
              Về danh sách luyện tập
            </Button>
          </>
        ) : null}
        finished={Boolean(submission)}
                onFinish={async () => { await submit([]) }}
        recorded={recordedItems}
        title={active.item.title}
      />
    ) : null
    const essays = hasEssays ? (
      <PracticeEssays
        attemptId={active.attempt.attemptId}
        done={submission ? (
          <>
            <p role="status">
              {submission.passed
                ? 'Bài viết đạt. Bộ luyện tập đã được ghi nhận.'
                : 'Bài viết chưa đạt, nhưng bộ này vẫn được tính là đã làm.'}
            </p>
            <Button className="lp-btn lp-btn--accent" onClick={backToList} type="button">
              Về danh sách luyện tập
            </Button>
          </>
        ) : null}
        essays={active.attempt.essays}
        finished={Boolean(submission)}
        onExit={backToList}
        onFinish={async () => { await submit([]) }}
        onPractise={(point) => startStudyPointPractice(point, `${location.pathname}${location.search}`, navigate)}
      />
    ) : null
    return (
      <section className="lp-practice" aria-label={recordedOnly ? active.item.title : undefined}
        aria-labelledby={recordedOnly ? undefined : 'lp-practice-attempt-title'}>
        <StudyActivityTracker sourceType="PRACTICE" sourceId={active.attempt.attemptId} enabled={!submission} />
        {recordedOnly ? (
          // The lesson's own title is already on the page, and the prompt is the heading of the answer.
          active.item.revealed ? <p className="lp-hint lp-hint--warn" role="status">
              <AlertTriangle aria-hidden="true" size={16} /> {REDO_NOTE}
            </p> : null
        ) : (
        <header className="lp-lesson-head lp-practice-attempt-head">
          <p className="lp-eyebrow">Luyện thêm · {active.item.code}</p>
          <h2 id="lp-practice-attempt-title">{active.item.title}</h2>
          {active.item.revealed ? (
            <p className="lp-hint lp-hint--warn" role="status">
              <AlertTriangle aria-hidden="true" size={16} /> {REDO_NOTE}
            </p>
          ) : null}
        </header>
        )}
        {essayOnly || recordedOnly ? (
          <>
            {essays}
            {speaking}
            <RewardSummary gamification={submission?.gamification ?? null} />
          </>
        ) : (
        <section className={`lp-split${active.attempt.passage || active.attempt.audio ? '' : ' lp-split--single'}`} aria-label="Bài luyện thêm">
          <div className="lp-split__passage">
            {active.attempt.audio?.mediaUrl ? <AudioBlock audio={active.attempt.audio} title="Audio luyện"
        refreshAudioUrl={async () => {
          const view = await learningApi.getPracticeAttempt(active.attempt.attemptId)
          return 'audio' in view ? view.audio?.mediaUrl ?? null : null
        }} /> : null}
            {active.attempt.passage && (active.attempt.passage.paragraphs.length > 0 || active.attempt.passage.title)
              ? <PassageBlock passage={active.attempt.passage} />
              : null}
          </div>
          <div className="lp-split__work">
            {essays}
            {speaking}
            <ExerciseBlock
              allowResubmit={false}
              block={toExerciseBlock(active)}
              failedFooter={submission && !submission.passed ? (
                <div className="lp-review-retry">
                  <p>Chọn một bộ khác, hoặc làm bài ôn nếu hệ thống đã tạo cho bạn.</p>
                  <Button className="lp-btn" onClick={() => { setActive(null); setSubmission(null); onReload() }} type="button">
                    Về danh sách
                  </Button>
                </div>
              ) : null}
              onSubmit={submit}
            />
            <RewardSummary gamification={submission?.gamification ?? null} />
            {submission ? <PracticeReviewNotice created={submission.reviewsCreated} reviewOrigin={reviewOrigin} /> : null}
            {submission?.passed ? (
              <div className="lp-done" role="status">
                <p>Đã đạt bộ luyện thêm ({percentDisplay}%).</p>
                <Button className="lp-btn lp-btn--cta" onClick={() => { setActive(null); setSubmission(null); onReload() }} type="button">
                  Tiếp tục luyện / về topic
                </Button>
              </div>
            ) : null}
          </div>
        </section>
        )}
      </section>
    )
  }

  // A review sits right under the set whose attempt created it. Reviews without a set in this list, such as the ones
  // an assessment created, come first.
  const setIds = new Set(catalog.items.map((item) => item.packageId))
  const reviewsBySet = new Map<string, ReviewRef[]>()
  const looseReviews: ReviewRef[] = []
  for (const review of reviews) {
    if (review.sourcePackageId && setIds.has(review.sourcePackageId)) {
      reviewsBySet.set(review.sourcePackageId, [...(reviewsBySet.get(review.sourcePackageId) ?? []), review])
    } else {
      looseReviews.push(review)
    }
  }
  const openItems = catalog.items.filter((item) => item.accessLevel !== 'PREMIUM')
  // The highlighted set is the one the learner still owes: a set already submitted is never the next step.
  const primaryId = (openItems.find((item) => item.status === 'IN_PROGRESS')
    ?? openItems.find((item) => item.status === 'AVAILABLE'))?.packageId

  return (
    <section className="lp-practice" aria-labelledby="lp-practice-title">
      <header className="lp-practice-head">
        <div className="lp-practice-head__heading">
          <h2 id="lp-practice-title">Luyện tập</h2>
          {catalog.items.length > 0 ? <span className="lp-practice-head__count">{catalog.items.length} bộ bài tập</span> : null}
        </div>
        <p className="lp-practice-head__lead">
          {catalog.practiceStatus === 'PASSED' && catalog.practicePassReason === 'ATTEMPT_NOT_BLOCKED'
            ? SOFT_PASS_TEXT
            : (PRACTICE_STATUS_TEXT[catalog.practiceStatus] ?? catalog.practiceStatus)}
        </p>
      </header>
      {error ? <p className="lp-error" role="alert">{error}</p> : null}
      {looseReviews.some((review) => review.blocking === false) ? (
        <p className="lp-hint" role="status">
          Hệ thống gợi ý bài ôn tự chọn cho những tiêu chí bài viết chưa đạt. Bạn có thể làm ngay hoặc để sau, bài ôn này không chặn bài học.
        </p>
      ) : null}
      {catalog.items.length === 0 && reviews.length === 0 ? (
        <StatusArt compact kind="empty" title="Bài này không có bộ luyện thêm." />
      ) : (
        <ul className="lp-practice-list" aria-label="Bài ôn và các bộ luyện thêm">
          {looseReviews.map((review) => <ReviewCard key={review.reviewId} review={review} reviewOrigin={reviewOrigin} />)}
          {catalog.items.map((item) => {
            const setReviews = reviewsBySet.get(item.packageId) ?? []
            const meta = itemMeta(item, setReviews.some((review) => review.blocking !== false) ? 'BLOCKING'
              : setReviews.length > 0 ? 'SUGGESTED' : 'NONE')
            const StateIcon = meta?.icon
            const withoutLabel = item.title.replace(/^(?:Luyện thêm|Luyện tập)\s+/i, '')
            const title = withoutLabel.startsWith(`${item.code}:`)
              ? withoutLabel.slice(item.code.length + 1).trim() || item.title
              : withoutLabel
            const premium = item.accessLevel === 'PREMIUM'
            const canStart = !premium && (item.status === 'AVAILABLE' || item.status === 'IN_PROGRESS' || item.status === 'ATTEMPTED' || item.status === 'PASSED')
            const disabled = !canStart || startingId === item.packageId
            const label = premium
              ? 'Premium'
              : item.status === 'LOCKED'
                ? 'Khóa'
                : item.status === 'PASSED' || item.status === 'ATTEMPTED'
                  ? 'Làm lại'
                  : startingId === item.packageId
                    ? 'Đang mở…'
                    : item.status === 'IN_PROGRESS'
                      ? 'Làm tiếp'
                      : 'Bắt đầu'
            return (
            <Fragment key={item.packageId}>
              <li className={`lp-practice-card${item.packageId === primaryId ? ' is-current' : ''}${premium ? ' is-premium' : ''}`}>
                <div className="lp-practice-card__body">
                  <span className="lp-practice-card__code">{item.code}</span>
                  <h3>{title}</h3>
                  <p>{item.questionCount} câu{item.bestPercent != null && !writingOnly(item) ? ` · điểm cao nhất ${Math.round(item.bestPercent * (item.bestPercent <= 1 ? 100 : 1))}%` : ''}</p>
                  {item.revealed && (item.status === 'AVAILABLE' || item.status === 'IN_PROGRESS') ? (
                    <p className="lp-hint lp-hint--warn">Đáp án bộ này đã hiện ở bài ôn, nên lần làm này không được tính điểm.</p>
                  ) : null}
                  {premium ? <p className="lp-hint">Bộ Premium, chưa mở trong giai đoạn này.</p> : null}
                </div>
                <div className="lp-practice-card__aside">
                  {meta && StateIcon ? <span className={`lp-practice-card__status lp-practice-card__status--${meta.tone}`}>
                    <StateIcon aria-hidden="true" size={14} />{meta.label}
                  </span> : null}
                  {item.status === 'LOCKED' && !premium ? null : <span className="lp-practice-card__actions">
                  {item.lastAttemptId && (item.status === 'PASSED' || item.status === 'ATTEMPTED') ? (
                    <Button
                      aria-label={`Xem kết quả: ${item.title}`}
                      className="lp-btn lp-practice-card__action"
                      onClick={() => setReviewing(item)}
                      type="button"
                      variant="ghost"
                    >
                      Xem kết quả
                    </Button>
                  ) : null}
                  <Button
                    aria-label={`${label}: ${item.title}`}
                    className={`lp-btn lp-practice-card__action${item.packageId === primaryId ? ' is-primary' : ''}`}
                    disabled={disabled}
                    type="button"
                    variant="ghost"
                    onClick={() => void startSet(item)}
                  >
                    {startingId === item.packageId ? <Loader2 aria-hidden="true" className="lp-spin" /> : null}
                    {label}
                    {startingId === item.packageId || !canStart ? null : <ArrowRight aria-hidden="true" size={16} />}
                  </Button>
                  </span>}
                </div>
              </li>
              {reviewsBySet.get(item.packageId)?.map((review) => <ReviewCard key={review.reviewId} review={review} reviewOrigin={reviewOrigin} />)}
            </Fragment>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** A pending review of the lesson, in the list of its Practice. */
function ReviewCard({ review, reviewOrigin }: { review: ReviewRef; reviewOrigin?: ReviewOrigin }) {
  const blocking = review.blocking !== false
  const Icon = blocking ? ShieldAlert : CircleDot
  return (
    <li className={`lp-practice-card is-review${blocking ? '' : ' is-optional'}`}>
      <div className="lp-practice-card__body">
        <span className="lp-practice-card__code">{blocking ? 'Bài ôn bắt buộc' : 'Bài ôn tự chọn'}</span>
        <h3>{review.knowledgePointTitle}</h3>
        <p>{blocking ? 'Làm xong để luyện tập tiếp và mở bài sau.' : 'Ôn thêm để củng cố kiến thức; bạn vẫn có thể học tiếp.'}</p>
      </div>
      <div className="lp-practice-card__aside">
        <span className={`lp-practice-card__status${blocking ? ' lp-practice-card__status--accent' : ''}`}>
          <Icon aria-hidden="true" size={13} />
          {blocking ? 'Cần làm' : 'Tự chọn'}
        </span>
        <Button asChild className="lp-btn lp-practice-card__action is-primary" variant="ghost">
          <Link to={`/learn/reviews/${review.reviewId}`} state={reviewOrigin ? { reviewOrigin } : undefined}>
            {blocking ? 'Làm bài ôn' : 'Tiếp tục ôn'}<ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </li>
  )
}

function toExerciseBlock(active: { item: PracticeSetItem; attempt: PracticeAttemptView }): ExerciseBlockData {
  return {
    id: active.attempt.attemptId,
    sortOrder: 1,
    type: 'EXERCISE',
    title: active.item.title,
    instructions: 'Trả lời hết câu. Đạt mới được tính evidence cho practice của bài.',
    knowledgePointCode: active.item.code,
    questions: active.attempt.questions,
    state: 'NOT_ATTEMPTED',
    savedAnswers: null,
    solutions: null,
  }
}
