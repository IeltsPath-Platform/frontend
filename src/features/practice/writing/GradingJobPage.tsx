import { useEffect } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { ClipboardCheck } from 'lucide-react'
import { SiteNavbar } from '@/components/SiteNavbar'
import { ApiErrorState, LoadingState } from '@/features/learning-path/components/PageState'
import { useApiResource } from '@/features/learning-path/lib/useApiResource'
import { getExaminer } from './examinerApi'
import { listExaminerReviews } from './examinerReviewsApi'
import { TeacherCard } from './ExaminerList'
import { formatJobMoment, getMyGradingJobs } from './gradingJobApi'
import type { JobState } from './gradingJobApi'
import { LateExaminerNotice } from './LateExaminerNotice'
import '../reading/reading-workspace.css'
import './writing-result.css'
import './writing-examiner.css'

const REVIEWS_PATH = '/writing-reviews'
const POLL_MS = 60_000
/** States that no longer change by themselves: the page stops asking. */
const SETTLED: ReadonlySet<JobState> = new Set(['COMPLETED', 'CANCELLED', 'CLOSED'])

const STATE_TEXT: Record<JobState, string> = {
  AWAITING_CHOICE: 'Bài này chưa có giáo viên chấm.',
  IN_POOL: 'Đang chờ giáo viên nhận chấm. Bạn không cần làm gì thêm.',
  WAITING: 'Giáo viên đang chấm bài của bạn. Kết quả sẽ hiện khi giáo viên chấm xong.',
  OVERDUE: 'Giáo viên chưa chấm xong trong 48 giờ.',
  COMPLETED: 'Giáo viên đã chấm xong bài này.',
  CANCELLED: 'Bạn đã hủy yêu cầu chấm bài này. Bạn được cộng lại một lượt bù, dùng đến hết gói Premium, và có thể gửi lại bài cho một giáo viên khác.',
  CLOSED: 'Bài này không còn được chấm.',
}

/** A chosen examiner who has not taken the essay yet is not grading it. */
const UNCLAIMED_TEXT = 'Đang chờ giáo viên nhận bài. Kết quả sẽ hiện khi giáo viên chấm xong.'

/** The heading by state; everything not listed is a job still waiting. */
const TITLES: Partial<Record<JobState, string>> & { WAITING: string } = {
  WAITING: 'Bài đang chờ giáo viên chấm',
  COMPLETED: 'Giáo viên đã chấm xong bài',
  CANCELLED: 'Đã hủy yêu cầu chấm bài',
}

const AUTO_CANCELLED_TEXT = 'Giáo viên chưa chấm và bạn không làm gì trong 48 giờ sau thông báo quá hạn nên yêu cầu đã tự hủy. Bạn được cộng lại một lượt bù, dùng đến hết gói Premium, và có thể gửi lại bài cho một giáo viên khác.'
const POOL_AUTO_CANCELLED_TEXT = 'Bài này quá 4 ngày chưa có giáo viên chấm nên đã tự đóng. Phí chấm (nếu có) đã được hoàn lại; bạn có thể chấm lại bằng AI hoặc gửi giáo viên lần nữa.'
const POOL_CANCELLED_TEXT = 'Bạn đã hủy chờ giáo viên. Phí chấm (nếu có) đã được hoàn lại; bạn có thể chấm lại bằng AI hoặc gửi giáo viên lần nữa.'

/**
 * One job waiting for an examiner, opened from the notice that the examiner is late. It works for every source (a Practice
 * essay, a Mock test), so it does not need the essay: who grades it, until when, and what the learner can do when it is late.
 */
