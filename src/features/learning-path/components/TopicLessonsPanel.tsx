import { useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, Clock3, Flag, Loader2, Lock, RotateCcw, Trophy } from 'lucide-react'
import type { FinalTestSummary, LessonSummary, ReviewRef } from '~types/learningPath'
import { useToast } from '@/components/toast/toastContext'
import { learningApi, toApiError } from '../api'
import { totalLessonMinutes } from '../lib/lessonMinutes'
import { reportApiError, usePendingReviews } from '../lib/reviewGate'
import { nameReviews } from '../lib/reviewNames'
import { useApiResource } from '../lib/useApiResource'
import { lessonStatusMeta } from '../lib/statusMeta'
import type { CourseUnlockTarget } from '~types/learningPath'
import { UnlockDialog } from './UnlockDialog'
import { StatusArt } from '@/components/StatusArt'

/** Lessons of one topic, shown inside its expanded card on the course screen. Mount it only once the card is first opened. */
export function TopicLessonsPanel({ topicId }: { topicId: string }) {
  const resource = useApiResource(`topic:${topicId}`, () => learningApi.getTopicLessons(topicId))

  if (resource.status === 'loading') {
    return (
      <div aria-busy="true" aria-label="Đang tải danh sách bài học…" className="lp-lgrid lp-lgrid--loading">
        <span className="lp-skeleton-box" />
        <span className="lp-skeleton-box" />
        <span className="lp-skeleton-box" />
      </div>
    )
  }

  if (resource.status === 'error' || !resource.data) {
    return (
      <p className="lp-mini__error" role="alert">
        {resource.error?.message ?? 'Không tải được danh sách bài học.'}{' '}
        <button className="lp-mini__retry" onClick={resource.reload} type="button">Thử lại</button>
      </p>
    )
  }

  return (
    <TopicLessonsView
      finalTest={resource.data.finalTest}
      courseId={resource.data.topic.course?.id ?? null}
      skill={resource.data.topic.skill ?? null}
      lessons={resource.data.lessons}
      onChanged={resource.reload}
      pendingReviews={resource.data.pendingReviews}
      topicId={topicId}
    />
  )
}

/**
 * What unlocks a paid lesson of a topic: its own skill for Listening, Reading and Writing; the four-skill combo for a
 * topic outside those skills (Grammar, Vocabulary...), which no single-skill unlock covers. Speaking is not sold yet.
 */
function unlockTargetOf(skill: string | null): CourseUnlockTarget | null {
  const key = skill?.toUpperCase() ?? null
  if (key === 'LISTENING' || key === 'READING' || key === 'WRITING') return key
  return key === 'SPEAKING' ? null : 'COMBO'
}

/** The lessons and the topic test of one topic, once loaded. */
export function TopicLessonsView({
  lessons: unsorted,
  finalTest,
  topicId,
  onChanged,
  pendingReviews = [],
  showCounts = true,
  courseId = null,
  skill = null,
}: {
  lessons: LessonSummary[]
  finalTest: FinalTestSummary
  topicId: string
  onChanged: () => void
  /** Pending reviews are announced in the lesson's accessible label. */
  pendingReviews?: ReviewRef[]
  /** The "4 bài học · khoảng 40 phút" line; off where the page already says it. */
  showCounts?: boolean
  courseId?: string | null
  skill?: string | null
}) {
  const [unlockTarget, setUnlockTarget] = useState<CourseUnlockTarget | null>(null)
  const lessons = [...unsorted].sort((a, b) => a.sortOrder - b.sortOrder)
  if (lessons.length === 0) return <StatusArt compact kind="empty" title="Chặng này chưa có bài học." />

  // A lesson behind the paywall is not the one to continue with: opening it would only be refused.
  const nextId = lessons.find((lesson) => lesson.status === 'AVAILABLE' && !lesson.paywall)?.id ?? null
  const totalMinutes = totalLessonMinutes(lessons)
  const target = unlockTargetOf(skill)

  return (
    <>
      {showCounts ? (
        <div className="lp-panelhead">
          <span>{lessons.length} bài học</span>
          {totalMinutes > 0 ? (
            <span>
              <Clock3 aria-hidden="true" size={13} />
              khoảng {totalMinutes} phút
            </span>
          ) : null}
        </div>
      ) : null}

      <ol className="lp-lgrid" aria-label="Danh sách bài học">
        {lessons.map((lesson, index) => (
          <LessonTile
            review={pendingReviews.find((review) => review.lessonId === lesson.id && review.blocking !== false)
              ?? pendingReviews.find((review) => review.lessonId === lesson.id)}
            index={index}
            isNext={lesson.id === nextId}
            key={lesson.id}
            lesson={lesson}
            onUnlock={courseId && target ? () => setUnlockTarget(target) : undefined}
          />
        ))}
      </ol>

      <SummitTile
        courseId={courseId}
        lessons={lessons}
        onChanged={onChanged}
        reviewCodes={pendingReviews.map((review) => review.knowledgePointCode)}
        test={finalTest}
        topicId={topicId}
      />
      {courseId && unlockTarget ? <UnlockDialog courseId={courseId} target={unlockTarget} onClose={() => setUnlockTarget(null)} onChanged={onChanged} /> : null}
    </>
  )
}

