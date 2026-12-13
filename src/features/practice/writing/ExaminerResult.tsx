import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { Ban, Check, ClipboardCheck, Hourglass, Inbox } from 'lucide-react'
import { SiteNavbar } from '@/components/SiteNavbar'
import type { EssayChecklistItem } from '~types/learningPath'
import { LearnTrail } from '@/features/learning-path/components/LearnTrail'
import { ApiErrorState, PageSkeleton } from '@/features/learning-path/components/PageState'
import { HISTORY_PATH, historyTrail, readOrigin } from '@/features/learning-path/lib/resultOrigin'
import { useApiResource } from '@/features/learning-path/lib/useApiResource'
import { getExaminer, getHumanReview, readStudyPoints } from './examinerApi'
import { errorTypesByCode, getApprovedErrorTypes } from './examinerReviewsApi'
import type { LearnerErrorType } from './examinerReviewsApi'
import type { HumanReview } from './examinerApi'
import { checklistOfContext, examinerChecklistRows } from './examinerChecklist'
import { ExaminerChecklistResult } from './ExaminerChecklistResult'
import { dateTimeText } from './examinerReviewsView'
import { TeacherCard } from './ExaminerList'
import { findJobOfReview } from './gradingJobApi'
import type { MyGradingJob } from './gradingJobApi'
import { ExaminerStudyPoints } from './ExaminerStudyPoints'
import { LateExaminerNotice } from './LateExaminerNotice'
import { ExaminerFallbackWaiting } from '../ExaminerFallbackWaiting'
import { criterionName, markByOffsets, shownMarks } from './reviewMarks'
import type { WritingSubmission } from './writingApi'
import { loadResultContext } from './writingText'
import '@/features/learning-path/learning-path.css'
import '../reading/reading-workspace.css'
import './writing-result.css'
import './writing-examiner.css'

/** Time between checks while the teacher has not finished. */
const POLL_MS = 60_000

type ErrorTypes = ReadonlyMap<string, LearnerErrorType>

/** The name of an error code the learner may be shown; the code itself while the catalogue is not at hand. */
const errorName = (types: ErrorTypes, code: string) => types.get(code)?.name ?? code

/** The abbreviation shown on the small band chips of the strip above the two panes. */
const SHORT_NAME: Record<string, string> = { taskResponse: 'TR', coherence: 'CC', lexical: 'LR', grammar: 'GRA' }

type Marked = ReturnType<typeof shownMarks>

/** The essay text; a marked piece can be opened (click or Enter) to jump to its error in the list. */
function EssayText({ segments, active, onPick }: { segments: ReturnType<typeof markByOffsets>; active?: number | null; onPick?: (number: number) => void }) {
  return (
    <section className="wr-essay" aria-label="Bài viết">
      {segments.map((segment, index) => segment.annotation
        ? (
          <span key={index}>
            <mark
              className={`wr-mark wr-mark-grammar${segment.number === active ? ' is-active' : ''}`}
              id={`mark-${segment.number}`}
              onClick={() => onPick?.(segment.number as number)}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPick?.(segment.number as number) } }}
              role={onPick ? 'button' : undefined}
              tabIndex={onPick ? 0 : undefined}
              title={segment.annotation.suggestion ?? undefined}>{segment.text}</mark><sup>{segment.number}</sup>
          </span>
        )
        : <span key={index}>{segment.text}</span>)}
    </section>
  )
}

/** The errors to fix: what was written, what to write instead, and how to fix that kind of error. */
function Fixes({ marks, types, active, onPick }: { marks: Marked; types: ErrorTypes; active: number | null; onPick: (number: number) => void }) {
  return (
    <section className="wr-fixes" aria-label="Các lỗi giáo viên ghi nhận">
      <h3>Các lỗi cần sửa ({marks.length})</h3>
      <ol>{marks.map(({ annotation, number }) => (
        <li className={number === active ? 'is-active' : undefined} id={`fix-${number}`} key={number} onClick={() => onPick(number)}>
          {annotation.errorCode && <span className="wr-mark wr-mark-grammar">{errorName(types, annotation.errorCode)}</span>} <b>{annotation.excerpt}</b>
          {annotation.suggestion ? <> → {annotation.suggestion}</> : null}
          {annotation.errorCode && types.get(annotation.errorCode)?.fixHint ? <p className="we-fixhint">Cách sửa: {types.get(annotation.errorCode)?.fixHint}</p> : null}
        </li>
      ))}</ol>
    </section>
  )
}

/** The teacher's text with the runs of blank lines folded into one line break, so a comment is not stretched by empty space. */
const tidy = (text: string) => text.trim().replace(/\n\s*\n+/g, '\n')

