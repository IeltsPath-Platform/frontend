import { ExaminerFallbackActions } from '@/features/practice/ExaminerFallbackActions'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, CircleAlert, Clock, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ReportAiResult } from '@/features/ai-result-report/ReportAiResult'
import type { HumanReview } from '@/features/practice/writing/examinerApi'
import { SpeakingExaminerResult } from '@/features/practice/speaking/SpeakingExaminerResult'
import type { SpeakingSubmission } from '@/features/practice/speaking/speakingPracticeApi'
import { SpeakingRecorder } from '@/features/practice/speaking/SpeakingRecorder'
import { SpeakingWaitingPanel } from '@/features/practice/speaking/SpeakingWaitingPanel'
import { SpeakingResultDetail } from '@/features/practice/speaking/SpeakingSubmissionResultPage'
import { averageBand, parseSpeakingResult } from '@/features/practice/speaking/speakingResultView'
import type { SavedRecording } from '@/features/practice/speaking/speakingSession'
import { useLeaveWarning } from '@/features/practice/speaking/useLeaveWarning'
import { useSpeakingGradeFlow } from '@/features/practice/speaking/useSpeakingGradeFlow'
import { useSpeakingSubmissionResult } from '@/features/practice/speaking/useSpeakingSubmissionResult'
import type { PracticeRecorded } from '~types/learningPath'
import { toApiError, userMessage } from '../api'
import '@/features/practice/speaking/speaking-workspace.css'
import '@/features/practice/speaking/speaking-result.css'

/** A recorded answer that ended without a grade: the learner can send it again, nothing was charged. */
const ENDED_WITHOUT_GRADE = new Set(['ABANDONED', 'NEEDS_EXAMINER'])
/** Opened but never completed (a failed upload, a reloaded page): nothing waits to be graded, so the learner records again. */
const NOT_SENT = new Set(['UPLOADING'])
const WORKING = new Set(['UPLOADING', 'QUEUED', 'ANALYZING', 'GRADING', 'PAYMENT_PENDING', 'FAILED_RETRYABLE'])


interface PracticeSpeakingProps {
  attemptId: string
  /** Name of the set, for the first line of the popups. */
  title: string
  recorded: PracticeRecorded[]
  /** Hands the set in; called by itself once the answer is graded, and resolves when the server has taken it. */
  onFinish: () => Promise<void>
  /** The set was handed in. */
  finished: boolean
  /** Shown instead of the finish button once the set was handed in. */
  done?: ReactNode
}

/**
 * The recorded answer of a lesson's Practice set. The learner records, sends it to the AI or, with Premium, to a teacher (a
 * popup chooses and confirms) and follows the grading here. Once the answer is graded its result is shown in place
 * and the set is handed in by itself, which is when the grade reaches mastery. A teacher has up to 48 hours: the page shows the
 * wait, and the set is handed in when the teacher is done. A failed or empty answer can be recorded and sent again.
 */
