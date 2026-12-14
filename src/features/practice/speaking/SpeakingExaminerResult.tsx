import { useEffect, useState } from 'react'
import { AlertTriangle, Check, CheckCircle2, Hourglass, ThumbsUp, Ticket, TrendingUp, UserRound, Wrench } from 'lucide-react'
import { getExaminer } from '../writing/examinerApi'
import type { Examiner, HumanReview } from '../writing/examinerApi'
import { ExaminerAvatar } from '../writing/ExaminerList'
import { certificateText } from '../writing/examinerLabels'
import { dateTimeText } from '../writing/examinerReviewsView'
import { findJobOfReview } from '../writing/gradingJobApi'
import type { MyGradingJob } from '../writing/gradingJobApi'
import { formatDuration } from '../lib/time'
import { MyRecordings } from './MyRecordings'
import { ExaminerFallbackWaiting } from '../ExaminerFallbackWaiting'
import { countByCategory } from './speakingNotes'
import type { SpeakingSummary } from './speakingNotes'
import { bandComment } from './speakingResultView'
import { getSpeakingHumanReview } from './speakingPracticeApi'
import type { SpeakingSubmission } from './speakingPracticeApi'
import './speaking-result.css'
import './speaking-examiner-result.css'

/** Time between checks while the teacher has not finished. */
const POLL_MS = 60_000

const CRITERION_NAMES: Record<string, string> = {
  FC: 'Fluency & Coherence',
  LR: 'Lexical Resource',
  GRA: 'Grammatical Range & Accuracy',
  PR: 'Pronunciation',
}

const WHILE_WAITING = [
  'Luyện tiếp một part khác trong lúc chờ, để bài sau của bạn tiến bộ hơn.',
  'Nghe lại bản ghi của chính mình ở trên: nhiều lỗi ngập ngừng và phát âm tự lộ ra khi nghe lại.',
  'Khi có kết quả, đọc nhận xét từng tiêu chí rồi sửa một việc trước, đừng sửa tất cả cùng lúc.',
]

const formatBand = (band: number) => band.toFixed(1)

/** A short line without a full stop, such as "Điểm mạnh", is a heading of the comment, not a sentence of it. */
const isHeading = (line: string) => line.length <= 28 && !/[.!?:]$/.test(line) && !/[,;]/.test(line)

/** "Còn khoảng 47 giờ" while there is time, "Đã quá hạn" after the deadline; empty when the deadline is not known. */
function leftText(deadline: string | null | undefined, now = Date.now()) {
  const at = deadline ? Date.parse(deadline) : Number.NaN
  if (Number.isNaN(at)) return ''
  const hours = Math.ceil((at - now) / 3_600_000)
  if (hours <= 0) return 'Đã quá hạn'
  return hours >= 48 ? 'Còn khoảng 2 ngày' : `Còn khoảng ${hours} giờ`
}

/**
 * The review of a Speaking answer the learner sent to a teacher, with the job Assessment holds for it (when it was sent and the
 * deadline). Read again every minute until the review is done or was cancelled.
 */
function useSpeakingExaminerReview(submissionId: string): {
  review: HumanReview | null; examiner: Examiner | null; job: MyGradingJob | null; error: string
} {
  const [review, setReview] = useState<HumanReview | null>(null)
  const [examiner, setExaminer] = useState<Examiner | null>(null)
  const [job, setJob] = useState<MyGradingJob | null>(null)
  const [error, setError] = useState('')
  const examinerId = review?.examinerId ?? null

  useEffect(() => {
    let stopped = false
    let timer: number | undefined
    const controller = new AbortController()
    const load = async () => {
      try {
        const next = await getSpeakingHumanReview(submissionId, controller.signal)
        if (stopped) return
        setReview(next)
        setError('')
        // The dates are a nicety: a job that cannot be read leaves them out instead of failing the page.
        findJobOfReview(next.reviewSubmissionId, controller.signal)
          .then((found) => { if (!stopped) setJob(found) }).catch(() => undefined)
        if (next.status === 'PENDING') timer = window.setTimeout(() => void load(), POLL_MS)
      } catch (cause) {
        if (stopped || controller.signal.aborted) return
        setError(cause instanceof Error ? cause.message : 'Chưa tải được kết quả chấm của giáo viên.')
        timer = window.setTimeout(() => void load(), POLL_MS)
      }
    }
    void load()
    return () => { stopped = true; controller.abort(); if (timer) window.clearTimeout(timer) }
  }, [submissionId])

  useEffect(() => {
    if (!examinerId) return
    const controller = new AbortController()
    getExaminer(examinerId, controller.signal).then((found) => { if (!controller.signal.aborted) setExaminer(found) }).catch(() => undefined)
    return () => controller.abort()
  }, [examinerId])

  return { review, examiner, job, error }
}