function LessonTile({ lesson, isNext, review, index, onUnlock }: {
  lesson: LessonSummary
  isNext: boolean
  review?: ReviewRef
  index: number
  onUnlock?: () => void
}) {
  // The server refuses a paywalled lesson even when the learner has reached it in order, so it is drawn closed too.
  const locked = lesson.status === 'LOCKED' || lesson.paywall
  const completed = lesson.status === 'COMPLETED'
  const hasReview = Boolean(review)
  const blockingReview = hasReview && review?.blocking !== false
  const optionalReview = review?.blocking === false
  // Optional consolidation does not undo lesson completion or block progress.
  const needsReview = completed && blockingReview
  // Likewise a lesson whose exercises are passed but whose Practice is not: the next lesson stays closed until it is.
  const needsPractice = completed && !blockingReview && lesson.practiceStatus === 'REQUIRED'
  const pending = needsReview || needsPractice
  const reasonId = `${lesson.id}-tile-reason`
  const action = isNext ? 'Học tiếp' : needsPractice ? 'Luyện tập' : completed ? 'Xem lại' : 'Mở bài'

  const inner = (
    <>
      <span className="lp-ltile__node" aria-hidden="true">
        {locked ? <Lock size={14} />
          : pending ? <RotateCcw size={15} strokeWidth={2.5} />
            : completed ? <Check size={16} strokeWidth={3} /> : lesson.sortOrder}
      </span>

      <span className="lp-ltile__main">
        <span className="lp-ltile__title">{lesson.title}</span>
        <span className="lp-ltile__meta">
          {lesson.estimatedMinutes ? (
            <span className="lp-ltile__time">
              <Clock3 aria-hidden="true" size={13} />
              {lesson.estimatedMinutes} phút
            </span>
          ) : null}
          {needsReview ? <span className="lp-ltile__badge is-review">Cần làm bài ôn</span> : null}
          {optionalReview ? <span className="lp-ltile__badge is-optional">Ôn tự chọn</span> : null}
          {needsPractice ? <span className="lp-ltile__badge is-review">Cần đạt phần Luyện tập</span> : null}
          {lesson.freePreview ? <span className="lp-ltile__badge">Học thử miễn phí</span> : null}
          {locked ? <span className="lp-ltile__reason" id={reasonId}>{lesson.paywall && !onUnlock ? 'Kỹ năng sắp ra mắt.' : lesson.lockedReason ?? (lesson.paywall ? 'Cần mở khóa kỹ năng này.' : 'Chưa mở')}</span> : null}
        </span>
      </span>

      {locked && lesson.paywall && onUnlock ? <button className="lp-ltile__go" onClick={onUnlock} type="button">Mở khóa</button> : null}
      {!locked && !hasReview ? (
        <span className="lp-ltile__go">
          {action}
          <ArrowRight aria-hidden="true" size={14} />
        </span>
      ) : null}
      <span className="lp-sr-only">
        Bài {lesson.sortOrder}, {lessonStatusMeta(lesson.status).label}{hasReview ? optionalReview ? ', có bài ôn tự chọn' : ', có bài ôn bắt buộc' : ''}
      </span>
    </>
  )

  const className = `lp-ltile${isNext ? ' is-next' : ''}${completed && !pending ? ' is-done' : ''}${pending ? ' is-review' : ''}${locked ? ' is-locked' : ''}`
  const style = { '--i': index } as CSSProperties

  return (
    <li style={style}>
      {locked ? (
        <div aria-describedby={reasonId} aria-disabled="true" className={className}>
          {inner}
        </div>
      ) : review ? (
        <div className={className}>
          <Link aria-current={isNext ? 'step' : undefined} className="lp-ltile__lesson-link" to={`/learn/lessons/${lesson.id}`}>
            {inner}
          </Link>
          <span className="lp-ltile__actions">
            <Link className={`lp-ltile__go lp-ltile__go--review${optionalReview ? ' is-optional' : ''}`} to={`/learn/reviews/${review.reviewId}`}>
              {optionalReview ? 'Tiếp tục ôn' : 'Làm bài ôn'}
              <ArrowRight aria-hidden="true" size={14} />
            </Link>
            {/* An optional review holds nothing back, so the way into the lesson stays on the tile. */}
            {optionalReview ? (
              <Link className="lp-ltile__go lp-ltile__go--lesson" to={`/learn/lessons/${lesson.id}`}>
                {action}
                <ArrowRight aria-hidden="true" size={14} />
              </Link>
            ) : null}
          </span>
        </div>
      ) : (
        <Link
          aria-current={isNext ? 'step' : undefined}
          className={className}
          to={`/learn/lessons/${lesson.id}`}
        >
          {inner}
        </Link>
      )}
    </li>
  )
}

