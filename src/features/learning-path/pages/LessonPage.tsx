import { StudyActivityTracker } from '@/features/study-time/StudyActivityTracker'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  BookOpenText,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  Dumbbell,
  FolderOpen,
  Loader2,
  Languages,
  MonitorPlay,
  PenLine,
  PencilLine,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { LessonCompletionResult, LessonDetail, ReviewRef } from '~types/learningPath'
import type { LessonResourcesResponse, LessonTab } from '~types/lesson'
import { learningApi, toApiError, userMessage } from '../api'
import { USE_MOCK_LEARNING } from '@/lib/env'
import { LearnTrail } from '../components/LearnTrail'
import { LessonExercises } from '../components/LessonExercises'
import { LessonLookupCard } from '../components/LessonLookupCard'
import { LessonVocabulary } from '../components/LessonVocabulary'
import { LessonPractice } from '../components/LessonPractice'
import { courseTopicPath, topicPagePath, type ReviewOrigin } from '../lib/routes'
import { hasRequiredPractice, lessonPath, lessonPracticePath, showsPracticeTab } from '../lib/lessonPractice'
import { isWritingDone } from '../lib/lessonWriting'
import { NoticeBanner } from '../components/NoticeBanner'
import { ApiErrorState, LoadingState, PageSkeleton } from '../components/PageState'
import { LessonDocuments } from '../components/resources/LessonDocuments'
import { LessonSlides } from '../components/resources/LessonSlides'
import { LessonSummary } from '../components/resources/LessonSummary'
import { reportApiError, setPendingReviews, usePendingReviews } from '../lib/reviewGate'
import { useNamedReviews } from '../lib/reviewNames'
import { useApiResource } from '../lib/useApiResource'
import { useSyncPendingReviews } from '../lib/useSyncPendingReviews'

interface TabEntry {
  tab: LessonTab
  label: string
  icon: LucideIcon
  /** How many items the tab holds, or null when that is not a count. `theoryCount` is the lecture text blocks of the lesson. */
  count: (resources: LessonResourcesResponse, theoryCount: number) => number | null
}

const TABS: readonly TabEntry[] = [
  { tab: 'slides', label: 'Slide bài giảng', icon: MonitorPlay, count: (r) => r.slides.length },
  { tab: 'summary', label: 'Tóm tắt bài học', icon: BookOpenText, count: (r, theoryCount) => theoryCount + (r.summaryMarkdown?.trim() ? 1 : 0) },
  { tab: 'documents', label: 'Tài liệu bài khoá', icon: FolderOpen, count: (r) => r.slides.length + r.documents.length },
]

function parseTab(value: string | null): LessonTab {
  return value === 'summary' || value === 'documents' || value === 'vocabulary' || value === 'exercises' || value === 'writing' || value === 'practice' ? value : 'slides'
}

export function LessonPage() {
  const { lessonId = '' } = useParams()
  const resource = useApiResource(`lesson:${lessonId}`, () => learningApi.getLesson(lessonId))
  useSyncPendingReviews(resource.status === 'success' ? resource.data?.pendingReviews : undefined)

  if (resource.status === 'loading') return <PageSkeleton label="Đang tải bài học…" variant="article" />
  if (resource.status === 'error' && resource.error) return <ApiErrorState error={resource.error} onRetry={resource.reload} />
  if (!resource.data) return null
  return <LessonView key={resource.data.id} lesson={resource.data} onLessonChanged={resource.reload} />
}

type LessonState = 'review' | 'exercises' | 'writing' | 'practice' | 'done' | 'reading'

interface StateCopy {
  label: string
  hint: string
  tone: 'active' | 'success' | 'warning'
  icon: LucideIcon
}