function Teacher({ examiner, systemSent }: { examiner: Examiner | null; systemSent?: boolean }) {
  // The profile is a nicety: when it cannot be read (or is still loading) the card says who is grading in general terms, so the
  // row keeps its two cards instead of leaving a gap beside the details.
  if (!examiner) {
    return (
      <section className="sx-card sx-teacher" aria-label="Giáo viên chấm bài">
        <h3>Giáo viên chấm bài</h3>
        <div className="sx-teacher__who">
          <span className="we-avatar" aria-hidden="true"><UserRound size={26} /></span>
          <div><strong>{systemSent ? 'Giáo viên chấm bài' : 'Giáo viên bạn đã chọn'}</strong></div>
        </div>
        <p className="sx-teacher__bio">Giáo viên sẽ nghe từng câu trả lời và chấm theo 4 tiêu chí IELTS Speaking.</p>
        <p className="sx-note">Giáo viên không thấy tên bạn khi chấm.</p>
      </section>
    )
  }
  return (
    <section className="sx-card sx-teacher" aria-label="Giáo viên chấm bài">
      <h3>Giáo viên chấm bài</h3>
      <div className="sx-teacher__who">
        <ExaminerAvatar examiner={examiner} />
        <div>
          <strong>{examiner.displayName}</strong>
          {examiner.ieltsBand != null && <span className="sx-chip">IELTS {examiner.ieltsBand.toFixed(1)}</span>}
        </div>
      </div>
      {examiner.certificates.length > 0 && <p className="sx-teacher__certs">{examiner.certificates.map(certificateText).join(' · ')}</p>}
      {examiner.bio && <p className="sx-teacher__bio">{examiner.bio}</p>}
      <p className="sx-note">Giáo viên không thấy tên bạn khi chấm.</p>
    </section>
  )
}

/** What the teacher wants the learner to take away: what went well, what to fix first, and the way to the next band. */
export function SpeakingTakeaways({ summary }: { summary: SpeakingSummary }) {
  const fixes = (summary.fixFirst ?? []).map((text) => text.trim()).filter(Boolean)
  return (
    <section className="sx-takeaways" aria-label="Tổng kết của giáo viên">
      {summary.strengths ? (
        <article className="sx-take sx-take--good">
          <h3><ThumbsUp aria-hidden="true" size={17} />Điểm mạnh</h3>
          <p>{summary.strengths}</p>
        </article>
      ) : null}
      {fixes.length > 0 ? (
        <article className="sx-take sx-take--fix">
          <h3><Wrench aria-hidden="true" size={17} />Cần sửa trước</h3>
          <ol>{fixes.map((text) => <li key={text}>{text}</li>)}</ol>
        </article>
      ) : null}
      {summary.nextBand ? (
        <article className="sx-take sx-take--next">
          <h3><TrendingUp aria-hidden="true" size={17} />Để lên band kế tiếp</h3>
          <p>{summary.nextBand}</p>
        </article>
      ) : null}
    </section>
  )
}

function Steps({ sentAt, deadline, pool }: { sentAt: string; deadline: string | null | undefined; pool?: boolean }) {
  const due = dateTimeText(deadline)
  return (
    <ol className="sx-steps" aria-label="Tiến trình chấm bài">
      <li className="is-done">
        <span className="sx-steps__dot"><Check aria-hidden="true" size={14} /></span>
        <b>Đã gửi bài</b>
        <small>{dateTimeText(sentAt)}</small>
      </li>
      <li className="is-current" aria-current="step">
        <span className="sx-steps__dot" />
        <b>Giáo viên đang chấm</b>
        <small>{pool ? 'Trong 4 ngày kể từ lúc gửi' : due ? `Hạn chấm: ${due}` : 'Tối đa 48 giờ'}</small>
      </li>
      <li>
        <span className="sx-steps__dot" />
        <b>Nhận kết quả</b>
        <small>Band 4 tiêu chí và nhận xét</small>
      </li>
    </ol>
  )
}