export function PracticeSpeaking({ attemptId, title, recorded, onFinish, finished, done }: PracticeSpeakingProps) {
  const [recordings, setRecordings] = useState<Record<string, SavedRecording>>({})
  const [submissionId, setSubmissionId] = useState<string | null>(() => {
    const open = recorded.find((item) => item.latest && (item.latest.examinerFallbackAvailable || !ENDED_WITHOUT_GRADE.has(item.latest.status))
      && !NOT_SENT.has(item.latest.status))
    return open?.latest?.id ?? null
  })
  /** The answer on screen was sent just now, so its wait starts at the speech analysis. */
  const [justSent, setJustSent] = useState(false)
  const ready = recorded.filter((item) => recordings[item.id])
  const flow = useSpeakingGradeFlow({
    context: title,
    attemptId,
    recordings: ready.map((item) => ({ questionVersionId: item.id, label: `Câu ${item.number}`, recording: recordings[item.id] })),
    seconds: ready.reduce((sum, item) => sum + recordings[item.id].durationSeconds, 0),
    onSent: (id) => { setJustSent(true); setSubmissionId(id) },
  })
  const passBand = recorded[0]?.passBand ?? null
  // Recordings live only in this page until they are sent.
  useLeaveWarning(!submissionId && ready.length > 0)

  return (
    <section className="lp-rec" aria-label="Bài nói của bộ luyện tập">
      {recorded.map((item) => (
        <article className="lp-rec__item" key={item.id}>
          <p className="lp-rec__tag">Question</p>
          <h2 className="lp-rec__prompt">{item.prompt}</h2>
          {submissionId ? null : (
            <SpeakingRecorder
              // The time the question gives is the time the answer has: 3-2-1, then the clock runs down and the recording stops at zero.
              answerSeconds={item.durationSeconds || undefined}
              timeUpNext="bạn có thể nghe lại hoặc gửi chấm bài nói."
              meta={item.durationSeconds ? (
                <p className="lp-rec__meta"><Clock aria-hidden="true" size={14} /> Nói tối đa {item.durationSeconds} giây</p>
              ) : null}
              onSaved={(recording) => setRecordings((current) => ({ ...current, [item.id]: recording }))}
              saved={recordings[item.id] ?? null}
            />
          )}
        </article>
      ))}
      {submissionId ? (
        <AnswerProgress
          done={done}
          finished={finished}
          justSent={justSent}
          key={submissionId}
          onFinish={onFinish}
          onRetry={() => setSubmissionId(null)}
          passBand={passBand}
          submissionId={submissionId}
        />
      ) : (
        <div className="lp-rec__actions">
          <Button
            className="lp-btn lp-btn--accent"
            disabled={ready.length !== recorded.length || flow.checking}
            onClick={flow.start}
            type="button"
          >
            {flow.checking ? <Loader2 aria-hidden="true" className="animate-spin" size={16} /> : null}
            Gửi chấm bài nói
          </Button>
          {ready.length !== recorded.length ? <p className="lp-hint">Ghi âm câu trả lời trước khi gửi chấm.</p> : null}
        </div>
      )}
      {flow.dialogs}
    </section>
  )
}

/** Learning keeps the teacher's grade a moment after the review is done, so the first hand-ins may not find it yet. */
const AUTO_RETRIES = 8
const RETRY_MS = 4000

/**
 * An answer a teacher grades: the same waiting and result page as a free answer, and once the teacher is done the set is
 * handed in by itself (the teacher's grade then counts toward mastery as the AI's does). A request that was cancelled gives the
 * Premium credit back and lets the learner record again.
 */
function ExaminerAnswer({ submission, finished, onFinish, onRetry, onReload, done }: {
  submission: SpeakingSubmission
  finished: boolean
  onFinish: () => Promise<void>
  onRetry: () => void
  onReload: () => void
  done?: ReactNode
}) {
  const [review, setReview] = useState<HumanReview | null>(null)
  const [tries, setTries] = useState(0)
  const [failure, setFailure] = useState<string | null>(null)
  const autoTries = useRef(0)
  const handedIn = useRef(-1)
  const onReview = useCallback((next: HumanReview) => setReview(next), [])
  const graded = review?.status === 'DONE'

  useEffect(() => {
    if (!graded || finished || handedIn.current === tries) return
    handedIn.current = tries
    onFinish().then(() => setFailure(null)).catch((reason: unknown) => {
      if (autoTries.current < AUTO_RETRIES) {
        autoTries.current += 1
        window.setTimeout(() => setTries((value) => value + 1), RETRY_MS)
      } else {
        setFailure(userMessage(toApiError(reason)))
      }
    })
  }, [graded, finished, tries, onFinish])

  return (
    <div className="lp-rec__result">
      <div className="sres-page sres-page--teacher sres-embedded"><div className="sres-main">
        <SpeakingExaminerResult onReview={onReview} submission={submission} onReload={onReload} />
      </div></div>
      {review?.status === 'CANCELLED' ? (
        <Button className="lp-btn lp-btn--accent" onClick={onRetry} type="button">Ghi âm lại</Button>
      ) : null}
      {graded && finished ? done : null}
      {failure ? (
        <p className="lp-hint lp-hint--warn" role="alert">
          {failure}{' '}
          <button className="lp-rec__link" onClick={() => { setFailure(null); autoTries.current = 0; setTries((value) => value + 1) }} type="button">
            Thử lại
          </button>
        </p>
      ) : null}
    </div>
  )
}