/** Names of the points of this chặng that are still weak or waiting for a review. */
async function loadWeakPoints(courseId: string, topicId: string, reviewCodes: string[]): Promise<string[]> {
  try {
    const tree = await learningApi.getLearnerTree(courseId)
    return tree.knowledgePoints
      .filter((point) => point.topic?.topicId === topicId || point.lessons?.some((lesson) => lesson.topicId === topicId))
      // A review reference names its point by the first eight characters of the point id.
      .filter((point) => point.tier === 'PRIORITY' || reviewCodes.includes(point.knowledgePointId.slice(0, 8)))
      .map((point) => point.name)
  } catch {
    // Advice only: the test can still be taken when the tree does not load.
    return []
  }
}

/** The topic test, drawn as the summit the lessons climb to. When it is open, this tile starts it. */
function SummitTile({
  test,
  topicId,
  courseId,
  reviewCodes,
  lessons,
  onChanged,
}: {
  test: FinalTestSummary
  topicId: string
  courseId: string | null
  reviewCodes: string[]
  lessons: LessonSummary[]
  onChanged: () => void
}) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const pendingReviews = usePendingReviews()
  const [starting, setStarting] = useState(false)
  const inFlight = useRef(false)
  const adviseCourseId = test.testStatus === 'NONE' || test.testStatus === 'PASSED' ? null : courseId
  const weakPoints = useApiResource(`topic-weak:${adviseCourseId ?? ''}:${topicId}:${reviewCodes.join(',')}`, async () =>
    adviseCourseId ? loadWeakPoints(adviseCourseId, topicId, reviewCodes) : [])
  // No published topic test: the chặng is passed on its lessons alone, so say there is none.
  if (test.testStatus === 'NONE') {
    return (
      <div className="lp-summit lp-summit--locked">
        <span className="lp-summit__icon" aria-hidden="true"><Flag size={18} /></span>
        <span className="lp-summit__text">
          <span className="lp-summit__title">Bài kiểm tra chặng</span>
          <span className="lp-summit__note">Chặng này chưa có bài kiểm tra.</span>
        </span>
      </div>
    )
  }
  const status = test.testStatus

  async function startTest() {
    if (inFlight.current) return
    inFlight.current = true
    setStarting(true)
    try {
      const assignment = await learningApi.createTestAssignment(topicId)
      const attempt = await learningApi.createAttempt({
        packageVersionId: assignment.packageVersionId, attemptType: 'TOPIC_TEST', mode: 'STANDARD', channel: 'WEB', expiresAt: null,
      })
      navigate(`/learn/tests/${attempt.id}?topic=${topicId}`)
    } catch (reason) {
      const error = toApiError(reason)
      reportApiError(error)
      if (error.code === 'TEST_UNAVAILABLE') {
        toast({ title: 'Chưa có đề cho chặng này. Hãy quay lại sau.', tone: 'error' })
      } else if (error.code === 'PRACTICE_REQUIRED') {
        const ids = new Set(error.details.lessonIds ?? [])
        const titled = lessons.filter((lesson) => ids.has(lesson.id))
        const names = titled.length > 0
          ? titled.map((lesson) => `Bài ${lesson.sortOrder}`).join(', ')
          : `${ids.size || 'một số'} bài`
        toast({ title: `Cần luyện thêm trước khi mở đề: ${names}. Mở bài học tương ứng và đạt phần Luyện tập.`, tone: 'error' })
        onChanged()
      } else if (error.code === 'REVIEW_REQUIRED') {
        const [first] = await nameReviews((error.details.reviews ?? pendingReviews).slice(0, 1))
        toast({
          title: first
            ? `Cần làm bài ôn “${first.knowledgePointTitle}” trước khi làm bài kiểm tra.`
            : 'Cần làm bài ôn trước khi làm bài kiểm tra.',
          tone: 'error',
        })
        onChanged()
      } else if (error.code === 'TEST_LOCKED') {
        toast({ title: 'Bài kiểm tra chưa mở. Hoàn thành bài học, luyện thêm và bài ôn (nếu có).', tone: 'error' })
        onChanged()
      } else {
        toast({ title: `${error.message} Hãy thử lại.`, tone: 'error' })
      }
      inFlight.current = false
      setStarting(false)
    }
  }

  const meta = [
    test.questionCount > 0 ? `${test.questionCount} câu hỏi` : null,
    'cần đạt từ 70%',
    test.lastPercent !== null ? `lần gần nhất ${test.lastPercent}%` : null,
  ].filter(Boolean).join(' · ')
  const text =
    status === 'PASSED'
      ? `Đã đạt${test.lastPercent !== null ? ` · ${test.lastPercent}%` : ''}`
      : status === 'AVAILABLE'
        ? meta
        : 'Mở khi bạn hoàn thành mọi bài học, phần luyện thêm và bài ôn trong chặng'

  const inner = (
    <>
      <span className="lp-summit__icon" aria-hidden="true">
        {status === 'PASSED' ? <Trophy size={18} /> : <Flag size={18} />}
      </span>
      <span className="lp-summit__text">
        <span className="lp-summit__title">Bài kiểm tra chặng</span>
        <span className="lp-summit__note">{text}</span>
        {weakPoints.data?.length ? (
          <span className="lp-summit__note">Hãy luyện thêm trước khi thi: {weakPoints.data.join(', ')}</span>
        ) : null}
      </span>
      {status === 'AVAILABLE' ? (
        <span className="lp-summit__go">
          {starting ? <Loader2 aria-hidden="true" className="lp-spin" size={15} /> : null}
          {starting ? 'Đang giao đề…' : 'Làm bài kiểm tra'}
          {starting ? null : <ArrowRight aria-hidden="true" size={15} />}
        </span>
      ) : status === 'PASSED' ? (
        <span className="lp-chip lp-chip--success">Đã đạt</span>
      ) : (
        <Lock aria-hidden="true" className="lp-summit__lock" size={16} />
      )}
    </>
  )

  const className = `lp-summit lp-summit--${status.toLowerCase()}`
  return (
    <>
      {status === 'AVAILABLE' ? (
        <button className={className} disabled={starting} onClick={startTest} type="button">{inner}</button>
      ) : (
        <div aria-disabled={status === 'LOCKED' ? 'true' : undefined} className={className}>{inner}</div>
      )}
    </>
  )
}