function Details({ submission, job, pool }: { submission: SpeakingSubmission; job: MyGradingJob | null; pool?: boolean }) {
  const seconds = submission.recordings.reduce((total, item) => total + (item.durationMs ?? 0), 0) / 1000
  const sentAt = job?.requestedAt ?? (pool ? job?.createdAt : null) ?? submission.createdAt
  const left = pool ? '' : leftText(job?.deadline)
  return (
    <section className="sx-card" aria-label="Bài đã gửi">
      <h3>Bài đã gửi</h3>
      <dl className="sx-facts">
        <div><dt>Phạm vi</dt><dd>{submission.scope === 'FULL' ? 'Cả đề (3 part)' : 'Một part'}</dd></div>
        <div><dt>Số câu trả lời</dt><dd>{submission.recordings.length} câu · {formatDuration(seconds)}</dd></div>
        <div><dt>Gửi lúc</dt><dd>{dateTimeText(sentAt)}</dd></div>
        {left && <div><dt>Thời gian còn lại</dt><dd>{left}</dd></div>}
        <div><dt>Chi phí</dt><dd className="sx-cost"><Ticket aria-hidden="true" size={15} />{pool ? 'Điểm bằng một lần AI chấm · Premium không mất điểm' : '1 lượt giáo viên · không trừ point'}</dd></div>
      </dl>
    </section>
  )
}

/**
 * {@code onReview} hears each reading of the review (keep it stable, such as a `useCallback`): a lesson's practice page hands
 * the set in once the teacher is done, and offers a new answer when the request was cancelled.
 */