function stateCopy(state: LessonState, review: ReviewRef | undefined, hasNext: boolean | null, hasWriting: boolean): StateCopy {
  switch (state) {
    case 'review':
      return {
        label: 'Cần làm bài ôn',
        hint: `Hoàn thành bài ôn “${review?.knowledgePointTitle ?? ''}” để học tiếp.`,
        tone: 'warning',
        icon: ShieldAlert,
      }
    case 'exercises':
      return {
        label: 'Cần làm bài tập',
        hint: hasWriting
          ? 'Làm đạt các bài tập và nộp phần viết của bài để hoàn thành bài và mở phần tiếp theo.'
          : 'Làm đạt các bài tập của bài để hoàn thành bài và mở phần tiếp theo.',
        tone: 'warning',
        icon: ClipboardList,
      }
    case 'writing':
      return {
        label: 'Cần viết bài',
        hint: 'Viết và nộp bài (AI chấm hoặc giáo viên chấm) để hoàn thành bài và mở bài tiếp theo. '
          + 'Nếu bài gửi giáo viên bị huỷ hoặc hết hạn, hãy viết lại với AI hoặc gửi lại giáo viên.',
        tone: 'warning',
        icon: PencilLine,
      }
    case 'practice':
      return { label: 'Cần đạt phần Luyện tập', hint: 'Đạt phần Luyện tập để hoàn thành bài và mở bài tiếp theo.', tone: 'warning', icon: ShieldAlert }
    case 'done':
      return {
        label: 'Đã hoàn thành',
        hint: hasNext === null
          ? 'Bạn đã hoàn thành bài này.'
          : hasNext ? 'Sẵn sàng sang bài tiếp theo.' : 'Đây là bài cuối của chặng. Tiếp theo là bài kiểm tra chặng.',
        tone: 'success',
        icon: CheckCircle2,
      }
    default:
      return {
        label: 'Đang học',
        hint: 'Xem slide, tóm tắt và tài liệu rồi bấm hoàn thành để ghi nhận tiến độ.',
        tone: 'active',
        icon: CircleDot,
      }
  }
}

