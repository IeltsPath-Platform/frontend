import { useEffect, useState, type CSSProperties } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, Check, ChevronDown, Clock, RotateCcw, Trophy, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { AttemptItemResult, AttemptResult, CourseTestFeedback } from '~types/learningPath'
import type { WritingSubmission } from '@/features/practice/writing/writingApi'
import { WritingResultDetail } from '@/features/practice/writing/WritingResultPage'
import { getApprovedErrorTypes, errorTypesByCode } from '@/features/practice/writing/examinerReviewsApi'
import { useStartCourseTest } from '../lib/useStartCourseTest'
import { getTestGrades } from '../placement/testGradesApi'
import { learningApi } from '../api'
import { toApiError } from '../api/apiError'
import { ApiErrorState, LoadingState } from '../components/PageState'
import { topicPagePath } from '../lib/routes'
import { useApiResource } from '../lib/useApiResource'

export function TopicTestResultPage() {
  const { attemptId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const topicId = searchParams.get('topic') ?? ''
  const requestedCourse = searchParams.get('course') ?? ''
  const practice = searchParams.get('practice') === '1'
  // Set by the test page when essays were handed in: their AI grading may still run, and the result appears after it.
  const essaysSent = searchParams.get('essay') === '1'
  const resource = useApiResource<ResultViewModel | { pendingExaminer: true } | { gradingEssays: true }>(`result:${attemptId}:${topicId}:${requestedCourse}:${practice}:${essaysSent}`, async () => {
    let result: AttemptResult
    try {
      result = await learningApi.getAttemptResult(attemptId)
    } catch (error) {
      const apiError = toApiError(error)
      // Waiting is a stable page state, so a refresh keeps it visible just like a completed result.
      if (apiError.code === 'RESULT_PENDING_EXAMINER') return { pendingExaminer: true }
      if (essaysSent && apiError.status === 404) return { gradingEssays: true }
      throw error
    }
    const withTopic = topicId && !result.topicId ? { ...result, topicId } : result

    // Notification and history links can carry only the attempt ID.
    let feedback: CourseTestFeedback | undefined
    if (!requestedCourse && !withTopic.topicId && !practice) {
      try {
        feedback = await learningApi.getCourseTestFeedback(attemptId)
      } catch (error) {
        if (toApiError(error).status !== 404) throw error
      }
    }
    const courseId = feedback?.courseId ?? requestedCourse
    // A practice-test milestone changes no status, so there is nothing to wait for.
    if (practice && courseId) return { ...withTopic, nextTopicId: null, courseId, coursePassed: false, practice: true }

    // The course status can arrive after a passing grade.
    if (courseId) {
      let courses = await learningApi.listCourses()
      for (let i = 0; result.passed && i < 4; i += 1) {
        const current = courses.find((course) => course.id === courseId)
        if (!current || current.testStatus === 'PASSED') break
        await new Promise((resolve) => setTimeout(resolve, 400))
        courses = await learningApi.listCourses()
      }
      return {
        ...withTopic,
        nextTopicId: null,
        topicStatus: withTopic.topicStatus,
        courseId,
        feedback,
        coursePassed: courses.find((course) => course.id === courseId)?.testStatus === 'PASSED',
      }
    }

    // Poll topics briefly after a pass so PASSED / next IN_PROGRESS settle.
    let topics = await learningApi.listTopics()
    if ((withTopic.passed || withTopic.awaitingExaminer) && withTopic.topicId) {
      for (let i = 0; i < 4; i += 1) {
        const current = topics.find((topic) => topic.id === withTopic.topicId)
        if (current?.status === 'PASSED' || (withTopic.awaitingExaminer && current?.status === 'COMPLETED')) break
        await new Promise((resolve) => setTimeout(resolve, 400))
        topics = await learningApi.listTopics()
      }
    }
    const nextTopic = topics.find((topic) => topic.status === 'IN_PROGRESS' && topic.id !== withTopic.topicId)
    return {
      ...withTopic,
      nextTopicId: withTopic.passed || withTopic.awaitingExaminer ? (nextTopic?.id ?? null) : null,
      topicStatus: topics.find((topic) => topic.id === withTopic.topicId)?.status ?? withTopic.topicStatus,
      courseId: courseId || null,
      coursePassed: false,
    }
  })

  const courseId = requestedCourse
  const data = resource.data
  const result = data && !('pendingExaminer' in data) && !('gradingEssays' in data) ? data : null
  const pendingCourse = data !== null && 'pendingExaminer' in data
  const gradingEssays = data !== null && 'gradingEssays' in data
  const awaiting = pendingCourse || result?.awaitingExaminer === true
  const reload = resource.reload
  useEffect(() => {
    if (!awaiting && !gradingEssays) return
    // AI grading usually ends within a minute, an examiner takes hours.
    const timer = window.setInterval(reload, gradingEssays ? 5_000 : 15_000)
    return () => window.clearInterval(timer)
  }, [awaiting, gradingEssays, reload])

  if (resource.status === 'loading') return <LoadingState label="Đang chấm bài…" />
  if (gradingEssays) return (
    <article className="lp-page lp-result-page" aria-labelledby="lp-grading-title">
      <Clock aria-hidden="true" size={28} />
      <h1 id="lp-grading-title">Bài đã nộp, AI đang chấm bài viết</h1>
      <p role="status">Kết quả tự hiện khi chấm xong, thường trong vài phút. Bạn có thể rời trang và quay lại sau.</p>
      <Button asChild className="lp-btn"><Link to={topicId ? topicPagePath(topicId) : courseId ? `/learn/courses/${courseId}` : '/learn'}>{topicId ? 'Về chặng học' : 'Về khóa học'}</Link></Button>
    </article>
  )
  if (pendingCourse) return (
    <article className="lp-page lp-result-page" aria-labelledby="lp-waiting-title">
      <Clock aria-hidden="true" size={28} />
      <h1 id="lp-waiting-title">Bài đã nộp và đang chờ giáo viên chấm</h1>
      <p>Kết quả hiện khi chấm xong.</p>
      <Button asChild className="lp-btn"><Link to={courseId ? `/learn/courses/${courseId}` : '/learn'}>Về khóa học</Link></Button>
    </article>
  )
  if (resource.status === 'error' && resource.error) return <ApiErrorState error={resource.error} onRetry={resource.reload} />
  if (!result) return null
  return <ResultView result={result} />
}

/**
 * Essays of the attempt that Learning's grader marked, by attempt item. A course test is left out: its AI grade is only
 * a preview, and the examiner's grade is the one that counts.
 */
function useEssayDetails(attemptId: string, enabled: boolean): ReadonlyMap<string, WritingSubmission> {
  const [details, setDetails] = useState<ReadonlyMap<string, WritingSubmission>>(new Map())
  useEffect(() => {
    if (!enabled) return
    let active = true
    // The detail is an extra: without it each question still shows whether it passed.
    getTestGrades(attemptId).then(
      (grades) => { if (active) setDetails(new Map(grades.writing.map((essay) => [essay.attemptItemId, essay.submission]))) },
      () => undefined,
    )
    return () => { active = false }
  }, [attemptId, enabled])
  return details
}

type ResultViewModel = AttemptResult & {
  courseId?: string | null
  coursePassed?: boolean
  practice?: boolean
  feedback?: CourseTestFeedback
}

function ResultView({ result }: { result: ResultViewModel }) {
  const isCourse = Boolean(result.courseId) && !result.practice
  const essays = useEssayDetails(result.attemptId, !isCourse)
  if (result.awaitingExaminer) return <PendingResultView result={result} essays={essays} />
  if (result.practice) return <PracticeResultView essays={essays} result={result} />
  const passed = result.passed
  const retryPath = result.topicId
    ? topicPagePath(result.topicId)
    : result.courseId
      ? `/learn/courses/${result.courseId}`
      : '/learn'
  const coursePath = result.courseId ? `/learn/courses/${result.courseId}` : '/learn'

  return (
    <article className="lp-page lp-result-page" aria-labelledby="lp-result-title">
      <header className={`lp-score${passed ? ' is-passed' : ''}`}>
        <div className="lp-score__dial" aria-hidden="true" style={{ '--pct': result.percent } as CSSProperties}>
          <span>{result.percent}%</span>
        </div>
        <div className="lp-score__body">
          <p className="lp-eyebrow">Kết quả · mã đề {result.packageCode}</p>
          <h1 id="lp-result-title">
            {result.passed
                ? (isCourse ? 'Đạt thi cuối khóa' : 'Đạt bài kiểm tra cuối')
                : 'Chưa đạt lần này'}
          </h1>
          <p className="lp-score__line"><strong>{result.score}/{result.maxScore}</strong> câu đúng · {result.percent}% · cần từ 70%</p>
          <p>
            {result.passed
              ? isCourse
                ? (result.coursePassed
                  ? 'Bạn đã hoàn thành khóa học. Bạn có thể chọn khóa khác hoặc xem lại lộ trình.'
                  : 'Đã đạt điểm bài này. Nếu khóa còn phần chờ giáo viên chấm, kết quả khóa có sau khi chấm xong.')
                : result.nextTopicId
                  ? 'Chặng đã đạt. Chặng tiếp theo đã mở.'
                  : 'Chặng đã đạt. Bạn đã hoàn thành toàn bộ lộ trình hiện có trong khóa. Hãy mở bài thi cuối khóa khi đã sẵn sàng.'
              : isCourse
                ? 'Lần thi này chưa đạt 70%. Đáp án chi tiết được ẩn.'
                : 'Đáp án được ẩn khi chưa đạt. Ôn lại các bài trong chặng rồi làm lại; lần sau bạn sẽ nhận mã đề khác.'}
          </p>
          <div className="lp-score__actions">
            {result.passed && result.nextTopicId ? (
              <Button asChild className="lp-btn lp-btn--accent">
                <Link to={topicPagePath(result.nextTopicId)}>
                  <Trophy aria-hidden="true" />Sang chặng tiếp theo<ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : null}
            {passed && isCourse ? (
              <Button asChild className="lp-btn lp-btn--accent">
                <Link to={coursePath}>
                  <Trophy aria-hidden="true" />Về khóa học<ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : null}
            {passed ? (
              <Button asChild className="lp-btn" variant="outline"><Link to="/learn">Xem danh sách khóa</Link></Button>
            ) : isCourse && result.courseId ? (
              <CourseRetake courseId={result.courseId} attemptId={result.attemptId} completed={!!result.coursePassed} initialFeedback={result.feedback} />
            ) : (
              <Button asChild className="lp-btn">
                <Link to={retryPath}>
                  <RotateCcw aria-hidden="true" />
                  Về chặng để làm lại
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <section aria-labelledby="lp-result-items">
        <h2 className="lp-section-title" id="lp-result-items">Từng câu</h2>
        <ol className="lp-result-items">
          {[...result.items].sort((a, b) => a.number - b.number).map((item) => <ResultItem essay={essays.get(item.itemId)} item={item} key={item.itemId} />)}
        </ol>
      </section>
    </article>
  )
}

function CourseRetake({ courseId, attemptId, completed, initialFeedback }: {
  courseId: string
  attemptId: string
  completed: boolean
  initialFeedback?: CourseTestFeedback
}) {
  const { starting, startTest } = useStartCourseTest(courseId)
  const feedback = useApiResource(`course-feedback:${attemptId}`, async () => {
    const detail = initialFeedback ?? await learningApi.getCourseTestFeedback(attemptId)
    const catalogue = detail.topErrorCodes.length ? await getApprovedErrorTypes().catch(() => []) : []
    const labels = errorTypesByCode(catalogue)
    return { ...detail, errors: detail.topErrorCodes.map((code) => ({ code, label: labels.get(code)?.name ?? code })) }
  })

  return (
    <>
      {completed ? (
        <Button asChild className="lp-btn"><Link to={`/learn/courses/${courseId}`}>Về khóa đã hoàn thành</Link></Button>
      ) : (
        <Button className="lp-btn" disabled={starting} onClick={startTest} type="button">
          <RotateCcw aria-hidden="true" />{starting ? 'Đang giao đề…' : 'Thi lại'}
        </Button>
      )}
      {feedback.data?.reviewId ? (
        <Button asChild className="lp-btn" variant="outline">
          <Link to={`/learn/reviews/${feedback.data.reviewId}`}>Ôn tập</Link>
        </Button>
      ) : null}
      {feedback.data && feedback.data.errors.length > 0 ? (
        <section aria-label="Lỗi hay gặp" className="basis-full">
          <h2 className="lp-section-title">Lỗi hay gặp</h2>
          <ul>{feedback.data.errors.map(({ code, label }) => <li key={code}>{label}</li>)}</ul>
        </section>
      ) : null}
      {feedback.status === 'error' ? (
        <Button variant="outline" onClick={feedback.reload}>Tải lại gợi ý ôn tập</Button>
      ) : null}
    </>
  )
}

function PendingResultView({ result, essays }: { result: ResultViewModel; essays: ReadonlyMap<string, WritingSubmission> }) {
  const graded = result.items.filter((item) => item.correct !== null)
  const correct = graded.filter((item) => item.correct).length
  return (
    <article className="lp-page lp-result-page" aria-labelledby="lp-result-title">
      <header className="lp-score is-pending">
        <Clock aria-hidden="true" size={28} />
        <div className="lp-score__body">
          <h1 id="lp-result-title">Đã nộp bài, một phần đang chờ giáo viên chấm</h1>
          {graded.length > 0 ? <p>{correct}/{graded.length} câu đã chấm đúng</p> : null}
          <p>Điểm sẽ tự cập nhật khi giáo viên chấm xong.</p>
          <div className="lp-score__actions">
            {result.nextTopicId ? <Button asChild className="lp-btn lp-btn--accent">
              <Link to={topicPagePath(result.nextTopicId)}>Sang chặng tiếp theo<ArrowRight aria-hidden="true" /></Link>
            </Button> : null}
            <Button asChild className="lp-btn" variant="outline">
              <Link to={result.courseId ? `/learn/courses/${result.courseId}` : result.topicId ? topicPagePath(result.topicId) : '/learn'}>
                {result.courseId ? 'Về khóa học' : 'Về chủ đề'}
              </Link>
            </Button>
          </div>
        </div>
      </header>
      <section aria-labelledby="lp-result-items">
        <h2 className="lp-section-title" id="lp-result-items">Từng câu</h2>
        <ol className="lp-result-items">
          {[...result.items].sort((a, b) => a.number - b.number).map((item) => <ResultItem essay={essays.get(item.itemId)} item={item} key={item.itemId} />)}
        </ol>
      </section>
    </article>
  )
}

/** The result of a course's practice-test milestone: a score for the process part, with no pass mark. */
function PracticeResultView({ result, essays }: { result: ResultViewModel; essays: ReadonlyMap<string, WritingSubmission> }) {
  const coursePath = result.courseId ? `/learn/courses/${result.courseId}` : '/learn'
  return (
    <article className="lp-page lp-result-page" aria-labelledby="lp-result-title">
      <header className="lp-score is-passed">
        <div className="lp-score__dial" aria-hidden="true" style={{ '--pct': result.percent } as CSSProperties}>
          <span>{result.percent}%</span>
        </div>
        <div className="lp-score__body">
          <p className="lp-eyebrow">Kết quả · mã đề {result.packageCode}</p>
          <h1 id="lp-result-title">Đã hoàn thành đề luyện theo mốc</h1>
          <p className="lp-score__line"><strong>{result.score}/{result.maxScore}</strong> câu đúng · {result.percent}%</p>
          <p>Điểm của lần làm đầu tiên được tính vào điểm quá trình của khóa.</p>
          <div className="lp-score__actions">
            <Button asChild className="lp-btn lp-btn--accent">
              <Link to={coursePath}><Trophy aria-hidden="true" />Về khóa học<ArrowRight aria-hidden="true" /></Link>
            </Button>
          </div>
        </div>
      </header>

      <section aria-labelledby="lp-result-items">
        <h2 className="lp-section-title" id="lp-result-items">Từng câu</h2>
        <ol className="lp-result-items">
          {[...result.items].sort((a, b) => a.number - b.number).map((item) => <ResultItem essay={essays.get(item.itemId)} item={item} key={item.itemId} />)}
        </ol>
      </section>
    </article>
  )
}

function ResultItem({ item, essay }: { item: AttemptItemResult; essay?: WritingSubmission }) {
  const review = item.examinerReview
  const pending = item.correct === null
  return (
    <li className={`lp-result-item${pending ? '' : item.correct ? ' is-correct' : ' is-wrong'}`}>
      <span aria-hidden="true">{pending ? <Clock size={16} /> : item.correct ? <Check size={16} /> : <X size={16} />}</span>
      <div>
        <p><strong>Câu {item.number}</strong>{item.prompt ? ` · ${item.prompt}` : ''}</p>
        {pending ? <p>{review?.status === 'DONE' ? 'Đã có nhận xét, đang chờ đủ điểm bài thi' : 'Đang chờ giáo viên chấm'}</p> : null}
        {item.correctAnswer ? <p>Đáp án: {item.correctAnswer}</p> : null}
        {item.explanation ? <p>{item.explanation}</p> : null}
        {review?.status === 'DONE' ? (
          <details className="lp-result-essay">
            <summary>Xem nhận xét của giáo viên{review.band != null ? ` · band ${review.band.toFixed(1)}` : ''}<ChevronDown aria-hidden="true" size={16} /></summary>
            <dl>
              {(review.criteria ?? []).map((criterion) => <div key={criterion.criterion}>
                <dt>{criterion.criterion} · {criterion.band.toFixed(1)}</dt>
                {criterion.comment ? <dd>{criterion.comment}</dd> : null}
              </div>)}
            </dl>
            {review.feedback ? <p>{review.feedback}</p> : null}
          </details>
        ) : !review && essay ? (
          <details className="lp-result-essay">
            <summary>
              Xem nhận xét chi tiết bài viết{essay.overallBand !== undefined ? ` · band ${essay.overallBand.toFixed(1)}` : ''}
              <ChevronDown aria-hidden="true" size={16} />
            </summary>
            <div className="wr-page wr-embedded"><div className="wr-main"><WritingResultDetail reportSubject={{ subjectType: 'ASSESSMENT_ESSAY', subjectId: item.itemId }} submission={essay} /></div></div>
          </details>
        ) : null}
      </div>
    </li>
  )
}