/** Follows one submission until it ends, and hands the set in once it is graded. */
function AnswerProgress({ submissionId, passBand, onFinish, finished, onRetry, done, justSent }: {
  justSent: boolean
  submissionId: string
  passBand: number | null
  onFinish: () => Promise<void>
  finished: boolean
  onRetry: () => void
  done?: ReactNode
}) {
  const { submission, error, short, retry } = useSpeakingSubmissionResult(submissionId)
  const [finishError, setFinishError] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  const handedIn = useRef(-1)
  const status = submission?.status
  const graded = status === 'GRADED'

  // The grade counts toward mastery only when the set is handed in, so it is handed in as soon as the answer is graded.
  useEffect(() => {
    if (!graded || finished || handedIn.current === tries) return
    handedIn.current = tries
    onFinish().catch((reason: unknown) => setFinishError(userMessage(toApiError(reason))))
  }, [graded, finished, tries, onFinish])

  if (status === 'AWAITING_EXAMINER' && submission && !submission.examinerFallbackAvailable) {
    return <ExaminerAnswer done={done} finished={finished} onFinish={onFinish} onRetry={onRetry} onReload={retry} submission={submission} />
  }

  if (graded) {
    const view = submission?.result ? parseSpeakingResult(submission.result) : null
    // One answer has no overall band: the mean of its criteria, to the nearest half band, stands for it, as on the server.
    const band = view ? view.overallBand ?? averageBand(view.criteria) : null
    const passed = band !== null && passBand !== null ? band >= passBand : null
    return (
      <div className="lp-rec__result">
        <p className="lp-rec__band" role="status">
          <CheckCircle2 aria-hidden="true" size={18} />
          {band !== null ? <>Band ước lượng <strong>{band.toFixed(1)}</strong></> : 'Đã chấm xong'}
          {passed === null ? null : <span>{passed ? ' · Đạt' : ' · Chưa đạt'}</span>}
        </p>
        {finished ? done : null}
        {finishError ? (
          <p className="lp-hint lp-hint--warn" role="alert">
            {finishError}{' '}
            <button className="lp-rec__link" onClick={() => { setFinishError(null); setTries((value) => value + 1) }} type="button">
              Thử lại
            </button>
          </p>
        ) : null}
        {submission?.result ? (
          <div className="sres-page sres-embedded"><div className="sres-main"><SpeakingResultDetail view={parseSpeakingResult(submission.result)} /></div></div>
        ) : null}
        <div><ReportAiResult gradedAt={submission?.createdAt} subjectType="SPEAKING_SUBMISSION" subjectId={submissionId} /></div>
      </div>
    )
  }

  if (status && (ENDED_WITHOUT_GRADE.has(status) || submission?.examinerFallbackAvailable)) {
    return (
      <div className="lp-rec__result" role="alert">
        <p className="lp-rec__band"><CircleAlert aria-hidden="true" size={18} />
          {status === 'NEEDS_EXAMINER'
            ? 'Hệ thống chấm đang lỗi, vui lòng thử lại sau. Bạn không bị trừ point.'
            : 'Chưa nghe rõ giọng nói trong bản ghi nên bài chưa được chấm. Bạn không bị trừ point, hãy ghi lại và gửi lại.'}
        </p>
        {submission?.examinerFallbackAvailable ? <ExaminerFallbackActions submissionId={submissionId} skill="SPEAKING" inPractice
          onRetry={onRetry} onSent={retry} /> : <Button className="lp-btn lp-btn--accent" onClick={onRetry} type="button">
          {status === 'NEEDS_EXAMINER' ? 'Thử lại' : 'Ghi âm lại'}
        </Button>}
      </div>
    )
  }

  return (
    <div className="lp-rec__result">
      {/* One panel from the first read to the last stage: a second one would start the waited time again. */}
      {(!submission && !error) || (status && WORKING.has(status) && !short)
        ? <SpeakingWaitingPanel status={status ?? (justSent ? 'QUEUED' : undefined)} /> : null}
      {short ? (
        <p className="lp-hint lp-hint--warn" role="alert">
          Số dư point chưa đủ để nhận kết quả. Bài của bạn được giữ lại, nạp thêm point rồi thử lại.{' '}
          <button className="lp-rec__link" onClick={retry} type="button">Thử lại</button>
        </p>
      ) : null}
      {error ? (
        <p className="lp-hint lp-hint--warn" role="alert">
          {error} <button className="lp-rec__link" onClick={retry} type="button">Tải lại</button>
        </p>
      ) : null}
    </div>
  )
}