export function LessonView({ lesson, onLessonChanged }: { lesson: LessonDetail; onLessonChanged?: () => void }) {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const view = parseTab(searchParams.get('view'))
  const [completion, setCompletion] = useState<LessonCompletionResult | null>(null)
  const [completing, setCompleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const completeInFlight = useRef(false)
  const pendingReviews = useNamedReviews(usePendingReviews())
  const activeReview = pendingReviews[0]

  const resources = useApiResource(`lesson-resources:${lesson.id}`, () => learningApi.getLessonResources(lesson.id))
  const siblings = useApiResource(`topic:${lesson.topicId}`, () => learningApi.getTopicLessons(lesson.topicId))
  // Only the counts of the Practice sets and pending reviews of this lesson, for the side navigation.
  const practiceSets = useApiResource(`lesson-practice-count:${lesson.id}`, () => learningApi.getLessonPracticeSets(lesson.id))
  const lessonReviews = useApiResource(`lesson-reviews:${lesson.id}`, async () =>
    (await learningApi.getPendingReviews()).filter((review) => review.lessonId === lesson.id))
  const reloadSiblings = siblings.reload
  useEffect(() => {
    if (completion) reloadSiblings()
  }, [completion, reloadSiblings])
  const ordered = [...(siblings.data?.lessons ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)
  const self = ordered.find((item) => item.id === lesson.id)

  const done = completion !== null || lesson.status === 'COMPLETED' || self?.status === 'COMPLETED'
  const nextLessonId = completion?.nextLessonId
    ?? lesson.nextLessonId
    ?? ordered.find((item) => item.sortOrder > lesson.sortOrder)?.id
    ?? null
  const skill = (practiceSets.data?.skill ?? siblings.data?.topic.skill ?? '').toUpperCase()
  const requiresPractice = self ? hasRequiredPractice(self) : null
  const hasNext = nextLessonId ? true : siblings.status === 'loading' ? null : false
  const topicPath = topicPagePath(lesson.topicId)
  const path = lessonPath(lesson.id)
  const practicePath = lessonPracticePath(lesson.id)
  const lessonCrumb = `Bài ${lesson.sortOrder} · ${lesson.title}`
  const reviewOrigin: ReviewOrigin = {
    lessonId: lesson.id,
    lessonLabel: lessonCrumb,
    topicId: lesson.topicId,
    topicTitle: lesson.topicTitle,
    course: siblings.data?.topic.course ?? null,
  }

  const hasReview = Boolean(lessonReviews.data?.length)
  // Optional Practice (Writing sets) is not "required" once the lesson is done, but its sets stay reachable.
  const hasPracticeSets = Boolean(practiceSets.data?.items.length)
  // A lesson with exercises is completed by passing them; the "Hoàn thành bài" confirmation is only for the others.
  const vocabularySenseIds = [...new Set((lesson.blocks ?? []).flatMap((block) =>
    block.type === 'VOCABULARY' ? block.vocabularySenseIds : []))]
  // The lecture text of the lesson, in lesson order. It opens the Lesson Summary tab, ahead of the summary's own sections.
  const theoryTexts = (lesson.blocks ?? []).flatMap((block) => (block.type === 'TEXT' ? [block.text] : []))
  const exerciseCount = (lesson.blocks ?? []).filter((block) => block.type === 'EXERCISE').length
  const hasExercises = exerciseCount > 0
  // Writing blocks have their own tab. A lesson with one is completed by writing, not by the confirmation button.
  const writingBlocks = (lesson.blocks ?? []).flatMap((block) => (block.type === 'ESSAY' ? [block] : []))
  const hasWriting = writingBlocks.length > 0
  const writingPending = writingBlocks.some((block) => !isWritingDone(block))
  const exercisesPath = `${path}?view=exercises`
  const writingPath = `${path}?view=writing`
  // A lesson that is only writing has no exercises tab, so an address that asks for it shows the writing.
  const tab = view === 'exercises' && !hasExercises && hasWriting ? 'writing' : view
  // A Writing lesson is practised by writing inside it: without Practice sets there is no Practice to pass or to open.
  const hasNoPractice = skill === 'WRITING' && practiceSets.status === 'success' && !hasPracticeSets
  // The Practice opens once the lesson is completed, so a locked Practice is no reason to hold back "Hoàn thành bài":
  // without that button a lesson with Practice sets and no exercises could never be completed, nor its Practice opened.
  const practiceIsOpen = requiresPractice === true && !hasNoPractice && self?.practiceStatus !== 'LOCKED'
  const state: LessonState = activeReview ? 'review' : done ? 'done'
    : hasExercises ? 'exercises' : writingPending ? 'writing' : practiceIsOpen ? 'practice' : 'reading'
  const copy = stateCopy(state, activeReview, hasNext, hasWriting)
  // Practice and review actions are available in the lesson's Practice section, and a completed lesson needs no card:
  // the card only carries the "Hoàn thành bài" action of a lesson being read, or says that the writing is still to do.
  // Exercises are reached from the side menu.
  const showProgress = state === 'reading' || state === 'writing'
  const showPractice = showsPracticeTab({ skill, hasPracticeSets, requiresPractice, active: tab === 'practice' })
  const StateIcon = copy.icon

  async function completeLesson() {
    if (completeInFlight.current) return
    completeInFlight.current = true
    setCompleting(true)
    setError(null)
    try {
      const result = await learningApi.completeLesson(lesson.id)
      if (result.pendingReviews.length > 0 || USE_MOCK_LEARNING) setPendingReviews(result.pendingReviews)
      setCompletion(result)
    } catch (reason) {
      const apiError = toApiError(reason)
      if (apiError.code === 'PRACTICE_REQUIRED') {
        navigate(practicePath)
        return
      }
      if (apiError.code === 'LESSON_HAS_EXERCISES') {
        navigate(exercisesPath)
        return
      }
      if (apiError.code === 'LESSON_HAS_WRITING') {
        // The writing is not done (or lost its "done" because an examiner's review ended): take the learner to it.
        onLessonChanged?.()
        setError(userMessage(apiError))
        completeInFlight.current = false
        navigate(writingPath)
        return
      }
      reportApiError(apiError)
      setError(`${apiError.message} Hãy thử lại.`)
      completeInFlight.current = false
    } finally {
      setCompleting(false)
    }
  }

  const action = requiresPractice === null && !done && !activeReview ? null : (
    <PrimaryAction
      completing={completing}
      exercisesPath={exercisesPath}
      writingPath={writingPath}
      onComplete={completeLesson}
      practicePath={practicePath}
      reviewId={activeReview?.reviewId}
      reviewOrigin={activeReview?.lessonId === lesson.id ? reviewOrigin : undefined}
      state={state}
    />
  )

  // An exercise reports back here: passing the last one completes the lesson, which the page and its siblings show.
  function exercisesChanged() {
    onLessonChanged?.()
    reloadSiblings()
  }

  // The Practice reports back here, so the side navigation and the lesson's state follow what the learner just did.
  function practiceChanged() {
    practiceSets.reload()
    lessonReviews.reload()
    reloadSiblings()
  }

  async function refreshAudioUrl(blockId: string): Promise<string | null> {
    const refreshed = await learningApi.getLesson(lesson.id)
    const audio = refreshed.blocks?.find((block) => block.id === blockId)
    return audio?.type === 'ASSET' && audio.assetType === 'AUDIO' ? audio.mediaUrl : null
  }

  function panel() {
    if (tab === 'vocabulary') {
      return <LessonVocabulary senseIds={vocabularySenseIds} />
    }
    if (tab === 'exercises') {
      return <LessonExercises blocks={(lesson.blocks ?? []).filter((block) => block.type !== 'ESSAY')} lessonId={lesson.id}
        onChanged={exercisesChanged} refreshAudioUrl={refreshAudioUrl} />
    }
    if (tab === 'writing') {
      // Without exercises, the passage and audio of the lesson belong to the writing.
      return <LessonExercises blocks={hasExercises ? writingBlocks : lesson.blocks ?? []} lessonId={lesson.id}
        onChanged={exercisesChanged} refreshAudioUrl={refreshAudioUrl} />
    }
    if (tab === 'practice') {
      return <LessonPractice lessonId={lesson.id} onChanged={practiceChanged} reviewOrigin={reviewOrigin} />
    }
    // The lecture text comes with the lesson, so it shows even while the resources load or when they cannot be loaded.
    const hasTheory = theoryTexts.length > 0
    if (resources.status === 'loading' && !(tab === 'summary' && hasTheory)) return <LoadingState label="Đang tải…" />
    if (resources.status === 'error' && resources.error && !(tab === 'summary' && hasTheory)) {
      return <ApiErrorState error={resources.error} onRetry={resources.reload} />
    }
    if (tab === 'summary') {
      const markdown = [...theoryTexts, resources.data?.summaryMarkdown?.trim() ?? ''].filter(Boolean).join('\n\n')
      return <LessonSummary markdown={markdown} topicTitle={lesson.topicTitle} />
    }
    if (!resources.data) return null
    if (tab === 'documents') return <LessonDocuments documents={resources.data.documents} slides={resources.data.slides} onRefresh={resources.reload} />
    return <LessonSlides slides={resources.data.slides} onRefresh={resources.reload} />
  }

  const current = TABS.find((entry) => entry.tab === tab)
    ?? { label: { vocabulary: 'Từ vựng', exercises: 'Bài tập', writing: 'Bài viết' }[tab as string] ?? 'Luyện tập' }

  return (
    <article className="lp-page lp-lesson-page lp-res-page" aria-labelledby="lp-lesson-title">
      <StudyActivityTracker sourceType="LESSON" sourceId={lesson.id} />
      <NoticeBanner />

      <div className="lp-res-layout">
        <div className="lp-res-main">
          <LearnTrail
            items={[
              { label: 'Khóa học', to: '/learn' },
              ...(siblings.data?.topic.course
                ? [{ label: siblings.data.topic.course.title, to: courseTopicPath(siblings.data.topic.course.id, lesson.topicId) }]
                : []),
              { label: lesson.topicTitle, to: topicPath },
              { label: lessonCrumb },
            ]}
          />

          <header className="lp-lesson-head">
            <p className="lp-eyebrow">Bài {lesson.sortOrder} · {lesson.topicTitle}</p>
            <h1 id="lp-lesson-title">{lesson.title}</h1>
          </header>

          <section className="lp-res-card" aria-label={current.label}>
            {tab === 'practice' ? null : <h2>{current.label}</h2>}
            {panel()}
          </section>

          {/* The Practice tab lists the review under its set and says so after a submission, so the panel would repeat it. */}
          {done && activeReview && tab !== 'practice' ? <ReviewNeededPanel review={activeReview} topicPath={topicPath} /> : null}
        </div>

        <aside className="lp-res-rail" aria-label="Nội dung và tiến độ bài học">
          <nav className="lp-res-nav" aria-label="Nội dung bài học">
            <p className="lp-res-nav__label">Nội dung bài học</p>
            {TABS.map(({ tab: target, label, icon: Icon, count }) => {
              const total = resources.data ? count(resources.data, theoryTexts.length) : null
              return (
                <Link
                  key={target}
                  className={`lp-res-nav__link${target === tab ? ' is-active' : ''}`}
                  to={target === 'slides' ? path : `${path}?view=${target}`}
                  replace
                  aria-current={target === tab ? 'page' : undefined}
                >
                  <Icon aria-hidden="true" size={17} />
                  <span>{label}</span>
                  {total ? <small>{total}</small> : null}
                </Link>
              )
            })}
            <Link
              className={`lp-res-nav__link${tab === 'vocabulary' ? ' is-active' : ''}`}
              to={`${path}?view=vocabulary`}
              replace
              aria-current={tab === 'vocabulary' ? 'page' : undefined}
            >
              <Languages aria-hidden="true" size={17} />
              <span>Từ vựng</span>
              {vocabularySenseIds.length ? <small>{vocabularySenseIds.length}</small> : null}
            </Link>
            {hasExercises || tab === 'exercises' ? (
              <Link
                className={`lp-res-nav__link${tab === 'exercises' ? ' is-active' : ''}`}
                to={exercisesPath}
                replace
                aria-current={tab === 'exercises' ? 'page' : undefined}
              >
                <ClipboardList aria-hidden="true" size={17} />
                <span>Bài tập</span>
                {exerciseCount ? <small>{exerciseCount}</small> : null}
              </Link>
            ) : null}
            {hasWriting || tab === 'writing' ? (
              <Link
                className={`lp-res-nav__link${tab === 'writing' ? ' is-active' : ''}`}
                to={writingPath}
                replace
                aria-current={tab === 'writing' ? 'page' : undefined}
              >
                <PenLine aria-hidden="true" size={17} />
                <span>Bài viết</span>
                {writingBlocks.length ? <small>{writingBlocks.length}</small> : null}
              </Link>
            ) : null}
            {showPractice ? (
              <Link
                className={`lp-res-nav__link${tab === 'practice' ? ' is-active' : ''}${hasReview ? ' has-review' : ''}`}
                to={practicePath}
                replace
                aria-current={tab === 'practice' ? 'page' : undefined}
              >
                <Dumbbell aria-hidden="true" size={17} />
                <span className="lp-res-nav__text">
                  Luyện tập
                  {hasReview ? (
                    <em className="lp-res-nav__warn">Có bài ôn cần làm</em>
                  ) : null}
                </span>
                {practiceSets.data?.items.length ? <small>{practiceSets.data.items.length}</small> : null}
              </Link>
            ) : null}
          </nav>

          {tab === 'writing' ? <LessonLookupCard /> : null}

          {/* On the writing itself a card that only says to write would push the lookup off the screen. */}
          {showProgress && !(state === 'writing' && tab === 'writing') ? (
            <div className="lp-rail-card lp-res-progress">
              <p className="lp-rail-card__kicker">Bài {lesson.sortOrder} · {lesson.topicTitle}</p>
              <p className={`lp-rail-status lp-rail-status--${copy.tone}`}>
                <StateIcon aria-hidden="true" size={18} />
                {copy.label}
              </p>
              <p className="lp-rail-card__hint">{copy.hint}</p>
              {action}
              {error ? <p className="lp-error" role="alert">{error}</p> : null}
            </div>
          ) : null}
        </aside>
      </div>

      {showProgress ? (
        <div className="lp-lesson-mobile-bar">
          {error ? <p className="lp-error" role="alert">{error}</p> : null}
          <div className="lp-lesson-mobile-bar__inner">
            <p className={`lp-rail-status lp-rail-status--${copy.tone}`}>
              <StateIcon aria-hidden="true" size={16} />
              {copy.label}
            </p>
            {action}
          </div>
        </div>
      ) : null}
    </article>
  )
}

function PrimaryAction({
  state,
  reviewId,
  reviewOrigin,
  completing,
  exercisesPath,
  writingPath,
  practicePath,
  onComplete,
}: {
  state: LessonState
  reviewId?: string
  reviewOrigin?: ReviewOrigin
  completing: boolean
  exercisesPath: string
  writingPath: string
  practicePath: string
  onComplete: () => void
}) {
  if (state === 'review' && reviewId) {
    return (
      <Button asChild className="lp-btn lp-btn--accent lp-btn--cta lp-btn--block">
        <Link to={`/learn/reviews/${reviewId}`} state={reviewOrigin ? { reviewOrigin } : undefined}>
          Làm bài ôn
          <ArrowRight aria-hidden="true" size={16} />
        </Link>
      </Button>
    )
  }

  if (state === 'exercises') {
    return (
      <Button asChild className="lp-btn lp-btn--accent lp-btn--cta lp-btn--block">
        <Link to={exercisesPath}>
          Làm bài tập
          <ArrowRight aria-hidden="true" size={16} />
        </Link>
      </Button>
    )
  }

  if (state === 'writing') {
    return (
      <Button asChild className="lp-btn lp-btn--accent lp-btn--cta lp-btn--block">
        <Link to={writingPath}>
          Viết bài
          <ArrowRight aria-hidden="true" size={16} />
        </Link>
      </Button>
    )
  }

  if (state === 'practice') {
    return (
      <Button asChild className="lp-btn lp-btn--accent lp-btn--cta lp-btn--block">
        <Link to={practicePath}>
          Luyện tập bài này
          <ArrowRight aria-hidden="true" size={16} />
        </Link>
      </Button>
    )
  }

  return (
    <Button
      className="lp-btn lp-btn--accent lp-btn--cta lp-btn--block"
      disabled={completing}
      onClick={onComplete}
      type="button"
    >
      {completing ? <Loader2 aria-hidden="true" className="lp-spin" /> : <CheckCircle2 aria-hidden="true" size={16} />}
      {completing ? 'Đang ghi nhận…' : 'Hoàn thành bài'}
    </Button>
  )
}

/** A completed lesson says nothing more, unless a review still holds the learner back. */
function ReviewNeededPanel({ review, topicPath }: { review: ReviewRef; topicPath: string }) {
  return (
    <section className="lp-done lp-done--review" role="status" aria-labelledby="lp-done-title">
      <span className="lp-done__icon" aria-hidden="true"><ShieldAlert size={22} /></span>
      <div className="lp-done__body">
        <h2 id="lp-done-title">Còn bài ôn cần làm</h2>
        <p>
          Bạn cần củng cố lại <strong>“{review.knowledgePointTitle}”</strong> trước khi học tiếp. Bài ôn gồm phần tóm tắt
          lý thuyết và vài câu hỏi ngắn.
        </p>
        <div className="lp-done__links">
          <Link to={topicPath}>Về danh sách bài</Link>
        </div>
      </div>
    </section>
  )
}
