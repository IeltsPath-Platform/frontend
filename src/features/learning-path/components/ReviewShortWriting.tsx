import { useRef, useState } from 'react'
import { CircleAlert, Loader2, RotateCcw, ShieldCheck } from 'lucide-react'
import { AiWaitPanel } from '@/components/loading/AiWaitPanel'
import { essayWaitNote } from '@/components/loading/aiWaitNotes'
import { Button } from '@/components/ui/button'
import { gradeOptions } from '@/features/practice/writing/gradeOptions'
import { countWords } from '@/features/practice/writing/writingText'
import type { EssayGrade, PracticeEssay } from '~types/learningPath'
import { learningApi, toApiError } from '../api'
import { mapEssayGrade } from '../api/learningAdapters'
import { FORMAT_LABEL, gradingCostLabel, wordCheck, wordRangeLabel } from '../lib/lessonWriting'
import { newRequestId } from '../lib/requestId'
import { reportApiError } from '../lib/reviewGate'
import { useApiResource } from '../lib/useApiResource'
import { writingReviewEssayMessage } from '../lib/writingReview'
import { EssaySampleText } from './EssaySampleText'
import { LessonGradeDialog } from './LessonGradeDialog'
import { LoadingState } from './PageState'
import { LessonSummary } from './resources/LessonSummary'
import { ShortWritingChecklistResult } from './ShortWritingChecklistResult'
import { useLessonGrading } from './useLessonGrading'
import '../lesson-writing.css'

interface ReviewShortWritingProps {
  attemptId: string
  essay: PracticeEssay
  /** Hands the first graded essay in to decide the review; resolves once the review has been decided. */
  onDecide: () => Promise<void>
  /** The review has been decided: the prompt takes no more essays. */
  decided: boolean
  deciding: boolean
  decideError: string | null
}

/** What a rewrite costs and does, said before it is sent. */
function rewriteWarning(cost: number | null, premium: boolean): string {
  const price = premium ? 'Premium nên không mất điểm' : cost === null ? 'bài này mất điểm' : `bài này mất ${cost} điểm`
  return `Bản viết lại chỉ để luyện và nhận nhận xét: ${price}, không tính vào mastery và không thay đổi kết quả bài ôn (kết quả tính theo bài đầu tiên).`
}

/**
 * The writing step of a Writing review: one short prompt with its word range and checklist, an editor, and the checklist
 * result of the essay. The review is decided by the first graded essay, so the learner presses a separate button to hand
 * it in; until then a rewrite is only practice. Review essays are graded by the AI only. Every grading, a rewrite
 * included, costs points unless the learner has Premium, so the cost is confirmed in a dialog before anything is sent.
 */
