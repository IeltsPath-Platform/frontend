import { ExaminerFallbackActions } from '@/features/practice/ExaminerFallbackActions'
import { writingFallbackAfterFailure } from '@/features/practice/examinerFallbackApi'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, CheckCircle2, CircleAlert, Hourglass, Loader2, PencilLine, RotateCcw } from 'lucide-react'
import { AiWaitPanel } from '@/components/loading/AiWaitPanel'
import { essayWaitNote } from '@/components/loading/aiWaitNotes'
import { KeyActivationDialog } from '@/features/home/components/KeyActivationDialog'
import { POINT_PRODUCTS } from '@/features/home/pricingData'
import { Button } from '@/components/ui/button'
import { ExaminerPickDialog } from '@/features/practice/writing/ExaminerPickDialog'
import { gradeOptions } from '@/features/practice/writing/gradeOptions'
import {
  clearDraft, countWords, essaySections, joinSections, loadDraft, saveDraft, storeResultContext,
} from '@/features/practice/writing/writingText'
import { useAuthSession } from '@/features/auth/authSession'
import type { EssayBlockData, EssayGrade } from '~types/learningPath'
import { toApiError, userMessage, type ApiError } from '../api/apiError'
import {
  getLessonEssay,
  getLessonEssayHistory,
  reviseLessonEssay,
  submitLessonEssay,
  submitLessonEssayToExaminer,
  UnpaidEssayError,
} from '../api/lessonWritingApi'
import {
  canSendWriting,
  FORMAT_LABEL,
  gradingCostLabel,
  masteryWarning,
  needsMasteryWarning,
  splitEssayParts,
  TASK_LABEL,
  wordCheck,
  wordRangeLabel,
  WRITING_STATE_LABEL,
  writingBlockState,
  type WritingBlockState,
} from '../lib/lessonWriting'
import { newRequestId } from '../lib/requestId'
import { reportApiError } from '../lib/reviewGate'
import type { StatusMeta } from '../lib/statusMeta'
import { useApiResource } from '../lib/useApiResource'
import { EssaySampleText } from './EssaySampleText'
import { LessonGradeDialog } from './LessonGradeDialog'
import { LoadingState } from './PageState'
import { EssayResult } from './PracticeEssays'
import { ShortWritingChecklistResult } from './ShortWritingChecklistResult'
import { StatusBadge } from './StatusBadge'
import { useLessonGrading } from './useLessonGrading'
import '../lesson-writing.css'

const SHORT_SECTIONS = ['Câu trả lời của bạn']

const STATE_META: Record<WritingBlockState, StatusMeta> = {
  NOT_WRITTEN: { label: WRITING_STATE_LABEL.NOT_WRITTEN, tone: 'locked', icon: PencilLine },
  GRADING: { label: WRITING_STATE_LABEL.GRADING, tone: 'accent', icon: Loader2 },
  GRADED: { label: WRITING_STATE_LABEL.GRADED, tone: 'success', icon: CheckCircle2 },
  AWAITING_EXAMINER: { label: WRITING_STATE_LABEL.AWAITING_EXAMINER, tone: 'primary', icon: Hourglass },
}

const UNPAID_META: StatusMeta = { label: 'Chờ xác nhận điểm', tone: 'accent', icon: Hourglass }

/** Submissions whose text and result are read back on a later visit. A failed grading leaves nothing to read, and an essay at an examiner shows only that it was sent. */
const READABLE_STATUSES = new Set(['GRADED', 'GRADING', 'PAYMENT_PENDING'])

/** The page of an essay sent to a teacher: who grades it, and the review once it is done. */
const examinerResultPath = (submissionId: string) => `/practice/writing/submissions/${submissionId}/result`

function blockTitle(block: EssayBlockData): string {
  if (block.task === 'SHORT') return `Viết ngắn${block.format ? ` · ${FORMAT_LABEL[block.format]}` : ''}`
  return `Viết cả bài · ${TASK_LABEL[block.task]}`
}