export function GradingJobPage() {
  const { jobId = '' } = useParams()
  const found = useApiResource(`grading-job:${jobId}`, async () => ({ job: (await getMyGradingJobs()).find((item) => item.id === jobId) ?? null }))
  const examinerId = found.data?.job?.examinerId ?? null
  const profile = useApiResource(`examiner:${examinerId ?? ''}`, () => (examinerId ? getExaminer(examinerId).catch(() => null) : Promise.resolve(null)))
  const job = found.data?.job ?? null
  const examReview = job?.source === 'TEST' || job?.source === 'MOCK'
  const pool = job?.systemSent === true && (job.source === 'LESSON' || job.source === 'PRACTICE')
  // A finished essay of a Practice or Lesson has a result page; the learner goes straight to it instead of looking it up.
  const finishedReviewId = job?.state === 'COMPLETED' && !examReview ? job.reviewSubmissionId ?? null : null
  const finished = useApiResource(`grading-job-result:${finishedReviewId ?? ''}`, async () => (finishedReviewId
    ? (await listExaminerReviews(0, 50).catch(() => null))?.items.find((item) => item.reviewSubmissionId === finishedReviewId) ?? null
    : null))
  const resultPath = finished.data ? `/practice/writing/submissions/${finished.data.submissionId}/result` : REVIEWS_PATH

  // Opened from the "graded" notice: go straight to what was graded. An exam opens the history list of its kind; a
  // Practice or Lesson essay its result page, once the list of reviews has been read.
  const [params] = useSearchParams()
  const gradedTarget = params.get('from') !== 'notice' || job?.state !== 'COMPLETED' ? null
    : job.source === 'MOCK' ? '/submission-history?tab=mock'
      : job.source === 'TEST' ? '/submission-history?tab=course&group=test'
        : job.skill === 'SPEAKING'
          ? job.source === 'LESSON' ? '/submission-history?tab=course&group=lesson' : '/submission-history?tab=practice&skill=speaking'
          : finishedReviewId && finished.status !== 'success' && finished.status !== 'error' ? null : resultPath

  // Nothing to press to check: while the job is not settled, the page asks again every minute.
  const settled = job !== null && SETTLED.has(job.state)
  const { reload } = found
  useEffect(() => {
    if (settled) return undefined
    const id = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(id)
  }, [settled, reload])

  if (gradedTarget) return <Navigate replace to={gradedTarget} />

  return (
    <div className="wr-page">
      <SiteNavbar activePath="/submission-history" />
      <main className="wr-main">
        <h1 className="wr-h2">{TITLES[job?.state ?? 'WAITING'] ?? TITLES.WAITING}</h1>
        {found.status === 'loading' && <LoadingState label="Đang tải bài chấm…" />}
        {found.status === 'error' && found.error && <ApiErrorState error={found.error} onRetry={found.reload} />}
        {found.status === 'success' && !job && (
          <section className="wr-card" role="alert">
            <p>Không tìm thấy bài chấm này trong danh sách của bạn.</p>
            <Link className="wr-secondary" to="/overview">Về trang chủ</Link>
          </section>
        )}
        {job && (
          <div className="we-waiting">
            {job.examinerId && <TeacherCard examiner={profile.data} />}
            {!pool && <LateExaminerNotice job={job} examinerName={profile.data?.displayName} onChanged={found.reload} />}
            {job.state !== 'OVERDUE' && (
              <section className="wr-card" aria-label="Trạng thái chấm bài">
                <header><h2>Trạng thái chấm bài</h2></header>
                <p>{job.state === 'COMPLETED' && examReview
                  ? 'Giáo viên đã chấm xong. Mở lại bài thi để xem điểm và nhận xét.'
                  : job.state === 'CANCELLED' && pool ? (job.autoCancelled ? POOL_AUTO_CANCELLED_TEXT : POOL_CANCELLED_TEXT)
                    : job.state === 'CANCELLED' && job.autoCancelled ? AUTO_CANCELLED_TEXT : job.state === 'WAITING' && !job.claimedAt ? UNCLAIMED_TEXT : STATE_TEXT[job.state]}</p>
                {job.state === 'WAITING' && formatJobMoment(job.deadline) && <p>Hạn chấm: {formatJobMoment(job.deadline)}</p>}
                {!pool && job.state === 'WAITING' && formatJobMoment(job.cancelAt) && (
                  <p className="ww-muted">Nếu quá hạn mà bạn không đổi giáo viên hay hủy yêu cầu, yêu cầu sẽ tự hủy vào khoảng {formatJobMoment(job.cancelAt)} và bạn được cộng lại một lượt bù.</p>
                )}
                {/* Only a way forward is offered: the result when it is graded, the list when it was cancelled. While it waits, the page checks again by itself. */}
                {finishedReviewId && (
                  <div className="wr-actions">
                    <Link className="wr-primary" to={resultPath}><ClipboardCheck size={14} aria-hidden="true" /> Xem kết quả chấm</Link>
                  </div>
                )}
                {job.state === 'CANCELLED' && (
                  <div className="wr-actions">
                    <Link className="wr-primary" to={REVIEWS_PATH}>Về danh sách bài giáo viên chấm</Link>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