export function ReviewShortWriting({ attemptId, essay, onDecide, decided, deciding, decideError }: ReviewShortWritingProps) {
  const grading = useLessonGrading()
  const [text, setText] = useState('')
  const [grade, setGrade] = useState<EssayGrade | null>(null)
  const [writtenText, setWrittenText] = useState('')
  const [firstPassed, setFirstPassed] = useState<boolean | null>(null)
  const [revising, setRevising] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  // The same id is kept while the text is unchanged, so retrying after a failure is graded and charged once.
  const pending = useRef<{ requestId: string; text: string } | null>(null)
  const inFlight = useRef(false)

  // An essay graded on an earlier visit is read back instead of asking the learner to pay for the prompt again.
  const [savedId] = useState(() => (essay.latest?.status === 'GRADED' ? essay.latest.id : null))
  const saved = useApiResource(`review-essay:${attemptId}:${savedId ?? 'none'}`, async () =>
    (savedId ? learningApi.getWritingSubmission(savedId) : null))
  const restoring = savedId !== null && grade === null
  const restored = restoring && saved.status === 'success' && saved.data?.status === 'GRADED' ? mapEssayGrade(saved.data) : null
  const shownGrade = grade ?? restored
  const shownText = shownGrade ? writtenText || shownGrade.essayText || '' : ''

  const words = countWords(text)
  const range = wordRangeLabel(essay.minWords, essay.maxWords ?? null)
  const check = wordCheck(words, essay.minWords, essay.maxWords ?? null)
  const canSend = text.trim() !== '' && check === 'ok'
  const wordHint = check === 'short'
    ? `Cần thêm ${(essay.minWords ?? 0) - words} từ để nộp`
    : check === 'long' ? `Dài hơn giới hạn ${words - (essay.maxWords ?? 0)} từ` : null
  const showEditor = !decided && !restoring && (shownGrade === null || revising)
  const costLabel = gradingCostLabel(grading.cost, grading.premium)
  const options = gradeOptions({ balance: grading.access.balance, cost: grading.cost ?? 0, subscription: grading.access.subscription })
  const formatLabel = essay.format ? FORMAT_LABEL[essay.format] : null
  const prompt = `Viết ngắn${formatLabel ? ` · ${formatLabel}` : ''}`

  function openSubmit() {
    if (!canSend || submitting || inFlight.current) return
    setError(null)
    // The balance is read again, so the dialog says what the learner has now.
    grading.refresh().catch(() => undefined)
    setDialogOpen(true)
  }

  async function sendToAi() {
    if (inFlight.current) return
    inFlight.current = true
    setDialogOpen(false)
    setSubmitting(true)
    setError(null)
    const request = pending.current && pending.current.text === text ? pending.current : { requestId: newRequestId(), text }
    pending.current = request
    try {
      const result = await learningApi.submitPracticeEssay(attemptId, essay.id, { requestId: request.requestId, essayText: text })
      pending.current = null
      if (result.status !== 'GRADED') {
        setError('Bài viết chưa được chấm. Bạn chưa bị trừ điểm, hãy thử nộp lại.')
        return
      }
      if (shownGrade === null) setFirstPassed(result.passed === true)
      setWrittenText(text)
      setGrade(result)
      setRevising(false)
    } catch (reason) {
      const apiError = toApiError(reason)
      reportApiError(apiError)
      setError(writingReviewEssayMessage(apiError))
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }

  function startRewrite() {
    setText(shownText)
    setError(null)
    setRevising(true)
  }

  function cancelRewrite() {
    setRevising(false)
    setError(null)
  }

  return (
    <section className="lp-short lp-wr-writing" aria-label="Viết ngắn để ôn">
      <header className="lp-short__head">
        <h3>{prompt}</h3>
      </header>

      <p className="lp-essay__prompt">{essay.prompt}</p>
      {(essay.images ?? []).map((image, index) => (
        <figure className="lp-essay-chart" key={`${image.mediaUrl}-${index}`}>
          <img src={image.mediaUrl} alt={image.altText ?? 'Hình minh họa của đề bài'} />
        </figure>
      ))}
      {range ? (
        <ul className="lp-essay__facts" aria-label="Yêu cầu của đề">
          <li>{range}</li>
        </ul>
      ) : null}
      {essay.guide?.trim() ? (
        <details className="lp-essay-sample">
          <summary>Hướng dẫn</summary>
          <LessonSummary markdown={essay.guide} />
        </details>
      ) : null}
      {(essay.checklist ?? []).length > 0 && shownGrade === null ? (
        <section className="lp-short__checklist" aria-label="Bài viết sẽ được kiểm tra">
          <h4>Bài viết sẽ được kiểm tra</h4>
          <ul>
            {(essay.checklist ?? []).map((item) => <li key={item.code}>{item.criterion}</li>)}
          </ul>
        </section>
      ) : null}
      {essay.sampleAnswer?.trim() ? (
        <details className="lp-essay-sample">
          <summary>Bài mẫu</summary>
          <EssaySampleText sample={essay.sampleAnswer} task={null} />
        </details>
      ) : null}

      {restoring && saved.status === 'loading' ? <LoadingState label="Đang tải bài viết và kết quả chấm…" /> : null}
      {restoring && saved.status !== 'loading' && restored === null ? (
        <div className="lp-error" role="alert">
          <p>Không tải được bài viết đã chấm của đề này. Hãy thử lại.</p>
          <Button className="lp-btn" onClick={saved.reload} type="button">Thử lại</Button>
        </div>
      ) : null}

      {shownGrade ? (
        <ShortWritingChecklistResult grade={shownGrade} checklist={essay.checklist ?? []} essayText={shownText} />
      ) : null}

      {showEditor ? (
        <div className="lp-short__editor">
          <label className="lp-essay__label" htmlFor={`review-essay-${essay.id}`}>Câu trả lời của bạn</label>
          <textarea
            className="lp-essay__text lp-short__text"
            disabled={submitting}
            id={`review-essay-${essay.id}`}
            onChange={(event) => setText(event.target.value)}
            placeholder="Viết câu trả lời của bạn ở đây…"
            spellCheck
            value={text}
          />
          {submitting ? (
            <AiWaitPanel compact hint="AI đang đọc bài viết và chấm. Đừng đóng trang này." note={essayWaitNote} title="Đang chấm bài viết" />
          ) : null}
          <p className="lp-wr-cost" role="note">
            <ShieldCheck aria-hidden="true" size={16} />
            {grading.premium
              ? 'Chấm bằng AI miễn phí với Premium.'
              : grading.cost === null ? 'Mỗi lần chấm bằng AI mất điểm (Premium miễn phí).' : `Mỗi lần chấm bằng AI mất ${grading.cost} điểm (Premium miễn phí).`}
            {' '}Bài đầu tiên quyết định kết quả bài ôn.
          </p>
          <footer className="lp-short__foot">
            <p className={`lp-essay__count${wordHint ? ' is-short' : ''}`} aria-live="polite">{`Số từ: ${words}`}</p>
            {wordHint ? <p className="lp-essay__count is-short" role="status">{wordHint}</p> : null}
            {revising ? <Button className="lp-btn" disabled={submitting} onClick={cancelRewrite} type="button">Hủy viết lại</Button> : null}
            <Button className="lp-btn lp-btn--accent" disabled={!canSend || submitting} onClick={openSubmit} type="button">
              {submitting ? <Loader2 aria-hidden="true" className="lp-spin" size={16} /> : null}
              {revising ? 'Nộp bản viết lại' : 'Nộp bài'}
            </Button>
          </footer>
        </div>
      ) : null}

      {shownGrade && !revising && !decided ? (
        <div className="lp-wr-decide">
          <p className="lp-essay__count">
            {firstPassed === null
              ? 'Kết quả bài ôn tính theo bài viết đầu tiên của đề này.'
              : firstPassed
                ? 'Bài viết đầu tiên đạt. Chốt kết quả để hoàn thành bài ôn.'
                : 'Bài viết đầu tiên chưa đạt. Chốt kết quả để chuyển sang bước tiếp theo.'}
          </p>
          <div className="lp-short__revise">
            <Button className="lp-btn lp-btn--accent" disabled={deciding || submitting} onClick={() => void onDecide()} type="button">
              {deciding ? <Loader2 aria-hidden="true" className="lp-spin" size={16} /> : null}
              {deciding ? 'Đang chốt…' : 'Chốt kết quả bài ôn'}
            </Button>
            <Button className="lp-btn" disabled={deciding || submitting} onClick={startRewrite} type="button">
              <RotateCcw aria-hidden="true" size={16} />
              {costLabel ? `Viết lại để luyện · ${costLabel}` : 'Viết lại để luyện'}
            </Button>
          </div>
          <p className="lp-essay__count">Viết lại cũng mất điểm và không thay đổi kết quả bài ôn.</p>
          {decideError ? (
            <p className="lp-error" role="alert">
              <CircleAlert aria-hidden="true" size={16} /> {decideError}
            </p>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p className="lp-error" role="alert">
          <CircleAlert aria-hidden="true" size={16} /> {error}
        </p>
      ) : null}

      {dialogOpen ? (
        <LessonGradeDialog
          canChooseTeacher={false}
          context={`${prompt} · Bài ôn`}
          costLabel={costLabel}
          onAi={() => void sendToAi()}
          onClose={() => setDialogOpen(false)}
          onTeacher={() => undefined}
          options={options}
          premium={grading.premium}
          warning={revising ? rewriteWarning(grading.cost, grading.premium) : null}
        />
      ) : null}
    </section>
  )
}