/**
 * The review in two steps. Up top, in one screen: a strip with the band and the four criteria, and under it the essay beside the
 * errors to fix, each pane scrolling on its own, so the learner reads an error and the sentence it is about together. Marked
 * pieces of the essay and the errors of the list answer each other. Under that, the teacher's words in full: the overall
 * comment and the comment on each of the four criteria. A short answer has no band and no criteria: the strip is left out and
 * the comments give way to the verdict on each item of its checklist, in the same look as the AI's result.
 */
export function ExaminerReviewDetail({ review, essay, types, items }: { review: HumanReview; essay: string; types: ErrorTypes; items: readonly EssayChecklistItem[] }) {
  const [active, setActive] = useState<number | null>(null)
  const criteria = review.criteria ?? []
  const band = review.band ?? 0
  // A short answer is judged item by item: it has a checklist and neither a band nor criteria.
  const checklist = useMemo(() => examinerChecklistRows(review.checklist, items), [review.checklist, items])
  const short = checklist.length > 0
  const segments = useMemo(() => markByOffsets(essay, review.annotations ?? []), [essay, review.annotations])
  const marks = shownMarks(segments)
  // Every kind of error in the essay once, whether the teacher listed it or only marked it in the text.
  const codes = [...new Set([...(review.errorCodes ?? []), ...(review.annotations ?? []).flatMap((item) => (item.errorCode ? [item.errorCode] : []))])]
  const explained = codes.map((code) => types.get(code)).filter((type): type is LearnerErrorType => type !== undefined)
  const hasSide = marks.length > 0 || explained.length > 0

  function pick(number: number) {
    setActive(number)
    // Each side brings the same error into view in its own pane.
    window.setTimeout(() => {
      document.getElementById(`fix-${number}`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
      document.getElementById(`mark-${number}`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
    }, 0)
  }

  return (
    <div className="we-review">
      {short && marks.length === 0 ? null : (
        <div className="we-scorebar">
          {short ? null : (
            <>
              <section className="we-score" aria-label="Band Score">
                <span>Band tổng</span>
                <strong>{band.toFixed(1)}</strong>
              </section>
              <ul className="we-mini" aria-label="Band từng tiêu chí">
                {criteria.map((item) => (
                  <li key={item.criterion} title={criterionName(item.criterion)}>
                    <span>{SHORT_NAME[item.criterion] ?? criterionName(item.criterion)}</span>
                    <b>{item.band.toFixed(1)}</b>
                    <i aria-hidden="true"><u style={{ width: `${(item.band / 9) * 100}%` }} /></i>
                  </li>
                ))}
              </ul>
            </>
          )}
          {marks.length > 0 && <p className="we-hint">Bấm vào chỗ được tô vàng trong bài để xem lỗi và cách sửa.</p>}
        </div>
      )}

      <div className={`we-split${hasSide ? '' : ' we-split--single'}`}>
        <div className="we-pane we-pane--essay">
          <div className="we-pane__head"><h2>Bài viết của bạn{marks.length > 0 ? ' đã được giáo viên đánh dấu' : ''}</h2></div>
          <EssayText active={active} onPick={marks.length > 0 ? pick : undefined} segments={segments} />
        </div>
        {hasSide && (
          <div className="we-pane we-pane--errors">
            {marks.length > 0
              ? <Fixes active={active} marks={marks} onPick={pick} types={types} />
              : <p className="we-muted">Giáo viên không đánh dấu lỗi cụ thể trong bài này.</p>}
            {explained.length > 0 && (
              <section className="we-glossary" aria-label="Các loại lỗi trong bài">
                <h3>Các loại lỗi trong bài</h3>
                <dl>{explained.map((type) => (
                  <div key={type.code}><dt>{type.name}</dt>{type.fixHint ? <dd>{type.fixHint}</dd> : null}</div>
                ))}</dl>
              </section>
            )}
          </div>
        )}
      </div>

      <section className="wr-card we-result" aria-label="Kết quả chấm bài">
        <header><h2>Nhận xét của giáo viên</h2><span>Giáo viên chấm</span></header>
        {review.feedback && (
          <div className="we-overall">
            <h3>Nhận xét chung</h3>
            <p aria-label="Nhận xét chung">{tidy(review.feedback)}</p>
          </div>
        )}
        {short ? (
          <>
            <h3 className="we-sub">Kết quả theo từng mục kiểm tra</h3>
            <ExaminerChecklistResult rows={checklist} />
          </>
        ) : (
          <>
            <h3 className="we-sub">Nhận xét theo từng tiêu chí</h3>
            <div className="we-criteria">
              {criteria.map((item) => (
                <article className="we-criterion" key={item.criterion}>
                  <div className="we-criterion__head">
                    <h4>{criterionName(item.criterion)}</h4>
                    <b aria-label={`Band ${item.band.toFixed(1)}`}>{item.band.toFixed(1)}</b>
                  </div>
                  <i className="we-criterion__bar" aria-hidden="true"><u style={{ width: `${(item.band / 9) * 100}%` }} /></i>
                  {item.comment && <p>{tidy(item.comment)}</p>}
                </article>
              ))}
            </div>
          </>
        )}
        {(review.errorCodes ?? []).length > 0 && (
          <div className="we-codes-row">
            <span>Các loại lỗi giáo viên ghi nhận</span>
            <ul className="we-codes" aria-label="Loại lỗi giáo viên ghi nhận">{(review.errorCodes ?? []).map((code) => <li key={code} title={types.get(code)?.fixHint ?? undefined}>{errorName(types, code)}</li>)}</ul>
          </div>
        )}
        {!short && review.taskPoints && review.taskPoints.length > 0 ? <ExaminerChecklistResult taskPoints
          rows={examinerChecklistRows(review.taskPoints, [])} /> : null}
      </section>
      <ExaminerStudyPoints points={readStudyPoints(review.studyPoints)} />
    </div>
  )
}
/** The essay on its own, while the teacher has not graded it, with its length beside the heading. */
function EssayPlain({ essay }: { essay: string }) {
  const segments = useMemo(() => markByOffsets(essay, []), [essay])
  const words = essay.trim() ? essay.trim().split(/\s+/).length : 0
  return (
    <div className="we-essay-block">
      <div className="we-essay-head">
        <h2>Bài viết của bạn</h2>
        {words > 0 ? <span>{words} từ</span> : null}
      </div>
      <EssayText segments={segments} />
    </div>
  )
}

/** One step of the way from sending the essay to reading the review. */
function Step({ state, icon, title, note }: { state: 'done' | 'current' | 'next'; icon?: ReactNode; title: string; note?: string }) {
  return (
    <li aria-current={state === 'current' ? 'step' : undefined} className={`we-step is-${state}`}>
      <span aria-hidden="true" className="we-step__dot">{icon}</span>
      <div className="we-step__body">
        <strong>{title}</strong>
        {note ? <small>{note}</small> : null}
      </div>
    </li>
  )
}

/**
 * Where the essay stands: sent, being graded (with the deadline when the job is known), review ready. The page checks again by
 * itself every minute; an open pool request can also be cancelled.
 */
function Waiting({ job, examinerId, pool, reviewId, onClosed }: {
  job: MyGradingJob | null; examinerId: string | null; pool: boolean; reviewId: string; onClosed?: () => void
}) {
  // Nobody has taken the essay yet until an examiner claims it, also when the learner chose who should grade it.
  const claimed = !!job?.claimedAt
  const queued = pool ? !claimed : job ? job.state === 'IN_POOL' || (job.state === 'WAITING' && !claimed) || (!job.examinerId && !examinerId) : !examinerId
  const chosen = !pool && !!(job?.examinerId ?? examinerId)
  const overdue = !queued && job?.state === 'OVERDUE'
  const deadline = dateTimeText(job?.deadline)
  const sentAt = dateTimeText(job?.requestedAt ?? job?.createdAt)
  const graderNote = pool ? 'Trong 4 ngày kể từ lúc gửi' : overdue ? 'Đã quá hạn 48 giờ' : deadline ? `Hạn chấm: ${deadline}` : 'Tối đa 48 giờ'
  const badge = overdue ? 'Quá hạn' : queued ? 'Chờ nhận bài' : 'Đang chấm'
  return (
    <section className="we-status we-flow" aria-label="Đang chờ giáo viên chấm">
      <header className="we-flow__head">
        <h2>Tiến độ chấm bài</h2>
        <span className={`we-flow__badge${overdue ? ' is-overdue' : ''}`}>{badge}</span>
      </header>
      <ol className="we-steps">
        <Step icon={<Check size={20} strokeWidth={3} />} note={sentAt ? `Lúc ${sentAt}` : undefined} state="done" title="Đã gửi bài" />
        {queued
          ? <Step icon={<Inbox size={20} />} note={chosen ? 'Đang chờ giáo viên bạn chọn nhận bài' : 'Đang chờ có giáo viên nhận bài'} state="current" title="Chờ giáo viên nhận bài" />
          : claimed ? <Step icon={<Check size={20} strokeWidth={3} />} note="Giáo viên đã nhận bài" state="done" title="Giáo viên đã nhận" /> : null}
        <Step icon={<Hourglass size={20} />} note={queued ? (chosen && deadline ? graderNote : 'Bắt đầu khi giáo viên nhận bài') : graderNote} state={queued ? 'next' : 'current'} title="Giáo viên đang chấm" />
        <Step icon={<ClipboardCheck size={20} />} note="Hiện ngay tại trang này" state="next" title="Có kết quả" />
      </ol>
      {pool && <ExaminerFallbackWaiting reviewId={reviewId} canCancel={job?.canCancel ?? false} onClosed={onClosed} />}
    </section>
  )
}

/** The learner gave up a late request: nobody grades the essay, and the credit is back. */
function Cancelled({ pool }: { pool: boolean }) {
  return (
    <section className="we-status" aria-label="Đã hủy yêu cầu chấm bài">
      <p className="we-status__title"><Ban aria-hidden="true" size={16} />Đã hủy yêu cầu chấm bài</p>
      <p className="we-status__text">{pool ? 'Phí chấm (nếu có) đã được hoàn lại. Bạn có thể chấm lại bằng AI hoặc gửi giáo viên lần nữa.'
        : 'Giáo viên sẽ không chấm bài này nữa. Bạn được cộng lại một lượt bù và có thể viết lại hoặc gửi bài này cho một giáo viên khác.'}</p>
    </section>
  )
}

/** An essay sent to a teacher: who grades it, then the review once it is done (checked again every minute until then). */
export function ExaminerResult({ submission, submissionId, onReload }: { submission: WritingSubmission; submissionId: string; onReload?: () => void }) {
  const review = useApiResource(`writing-review:${submissionId}`, () => getHumanReview(submissionId))
  const { reload } = review
  const done = review.data?.status === 'DONE'
  const cancelled = review.data?.status === 'CANCELLED'
  const essay = submission.essayText ?? ''
  const context = useMemo(() => loadResultContext(submissionId), [submissionId])
  // The wording of a short answer's checklist items, which the examiner's result names by code only.
  const items = useMemo(() => checklistOfContext(context), [context])
  const { search } = useLocation()
  const origin = useMemo(() => readOrigin(search), [search])
  const examinerId = review.data?.examinerId ?? null
  const reviewId = review.data?.reviewSubmissionId ?? null
  // The profile and the job are extras: when either cannot be read the review still shows.
  const profile = useApiResource(`examiner:${examinerId ?? ''}`, () => (examinerId ? getExaminer(examinerId).catch(() => null) : Promise.resolve(null)))
  const job = useApiResource(`writing-job:${reviewId ?? ''}`, () => (reviewId ? findJobOfReview(reviewId).catch(() => null) : Promise.resolve(null)))
  const { reload: reloadJob } = job
  // What each marked error means; read only once there is a review to read, and the review still shows without it.
  const catalogue = useApiResource(`approved-error-types:${done}`, () => (done ? getApprovedErrorTypes().catch(() => []) : Promise.resolve([])))
  const types = useMemo(() => errorTypesByCode(catalogue.data), [catalogue.data])
  const systemSent = review.data?.systemSent === true
  const refresh = useCallback(() => { reload(); reloadJob(); if (systemSent) onReload?.() }, [reload, reloadJob, systemSent, onReload])

  useEffect(() => {
    if (done || (cancelled && !systemSent)) return undefined
    const id = window.setInterval(refresh, POLL_MS)
    return () => window.clearInterval(id)
  }, [done, cancelled, systemSent, refresh])

  if (review.status === 'loading') return <PageSkeleton label="Đang tải kết quả chấm bài…" variant="article" />
  if (review.status === 'error' && review.error) return <ApiErrorState error={review.error} onRetry={reload} />
  const data = review.data
  if (!data) return null
  const title = context?.title ?? 'Bài Writing'
  const teacher = data.examinerId ? <TeacherCard examiner={profile.data} /> : null
  return (
    <div className="wr-page we-page lp-root">
      <SiteNavbar activePath={HISTORY_PATH} />
      <main className="wr-main we-detail">
        <LearnTrail items={historyTrail(title, origin)} />
        <h1 className="we-title">{title}</h1>
        {!systemSent && !done && !cancelled && job.data && <LateExaminerNotice job={job.data} examinerName={profile.data?.displayName} onChanged={refresh} />}
        {done ? (
          <>
            {teacher}
            <ExaminerReviewDetail items={items} review={data} essay={essay} types={types} />
          </>
        ) : (
          <div className="we-pending-layout">
            <EssayPlain essay={essay} />
            <aside className="we-aside">
              {teacher}
              {cancelled ? <Cancelled pool={systemSent} /> : <Waiting examinerId={examinerId} job={job.data} pool={systemSent} reviewId={data.reviewSubmissionId} onClosed={onReload} />}
            </aside>
          </div>
        )}
      </main>
    </div>
  )
}