/** What went wrong with a grading request and what the learner can do about it. */
function writingMessage(error: ApiError): string {
  switch (error.code) {
    case 'INSUFFICIENT_POINTS':
      return 'Bạn chưa đủ điểm để chấm bài viết này. Chưa có điểm nào bị trừ. Hãy nạp thêm điểm hoặc nâng cấp Premium rồi nộp lại; bài viết của bạn vẫn còn đây.'
    case 'GRADING_UNAVAILABLE':
      return 'Hệ thống chấm bài đang bận. Bài viết của bạn vẫn còn đây và chưa bị trừ điểm, hãy thử lại sau ít phút.'
    case 'DAILY_LIMIT_REACHED':
      return 'Bạn đã dùng hết lượt chấm bài viết hôm nay. Hãy quay lại vào ngày mai.'
    default:
      return userMessage(error)
  }
}

/** No answer, or a server that cannot serve. A grading that is only slow (504) keeps the server's own words. */
function isOutage(error: ApiError): boolean {
  return error.code === 'SERVER_ERROR' && [0, 500, 502, 503].includes(error.status)
}

/** What to tell the learner when the essay could not be sent to the examiner; nothing is spent on any of these. */
function examinerMessage(cause: unknown): string {
  const error = toApiError(cause)
  if (error.status === 402) return 'Hôm nay bạn đã dùng hết lượt giáo viên chấm, hoặc gói Premium đã hết hạn. Lượt mới có lại vào ngày mai.'
  switch (error.code) {
    case 'EXAMINER_UNAVAILABLE':
      return 'Giáo viên này vừa đủ bài hôm nay, đang tắt nhận bài hoặc tạm chưa nhận bài mới. Hãy chọn giáo viên khác.'
    case 'EXAMINER_REVIEW_PENDING':
      return 'Bài này đã gửi giáo viên và đang chờ chấm, nên chưa gửi lại được.'
    case 'ESSAY_ALREADY_GRADED':
      return 'Bài này đã được AI chấm nên không gửi lại cho giáo viên như một bài mới.'
    default:
      return userMessage(error)
  }
}

interface LessonWritingBlockProps {
  lessonId: string
  block: EssayBlockData
  /** Called after a grading or a hand-over to an examiner, so the page can refresh the lesson and what it unlocks. */
  onChanged: () => void
}

/**
 * A writing block of a lesson. A short answer is a small editor with a word range, the list of what will be checked, and a
 * result item by item; a whole essay (Task 1 or Task 2) keeps its four parts and its band result. The learner chooses
 * who grades before anything is sent (the AI, or a teacher for a short answer and a whole essay alike; a teacher judges a
 * short answer item by item), and a rewrite of a graded essay costs like a first grading and counts for nothing, so it asks
 * for a confirmation first. A rewrite is only graded by the AI.
 */