export function SpeakingExaminerResult({ submission, onReview, onReload }: {
  submission: SpeakingSubmission; onReview?: (review: HumanReview) => void; onReload?: () => void
}) {
  const { review, examiner, job, error } = useSpeakingExaminerReview(submission.id)
  useEffect(() => { if (review) onReview?.(review) }, [review, onReview])
  const poolWaiting = review?.systemSent && review.status !== 'DONE'
  useEffect(() => {
    if (!poolWaiting || !onReload) return
    const timer = window.setInterval(onReload, POLL_MS)
    return () => window.clearInterval(timer)
  }, [poolWaiting, onReload])

  if (!review) {
    return error
      ? <section className="sres-notice sres-notice--stop" role="alert"><span className="sres-notice__icon" aria-hidden="true"><AlertTriangle size={20} /></span>
        <div><h2>Có lỗi xảy ra</h2><p>{error}</p></div></section>
      : <section className="sres-notice sres-notice--wait" role="status"><span className="sres-notice__icon" aria-hidden="true"><Hourglass size={20} /></span>
        <div><h2>Đang tải kết quả</h2></div></section>
  }

  if (review.status === 'CANCELLED') {
    return <section className="sres-notice sres-notice--stop" role="alert"><span className="sres-notice__icon" aria-hidden="true"><AlertTriangle size={20} /></span>
      <div><h2>Yêu cầu chấm đã bị hủy</h2><p>{review.systemSent
        ? 'Phí chấm (nếu có) đã được hoàn lại. Bạn có thể chấm lại bằng AI hoặc gửi giáo viên lần nữa.'
        : 'Bạn được cộng lại một lượt bù, dùng đến hết gói Premium. Bạn có thể ghi âm và gửi lại như một bài mới.'}</p></div></section>
  }

  if (review.status === 'PENDING') {
    return (
      <div className="sx-wait">
        <section className="sx-hero" role="status">
          <div className="sx-hero__head">
            <span className="sx-hero__icon" aria-hidden="true"><Hourglass size={22} /></span>
            <div>
              <h2>Bài nói của bạn đã được gửi cho giáo viên</h2>
              <p>Giáo viên sẽ nghe từng câu trả lời và chấm theo 4 tiêu chí IELTS Speaking. Bạn nhận thông báo ngay khi có kết quả; trang này cũng tự cập nhật nếu bạn để mở.</p>
            </div>
          </div>
          <Steps deadline={job?.deadline} pool={review.systemSent} sentAt={job?.requestedAt ?? (review.systemSent ? job?.createdAt : null) ?? submission.createdAt} />
          {review.systemSent && <ExaminerFallbackWaiting reviewId={review.reviewSubmissionId} canCancel={job?.canCancel ?? false} onClosed={onReload} />}
        </section>
        <div className="sx-grid">
          <Teacher examiner={examiner} systemSent={review.systemSent} />
          <Details job={job} submission={submission} pool={review.systemSent} />
        </div>
        <MyRecordings submission={submission} />
        <section className="sx-card sx-next" aria-label="Trong lúc chờ">
          <h3>Trong lúc chờ</h3>
          <ul className="sx-tips">
            {WHILE_WAITING.map((tip) => <li key={tip}><Check aria-hidden="true" size={16} />{tip}</li>)}
          </ul>
        </section>
      </div>
    )
  }

  const band = review.band ?? null
  const gradedAt = dateTimeText(job?.completedAt)
  const seconds = submission.recordings.reduce((total, item) => total + (item.durationMs ?? 0), 0) / 1000
  const detail = review.speakingDetail ?? null
  const summary = detail?.summary ?? null
  const hasSummary = Boolean(summary?.strengths || summary?.nextBand || summary?.fixFirst?.some((text) => text.trim()))
  const noteCounts = countByCategory(detail?.notes ?? [])
  // A review without the structured summary (an older one) still has its general feedback, shown as it was written.
  const paragraphs = hasSummary ? [] : (review.feedback ?? '').split(/\n+/).map((line) => line.trim()).filter(Boolean)
  return (
    <div className="sx-wait">
      <section className="sx-summary" aria-label="Kết quả">
        <div className="sx-score" aria-label="Band tổng">
          <span>Band tổng</span>
          <strong>{band === null ? '—' : formatBand(band)}</strong>
          <small>do giáo viên chấm</small>
        </div>
        <div className="sx-summary__body">
          <p className="sx-done"><CheckCircle2 size={16} aria-hidden="true" /> Giáo viên đã chấm xong{gradedAt ? ` · ${gradedAt}` : ''}</p>
          {band !== null && <p className="sx-summary__lead">{bandComment(band)}</p>}
          {examiner && (
            <div className="sx-by">
              <ExaminerAvatar examiner={examiner} />
              <div>
                <strong>{examiner.displayName}</strong>
                {examiner.ieltsBand != null && <span className="sx-chip">IELTS {examiner.ieltsBand.toFixed(1)}</span>}
              </div>
            </div>
          )}
          <p className="sx-summary__facts">
            {submission.scope === 'FULL' ? 'Cả đề' : 'Một part'} · {submission.recordings.length} câu · {formatDuration(seconds)}
          </p>
          {noteCounts.length > 0 && (
            <p className="sx-summary__insight" aria-label="Các ghi chú của giáo viên">
              {detail?.notes?.length} ghi chú trên bản ghi:
              {noteCounts.map((item) => <span className={`nt-tag nt-tag--${item.key.toLowerCase()}`} key={item.key}>{item.label} {item.count}</span>)}
            </p>
          )}
        </div>
      </section>

      {hasSummary && summary ? <SpeakingTakeaways summary={summary} /> : null}

      <MyRecordings detail={detail} submission={submission} />

      <section className="sx-criteria" aria-label="Điểm từng tiêu chí">
        <header className="sx-section-head"><h3>Điểm từng tiêu chí</h3><span>Thang 0–9</span></header>
        <div className="sx-criteria__grid">
          {(review.criteria ?? []).map((item) => (
            <article className="sx-criterion" key={item.criterion}>
              <header>
                <div>
                  <span className="sx-criterion__code">{item.criterion}</span>
                  <h4>{CRITERION_NAMES[item.criterion] ?? item.criterion}</h4>
                </div>
                <strong>{formatBand(item.band)}</strong>
              </header>
              <i className="sx-bar" aria-hidden="true"><u style={{ width: `${(item.band / 9) * 100}%` }} /></i>
              {item.comment && <p>{item.comment}</p>}
            </article>
          ))}
        </div>
      </section>

      {paragraphs.length > 0 && (
        <section className="sx-card sx-feedback" aria-label="Nhận xét chung">
          <h3>Nhận xét chung của giáo viên</h3>
          {paragraphs.map((text) => isHeading(text) ? <h4 key={text}>{text}</h4> : <p key={text}>{text}</p>)}
        </section>
      )}
    </div>
  )
}