export function LessonWritingBlock({ lessonId, block, onChanged }: LessonWritingBlockProps) {
  const short = block.task === 'SHORT'
  const sections = block.task === 'SHORT' ? SHORT_SECTIONS : essaySections(block.task)
  const grading = useLessonGrading()
  // Text not sent yet is kept on this device, per learner, so a reload or an outage does not lose it.
  const { userId } = useAuthSession()
  const draftKey = `lesson-${userId ?? 'guest'}-${block.id}`
  const savedParts = () => {
    const texts = loadDraft(draftKey)?.texts
    return texts && texts.length === sections.length ? texts : null
  }
  const [paragraphs, setParagraphs] = useState<string[]>(() => savedParts() ?? sections.map(() => ''))
  const [fallbackId, setFallbackId] = useState<string | null>(block.latest?.examinerFallbackAvailable ? block.latest.id : null)
  const [outage, setOutage] = useState(false)
  const [grade, setGrade] = useState<EssayGrade | null>(null)
  const [lastText, setLastText] = useState('')
  const [sentId, setSentId] = useState<string | null>(null)
  const [revising, setRevising] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'grade' | 'examiner' | null>(null)
  const [examinerBusy, setExaminerBusy] = useState(false)
  const [examinerError, setExaminerError] = useState('')
  // The same id is kept while the text is unchanged, so retrying after a failure is graded and charged once.
  const pending = useRef<{ requestId: string; text: string; revision: boolean } | null>(null)
  const examinerRequest = useRef<{ requestId: string; text: string } | null>(null)
  const inFlight = useRef(false)
  // A graded essay whose points are not confirmed yet: nothing new is written until its result is read.
  const [unpaid, setUnpaid] = useState<UnpaidEssayError | null>(null)
  const [checkingPayment, setCheckingPayment] = useState(false)
  const [toppingUp, setToppingUp] = useState(false)

  // A submission from an earlier visit is read back once; what the learner does here replaces it.
  const [restoreId] = useState(() => (block.latest && READABLE_STATUSES.has(block.latest.status) ? block.latest.id : null))
  const stored = useApiResource(`lesson-essay:${block.id}:${restoreId ?? 'none'}`, async () =>
    (restoreId ? getLessonEssay(restoreId) : null))
  const readingBack = restoreId !== null && grade === null && sentId === null
  const restored = readingBack && stored.status === 'success' ? stored.data : null

  const waiting = unpaid ?? (readingBack && stored.error instanceof UnpaidEssayError ? stored.error : null)
  const shownGrade = waiting ? null : grade ?? (restored?.status === 'GRADED' ? restored : null)
  const awaiting = sentId !== null || (shownGrade === null && block.latest?.status === 'AWAITING_EXAMINER' && !block.latest.examinerFallbackAvailable)
  const awaitingId = sentId ?? block.latest?.id ?? null
  const state: WritingBlockState = submitting ? 'GRADING' : shownGrade ? 'GRADED' : awaiting ? 'AWAITING_EXAMINER' : writingBlockState(block.latest)
  const learnerText = shownGrade?.essayText || lastText || restored?.essayText || ''

  // What the learner may do next with a graded essay: the server says whether it can still be revised, and how often.
  const history = useApiResource(`lesson-essay-history:${shownGrade?.submissionId ?? 'none'}`, async () =>
    (shownGrade ? getLessonEssayHistory(shownGrade.submissionId) : null))
  const historyData = shownGrade && history.status === 'success' ? history.data : null
  const revisionsLeft = historyData?.revisionsLeft ?? null
  const reviseFrom = historyData?.reviseFromSubmissionId ?? shownGrade?.submissionId ?? null
  const canRevise = shownGrade !== null && !revising && !submitting && (history.status === 'error' || historyData?.canRevise === true)

  // While an earlier submission is being read back, or could not be, the learner does not write a second one over it.
  const savedUnread = readingBack && stored.status !== 'success'
  const showEditor = !awaiting && !waiting && (revising || (shownGrade === null && !savedUnread))
  const text = joinSections(paragraphs)
  const words = countWords(text)
  const range = wordRangeLabel(block.minWords, block.maxWords)
  const check = wordCheck(words, block.minWords, block.maxWords)
  const canSend = canSendWriting(block, text, words)
  const wordHint = short
    ? check === 'short' ? `Cần thêm ${(block.minWords ?? 0) - words} từ để nộp` : check === 'long' ? `Dài hơn giới hạn ${words - (block.maxWords ?? 0)} từ` : null
    : block.minWords !== null && words < block.minWords ? `Còn thiếu ${block.minWords - words} từ so với yêu cầu` : null

  const costLabel = gradingCostLabel(grading.cost, grading.premium)
  const warn = needsMasteryWarning({ revision: revising, countsForMastery: shownGrade?.countsForMastery })
  const options = gradeOptions({ balance: grading.access.balance, cost: grading.cost ?? 0, subscription: grading.access.subscription })
  const title = blockTitle(block)
  const hasFacts = range !== '' || (!short && block.passBand !== null)

  function openSubmit() {
    if (!canSend || submitting || inFlight.current) return
    setError(null)
    // The balance is read again, so the dialog says what the learner has now.
    grading.refresh().catch(() => undefined)
    setDialog('grade')
  }

  async function sendToAi() {
    if (inFlight.current) return
    inFlight.current = true
    setDialog(null)
    setSubmitting(true)
    setFallbackId(null)
    setError(null)
    setOutage(false)
    const target = revising ? reviseFrom : null
    const revision = target !== null
    const request = pending.current && pending.current.text === text && pending.current.revision === revision
      ? pending.current
      : { requestId: newRequestId(), text, revision }
    pending.current = request
    try {
      const result = target !== null
        ? await reviseLessonEssay(target, { requestId: request.requestId, essayText: text })
        : await submitLessonEssay(lessonId, block.id, { requestId: request.requestId, essayText: text })
      pending.current = null
      clearDraft(draftKey)
      setLastText(text)
      setGrade(result)
      setRevising(false)
      onChanged()
    } catch (reason) {
      if (reason instanceof UnpaidEssayError) {
        clearDraft(draftKey)
        setUnpaid(reason)
        setLastText(text)
        setRevising(false)
      } else {
        const apiError = toApiError(reason)
        reportApiError(apiError)
        setFallbackId(await writingFallbackAfterFailure(apiError))
        if (isOutage(apiError)) setOutage(true)
        else setError(writingMessage(apiError))
      }
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }

  async function readUnpaid(submissionId: string) {
    if (checkingPayment) return
    setCheckingPayment(true)
    setError(null)
    try {
      const result = await getLessonEssay(submissionId)
      pending.current = null
      setGrade(result)
      setUnpaid(null)
      onChanged()
    } catch (reason) {
      if (reason instanceof UnpaidEssayError) setUnpaid(reason)
      else setError(writingMessage(toApiError(reason)))
    } finally {
      setCheckingPayment(false)
    }
  }

  async function sendToExaminer(examinerId: string) {
    if (examinerBusy) return
    const request = examinerRequest.current?.text === text ? examinerRequest.current : { requestId: newRequestId(), text }
    examinerRequest.current = request
    setExaminerBusy(true)
    setExaminerError('')
    try {
      const sent = await submitLessonEssayToExaminer(lessonId, block.id, { requestId: request.requestId, essayText: text, examinerId })
      clearDraft(draftKey)
      setLastText(text)
      setSentId(sent.submissionId)
      setDialog(null)
      onChanged()
    } catch (reason) {
      setExaminerError(examinerMessage(reason))
    } finally {
      setExaminerBusy(false)
    }
  }

  /** The teacher's result names a short answer's items by code only: the wording is kept here for the result page. */
  function rememberChecklist(submissionId: string) {
    if (!short) return
    storeResultContext(submissionId, {
      seconds: 0, timeLimitSeconds: null, title, mode: 'practice', retryPath: window.location.pathname, checklist: block.checklist,
    })
  }

  function startRevision() {
    setParagraphs(savedParts() ?? (block.task === 'SHORT' ? [learnerText] : splitEssayParts(learnerText, sections.length)))
    setError(null)
    setRevising(true)
  }

  function writePart(partIndex: number, value: string) {
    const next = paragraphs.map((paragraph, index) => (index === partIndex ? value : paragraph))
    setParagraphs(next)
    if (next.some((part) => part.trim())) saveDraft(draftKey, { texts: next, seconds: 0 })
    else clearDraft(draftKey)
  }

  function cancelRevision() {
    clearDraft(draftKey)
    setOutage(false)
    setRevising(false)
    setError(null)
  }

  return (
    <section className="lp-short" aria-label={title}>
      <header className="lp-short__head">
        <h3>{title}</h3>
        <StatusBadge meta={waiting ? UNPAID_META : STATE_META[state]} />
      </header>

      <p className="lp-essay__prompt">{block.prompt}</p>
      {block.images.map((image, index) => (
        <figure className="lp-essay-chart" key={`${image.mediaUrl}-${index}`}>
          <img src={image.mediaUrl} alt={image.altText ?? 'Biểu đồ của đề bài'} />
        </figure>
      ))}
      {hasFacts ? (
        <ul className="lp-essay__facts" aria-label="Yêu cầu của đề">
          {range ? <li>{range}</li> : null}
          {!short && block.passBand !== null ? <li>Đạt từ band {block.passBand.toFixed(1)}</li> : null}
        </ul>
      ) : null}
      {short && block.checklist.length > 0 && shownGrade === null && !awaiting ? (
        <section className="lp-short__checklist" aria-label="Bài viết sẽ được kiểm tra">
          <h4>Bài viết sẽ được kiểm tra</h4>
          <ul>
            {block.checklist.map((item) => (
              <li key={item.code}>
                <Check aria-hidden="true" size={16} />
                <span>{item.criterion}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {readingBack && stored.status === 'loading' ? <LoadingState label="Đang tải bài viết và kết quả chấm…" /> : null}
      {readingBack && stored.status === 'error' && !waiting ? (
        <div className="lp-error" role="alert">
          <p>Không tải được bài viết và kết quả chấm. {stored.error ? userMessage(stored.error) : 'Vui lòng thử lại.'}</p>
          <Button className="lp-btn" onClick={stored.reload} type="button">Thử lại</Button>
        </div>
      ) : null}

      {waiting ? (
        <>
          {lastText ? (
            <textarea aria-label="Bài viết đã nộp" className={`lp-essay__text${short ? ' lp-short__text' : ''}`} readOnly value={lastText} />
          ) : null}
          <div className="lp-short__unpaid" role="status">
            <Hourglass aria-hidden="true" size={20} />
            <div>
              <strong>{waiting.noPoints ? 'Bài đã chấm xong, bạn chưa đủ điểm để xem' : 'Bài đã chấm xong, đang chờ xác nhận điểm'}</strong>
              <p>
                {waiting.noPoints
                  ? `${grading.cost === null ? 'Hãy nạp thêm điểm' : `Cần ${grading.cost} điểm để xem kết quả`}. Bạn không cần viết lại.`
                  : 'Bạn không cần nộp lại và không bị trừ điểm hai lần.'}
              </p>
            </div>
            <div className="lp-short__unpaid-actions">
              {waiting.noPoints ? <Button className="lp-btn" onClick={() => setToppingUp(true)} type="button">Nạp point</Button> : null}
              <Button className="lp-btn lp-btn--accent" disabled={checkingPayment} onClick={() => void readUnpaid(waiting.submissionId)} type="button">
                {checkingPayment ? <Loader2 aria-hidden="true" className="lp-spin" size={16} /> : null}
                Xem kết quả
              </Button>
            </div>
          </div>
        </>
      ) : null}

      {awaiting ? (
        <div className="lp-short__awaiting">
          <p className="lp-essay__count lp-essay__count--done">
            <Hourglass aria-hidden="true" size={16} /> Đã gửi giáo viên chấm. Bài của bạn đang chờ kết quả.
          </p>
          {awaitingId !== null ? (
            <Button asChild className="lp-btn">
              <Link onClick={() => rememberChecklist(awaitingId)} to={examinerResultPath(awaitingId)}>Xem bài đã gửi</Link>
            </Button>
          ) : null}
        </div>
      ) : null}

      {shownGrade ? (
        block.task === 'SHORT'
          ? <ShortWritingChecklistResult grade={shownGrade} checklist={block.checklist} essayText={learnerText} />
          : (
            <>
              {revising ? null : (
                <div className="lp-essay-parts" role="group" aria-label="Bài viết đã nộp">
                  {sections.map((section, partIndex) => (
                    <div className="lp-essay-part" key={section}>
                      <label className="lp-essay__label" htmlFor={`lesson-essay-${block.id}-done-${partIndex}`}>{section}</label>
                      <textarea
                        className="lp-essay__text"
                        id={`lesson-essay-${block.id}-done-${partIndex}`}
                        readOnly
                        value={splitEssayParts(learnerText, sections.length)[partIndex] ?? ''}
                      />
                    </div>
                  ))}
                </div>
              )}
              <EssayResult grade={shownGrade} passBand={block.passBand} />
            </>
          )
      ) : null}

      {block.sampleAnswer ? (
        <details className="lp-essay-sample">
          <summary>Bài mẫu</summary>
          <EssaySampleText sample={block.sampleAnswer} task={block.task === 'SHORT' ? null : block.task} />
        </details>
      ) : null}

      {showEditor ? (
        <div className="lp-short__editor">
          <div className="lp-essay-parts" role="group" aria-label="Bài viết của bạn">
            {sections.map((section, partIndex) => (
              <div className="lp-essay-part" key={section}>
                <label className="lp-essay__label" htmlFor={`lesson-essay-${block.id}-${partIndex}`}>{section}</label>
                <textarea
                  className={`lp-essay__text${short ? ' lp-short__text' : ''}`}
                  disabled={submitting}
                  id={`lesson-essay-${block.id}-${partIndex}`}
                  onChange={(event) => writePart(partIndex, event.target.value)}
                  placeholder={short ? 'Viết câu trả lời của bạn ở đây…' : `Viết phần ${section} của bạn ở đây…`}
                  spellCheck
                  value={paragraphs[partIndex] ?? ''}
                />
              </div>
            ))}
          </div>
          {submitting ? (
            <AiWaitPanel compact hint="AI đang đọc bài viết và chấm. Đừng đóng trang này." note={essayWaitNote} title="Đang chấm bài viết" />
          ) : null}
          <footer className="lp-short__foot">
            <p className={`lp-essay__count${wordHint ? ' is-short' : ''}`} aria-live="polite">{`Số từ: ${words}`}</p>
            {wordHint ? <p className="lp-essay__count is-short" role="status">{wordHint}</p> : null}
            {revising ? <Button className="lp-btn" disabled={submitting} onClick={cancelRevision} type="button">Hủy sửa</Button> : null}
            {!fallbackId && <Button className="lp-btn lp-btn--accent" disabled={!canSend || submitting} onClick={openSubmit} type="button">
              {submitting ? <Loader2 aria-hidden="true" className="lp-spin" size={16} /> : null}
              {revising ? 'Nộp bản sửa' : 'Nộp bài'}
            </Button>}
          </footer>
        </div>
      ) : null}

      {canRevise ? (
        <div className="lp-short__revise">
          <Button className="lp-btn" onClick={startRevision} type="button">
            <RotateCcw aria-hidden="true" size={16} />
            {costLabel ? `Sửa bài · ${costLabel}` : 'Sửa bài'}
          </Button>
          <p className="lp-essay__count">
            {revisionsLeft !== null ? `Còn ${revisionsLeft} lượt sửa. ` : ''}Bản sửa được chấm lại như bài mới và không tính vào mastery.
          </p>
        </div>
      ) : null}
      {shownGrade && !revising && revisionsLeft === 0 ? <p className="lp-essay__count">Bạn đã dùng hết lượt sửa của bài này.</p> : null}

      {fallbackId && !awaiting && <ExaminerFallbackActions submissionId={fallbackId} skill="WRITING"
        onRetry={openSubmit}
        onSent={() => { setSentId(fallbackId); setFallbackId(null); onChanged() }} />}
      {outage && showEditor ? (
        <div className="lp-short__unpaid" role="alert">
          <CircleAlert aria-hidden="true" size={20} />
          <div>
            <strong>Hệ thống đang gián đoạn</strong>
            <p>Bài viết của bạn đã được lưu trên máy này.</p>
          </div>
          {!fallbackId && <div className="lp-short__unpaid-actions">
            <Button className="lp-btn lp-btn--accent" disabled={!canSend || submitting} onClick={openSubmit} type="button">Thử lại</Button>
          </div>}
        </div>
      ) : null}

      {error ? (
        <p className="lp-error" role="alert">
          <CircleAlert aria-hidden="true" size={16} /> {error}
        </p>
      ) : null}

      {toppingUp ? (
        <KeyActivationDialog
          client={grading.wallet.client}
          isLoggedIn={grading.wallet.isLoggedIn}
          onActivated={(result) => { grading.wallet.onActivated(result); grading.refresh().catch(() => undefined) }}
          onClose={() => setToppingUp(false)}
          product={POINT_PRODUCTS[0]}
          returnFocus={() => undefined}
        />
      ) : null}
      {dialog === 'grade' ? (
        <LessonGradeDialog
          canChooseTeacher={!revising}
          context={title}
          costLabel={costLabel}
          onAi={() => {
            // Short of points, the AI cannot take the essay: the way to get more is opened instead of a refused send.
            if (!grading.premium && !options.ai.enabled) { setDialog(null); setToppingUp(true); return }
            void sendToAi()
          }}
          onClose={() => setDialog(null)}
          onTeacher={() => setDialog('examiner')}
          options={options}
          premium={grading.premium}
          warning={warn ? masteryWarning(grading.cost, grading.premium) : null}
        />
      ) : null}
      {dialog === 'examiner' ? (
        <ExaminerPickDialog
          busy={examinerBusy}
          error={examinerError}
          minWords={short ? undefined : grading.terms?.minWords}
          onBack={() => { setExaminerError(''); setDialog('grade') }}
          onClose={() => { setExaminerError(''); setDialog(null) }}
          onSend={(examinerId) => void sendToExaminer(examinerId)}
          words={words}
        />
      ) : null}
    </section>
  )
}
