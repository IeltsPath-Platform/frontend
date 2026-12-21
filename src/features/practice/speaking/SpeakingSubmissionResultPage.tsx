import { Link, useNavigate, useParams } from 'react-router-dom'
import { ExaminerFallbackActions } from '../ExaminerFallbackActions'
import { AlertTriangle, ArrowRight, Check, CheckCircle2, ChevronDown, Mic, X } from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { AiReferenceNote } from '@/components/AiReferenceNote'
import { reloadSessionPoints } from '@/features/auth/authSession'
import { KeyActivationDialog } from '@/features/home/components/KeyActivationDialog'
import type { Subscription } from '@/features/home/accessApi'
import type { ActivationProduct } from '@/features/home/pricingData'
import { BandLimitNotice } from '@/features/practice/components/BandLimitNotice'
import { hasActivePremium } from '@/features/practice/writing/gradeOptions'
import { useWritingWallet } from '@/features/practice/writing/useWritingWallet'
import { PremiumPlansDialog } from '../components/PremiumPlansDialog'
import { PronunciationBreakdown } from './PronunciationBreakdown'
import { commentBlocks, splitComment, type CommentBlock } from './speakingCommentBlocks'
import { parseWeakness, type WeaknessToken } from './speakingWeakness'
import { SpeakingExaminerResult } from './SpeakingExaminerResult'
import { MyRecordings } from './MyRecordings'
import { Button } from '@/components/ui/button'
import { SpeakingWaitingPanel } from './SpeakingWaitingPanel'
import { ReportAiResult } from '@/features/ai-result-report/ReportAiResult'
import { useSpeakingSubmissionResult } from './useSpeakingSubmissionResult'
import {
  averageBand, bandComment, groupErrors, parseSpeakingResult, soleWeakestCriterion, summaryLine, weakestCriterion,
  type ResultCriterion, type SpeakingResultView,
} from './speakingResultView'
import './speaking-result.css'

const CATALOG_PATH = '/practice-tests?skill=speaking'

/** The states in which the grade is still being made: the waiting screen is shown. */
const WORKING = new Set(['UPLOADING', 'QUEUED', 'ANALYZING', 'GRADING', 'PAYMENT_PENDING', 'FAILED_RETRYABLE'])

function formatBand(band: number | null) { return band === null ? '—' : band.toFixed(1) }

/** Words in order: plain words as they are, quoted words in quotation marks and a heavier weight. */
function Tokens({ tokens }: { tokens: WeaknessToken[] }) {
  return <>{tokens.map((token, index) => <Fragment key={index}>
    {index > 0 && (token.kind === 'quote' && tokens[index - 1].kind === 'quote' ? ', ' : ' ')}
    {token.kind === 'quote' ? <q>{token.text}</q> : token.text}
  </Fragment>)}</>
}

/** The wrong words beside their corrections, when both are only quotes and there is one correction for each. */
function pairsOf(wrong: WeaknessToken[], fix: WeaknessToken[]) {
  const onlyQuotes = [...wrong, ...fix].every((token) => token.kind === 'quote')
  if (!onlyQuotes || wrong.length === 0 || wrong.length !== fix.length) return null
  return wrong.map((token, index) => ({ wrong: token.text, fix: fix[index].text }))
}

/**
 * One weakness as a row: closed it shows the kind of mistake and the wrong words, open it shows each wrong phrase next to its
 * correction, then the rule and the exercise. A weakness written without the labels (see parseWeakness) shows what it has.
 * The grader lists the weaknesses by what they cost the band, so the first one is marked as the one to fix first.
 */
function WeaknessItem({ text, first }: { text: string; first: boolean }) {
  const view = parseWeakness(text)
  const lead = view.title !== ''
  const hasFix = view.fix.length > 0 || view.rule.length > 0 || view.practice.length > 0
  const head = <>
    <span className="sres-weak__title">{lead ? view.title : <Tokens tokens={view.body} />}</span>
    {first && <em className="sres-weak__first">Sửa trước</em>}
    {lead && view.body.length > 0 && <span className="sres-weak__peek"><Tokens tokens={view.body} /></span>}
  </>
  if (!hasFix) return <li className="sres-weak"><div className="sres-weak__head">{head}</div></li>
  const pairs = lead ? pairsOf(view.body, view.fix) : null
  // With several weaknesses the page would be long, so each opens for its details; the first, the one to fix first, is open
  // on arrival.
  return <li className="sres-weak">
    <details open={first || undefined}>
      <summary className="sres-weak__head">{head}<ChevronDown className="sres-weak__chevron" size={18} aria-hidden="true" /></summary>
      <div className="sres-weak__more">
        {pairs && <ul className="sres-pairs" aria-label="Câu sai và cách sửa">{pairs.map((pair, index) => <li key={index}>
          <del>{pair.wrong}</del><ArrowRight size={16} aria-hidden="true" /><ins>{pair.fix}</ins>
        </li>)}</ul>}
        <dl>
          {!pairs && lead && view.body.length > 0 && <div><dt>Bạn nói</dt><dd><Tokens tokens={view.body} /></dd></div>}
          {!pairs && view.fix.length > 0 && <div className="sres-weak__fix"><dt>Nên nói</dt><dd><Tokens tokens={view.fix} /></dd></div>}
          {view.rule.length > 0 && <div><dt>Quy tắc</dt><dd><Tokens tokens={view.rule} /></dd></div>}
          {view.practice.length > 0 && <div><dt>Luyện</dt><dd><Tokens tokens={view.practice} /></dd></div>}
        </dl>
      </div>
    </details>
  </li>
}

/** Paragraphs and numbered lists, as commentBlocks cut them. */
function Blocks({ blocks, className }: { blocks: CommentBlock[]; className: string }) {
  return <div className={`${className} sres-text`}>
    {blocks.map((block, index) => block.kind === 'p'
      ? <p key={index}>{block.text}</p>
      : <ol key={index}>{block.items.map((item, position) => <li key={position}>{item}</li>)}</ol>)}
  </div>
}

/** Feedback text as paragraphs and numbered lists instead of one block of text (see commentBlocks). */
function FormattedText({ text, className }: { text: string; className: string }) {
  return <Blocks blocks={commentBlocks(text)} className={className} />
}

/**
 * The open criterion. Headings, space and hairlines tell its parts apart instead of a box around each: what holds the learner
 * at this band beside the way to the next one, then the mistakes to fix, and last the quotes, which mostly repeat the mistakes.
 */
function CriterionPanel({ item }: { item: ResultCriterion }) {
  const { diagnosis, next } = splitComment(item.comment)
  const aside = next !== null || item.strengths.length > 0
  if (!item.comment && !aside && item.weaknesses.length === 0 && item.evidence.length === 0) {
    return <p className="sres-muted">Chưa có nhận xét chi tiết cho tiêu chí này.</p>
  }
  return <>
    {(diagnosis.length > 0 || aside) && <div className="sres-crit__top">
      {diagnosis.length > 0 && <section>
        <h4>Điều đang giữ bạn ở band này</h4>
        <Blocks blocks={diagnosis} className="sres-crit__text" />
      </section>}
      {aside && <div className="sres-crit__aside">
        {next && <section className="sres-crit__goal">
          <h4>Để lên band {next.band}</h4>
          <Blocks blocks={next.blocks} className="sres-crit__text" />
        </section>}
        {item.strengths.length > 0 && <section>
          <h4>Điểm tốt</h4>
          <ul className="sres-crit__good" aria-label="Điểm tốt">{item.strengths.map((point, index) =>
            <li key={index}><Check size={16} aria-hidden="true" /><span>{point}</span></li>)}</ul>
        </section>}
      </div>}
    </div>}
    {item.weaknesses.length > 0 && <section>
      <h4>Cần cải thiện <small>{item.weaknesses.length}</small></h4>
      <ul className="sres-weaks" aria-label="Cần cải thiện">{item.weaknesses.map((point, index) =>
        <WeaknessItem key={index} text={point} first={index === 0 && item.weaknesses.length > 1} />)}</ul>
    </section>}
    {item.evidence.length > 0 && <details className="sres-quotes" open={item.weaknesses.length === 0 || undefined}>
      <summary>Trích từ bài của bạn <small>{item.evidence.length}</small><ChevronDown className="sres-weak__chevron" size={18} aria-hidden="true" /></summary>
      <ul>{item.evidence.map((entry, index) => <li key={index}><q>{entry.quote}</q>{entry.note && <span>{entry.note}</span>}</li>)}</ul>
    </details>}
  </>
}

function Notice({ tone, icon, title, children }: { tone: 'wait' | 'warn' | 'stop'; icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return <section className={`sres-notice sres-notice--${tone}`} role={tone === 'wait' ? 'status' : 'alert'}>
    <span className="sres-notice__icon" aria-hidden="true">{icon}</span>
    <div><h2>{title}</h2>{children}</div>
  </section>
}

/** Shown instead of the result when the answers were not spoken in English: there is nothing to mark. */
function NotEnglishNotice() {
  return <Notice tone="warn" icon={<AlertTriangle size={20} />} title="Bài nói này không phải tiếng Anh">
    <p>Hệ thống nhận thấy có câu trả lời không phải tiếng Anh nên không thể chấm phát âm và các tiêu chí Speaking.</p>
    <p>Bạn hãy ghi âm lại và trả lời bằng tiếng Anh nhé.</p>
  </Notice>
}

function BandCard({ view }: { view: SpeakingResultView }) {
  const shown = view.overallBand ?? averageBand(view.criteria)
  return <section className="sres-band" aria-label="Band Speaking">
    <p>{view.label}</p>
    <strong>{formatBand(shown)}</strong>
    <small>{view.overallBand !== null ? 'Band tổng' : 'Trung bình các tiêu chí (band tổng hiện khi đủ ba part)'}</small>
    {shown !== null && <p className="sres-band__note">{bandComment(shown)}</p>}
  </section>
}

function CriteriaCard({ view }: { view: SpeakingResultView }) {
  const worst = soleWeakestCriterion(view.criteria)
  return <section className="sres-card" aria-label="Điểm từng tiêu chí">
    <header><h2>Điểm từng tiêu chí</h2><span>Thang 0–9</span></header>
    {view.criteria.map((item) => <div className="sres-row" key={item.code}>
      <span>{item.name}{worst?.code === item.code && <em className="sres-badge">Cần cải thiện nhất</em>}</span>
      <i className="sres-bar"><u style={{ width: `${((item.band ?? 0) / 9) * 100}%` }} /></i>
      <b>{formatBand(item.band)}</b>
    </div>)}
    {view.summary && <FormattedText text={view.summary} className="sres-summary" />}
  </section>
}

function NextSteps({ view }: { view: SpeakingResultView }) {
  if (view.focus.length === 0 && !view.personalNote && view.studyPlan.length === 0) return null
  return <section className="sres-card sres-next" aria-label="Gợi ý cải thiện">
    <header><h2>Nên làm gì tiếp theo</h2></header>
    {view.personalNote && <FormattedText text={view.personalNote} className="sres-summary" />}
    <div className="sres-steps__cols">
      {view.focus.length > 0 && <div className="sres-steps__group">
        <h3 className="sres-steps__label">Trọng tâm cải thiện</h3>
        <ul className="sres-steps">{view.focus.map((item, index) => <li key={index}>{item}</li>)}</ul>
      </div>}
      {view.studyPlan.length > 0 && <div className="sres-steps__group">
        <h3 className="sres-steps__label sres-steps__label--plan">Kế hoạch luyện tập</h3>
        <ul className="sres-steps sres-steps--plan">{view.studyPlan.map((item, index) => <li key={index}>{item}</li>)}</ul>
      </div>}
    </div>
  </section>
}
/** The three speech scores of the Pronunciation bar, which has no model groups of its own to fill its panel. */
type ScoreTile = { label: string; value: string }

/**
 * The four criteria as bars. A closed bar already says the main thing (score, one line; the card above draws the scores); the weakest criterion is
 * open on arrival and opening another closes it, so the page stays short and the learner sees first what to fix.
 */
function CriteriaAccordion({ criteria, tiles }: { criteria: ResultCriterion[]; tiles: ScoreTile[] }) {
  const worst = soleWeakestCriterion(criteria)
  const [open, setOpen] = useState<string | null>(weakestCriterion(criteria)?.code ?? criteria[0]?.code ?? null)
  const clicked = useRef(false)
  // Opening a criterion closes the one that was open, and that one may be above it and long: the bar the learner pressed
  // jumps up (or down) out of view. After a press the opened bar is brought to the top of the screen so its text is read from the start.
  useEffect(() => {
    if (!clicked.current || open === null) return
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(`sres-bar-${open}`)?.scrollIntoView?.({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })
  }, [open])
  return <>
    <p className="sres-acc__hint">Bấm vào từng tiêu chí để xem chi tiết</p>
    <div className="sres-acc">{criteria.map((item) => {
      const isOpen = open === item.code
      const isWorst = worst?.code === item.code
      const showTiles = item.code === 'PR' && tiles.length > 0
      return <article key={item.code} className={`sres-acc__item${isWorst ? ' is-worst' : ''}${isOpen ? ' is-open' : ''}`}>
        <h3>
          <button type="button" id={`sres-bar-${item.code}`} aria-expanded={isOpen} aria-controls={`sres-panel-${item.code}`}
            onClick={() => { clicked.current = true; setOpen(isOpen ? null : item.code) }}>
            <span className="sres-acc__band" aria-label={`Band ${formatBand(item.band)}`}>{formatBand(item.band)}</span>
            <span className="sres-acc__head">
              <span className="sres-acc__name">{item.name}<small>{item.code}</small>
                {isWorst && <em className="sres-badge">Cần cải thiện nhất</em>}
                {item.limited && <em className="sres-badge sres-badge--warn">Đã giới hạn band</em>}</span>
              <span className="sres-acc__line">{summaryLine(item.comment)}</span>
            </span>
            {showTiles && <span className="sres-acc__tiles">{tiles.map((tile) => <span key={tile.label}><small>{tile.label}</small><b>{tile.value}</b></span>)}</span>}
            <ChevronDown className="sres-acc__chevron" size={20} aria-hidden="true" />
          </button>
        </h3>
        {isOpen && <div id={`sres-panel-${item.code}`} role="region" aria-labelledby={`sres-bar-${item.code}`} className="sres-acc__panel">
          <CriterionPanel item={item} />
        </div>}
      </article>
    })}</div>
  </>
}
function scoreOf(value: number | null) { return value === null ? '—' : value.toFixed(0) }

function pronunciationTiles(view: SpeakingResultView): ScoreTile[] {
  const { metrics } = view
  return [
    { label: 'Chính xác', value: scoreOf(metrics.accuracy) },
    { label: 'Trôi chảy', value: scoreOf(metrics.fluency) },
    { label: 'Phát âm', value: scoreOf(metrics.pronunciation) },
  ]
}

function Metrics({ view }: { view: SpeakingResultView }) {
  const { metrics } = view
  const cells: [string, string][] = [
    ['Từ / phút', metrics.wordsPerMinute === null || metrics.wordsPerMinute === 0 ? '—' : metrics.wordsPerMinute.toFixed(0)],
    ['Quãng ngắt dài', metrics.longPauses === null ? '—' : String(metrics.longPauses)],
  ]
  return <section className="sres-metrics" aria-label="Số đo từ giọng nói">
    <dl>{cells.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {view.weakWords.length > 0 && <div className="sres-words"><span>Từ phát âm cần luyện</span>
      <ul>{view.weakWords.map((entry, index) => <li key={index}>{entry.word}</li>)}</ul></div>}
  </section>
}
/** How this learner can have a teacher grade the next answer: `plans` needs Premium first, `choose` has it already. */
type TeacherAdvice = 'plans' | 'choose' | null

/** AI marks are practice figures: said once, clearly, with the way to a teacher's marking where there is one. */
function ReferenceNote({ lowQuality, teacher, onOpenPlans }: { lowQuality: boolean; teacher: TeacherAdvice; onOpenPlans: () => void }) {
  return <AiReferenceNote
    detail={lowQuality ? 'Lần ghi âm này khó nhận dạng nên độ chính xác có thể thấp hơn.' : undefined}
    advice={teacher === 'plans'
      ? <>Muốn nhận xét chính xác và chi tiết hơn, hãy đăng ký gói <strong>Premium</strong> để được chọn giáo viên chấm khi gửi bài luyện.</>
      : teacher === 'choose' ? 'Muốn nhận xét chính xác và chi tiết hơn, lần gửi bài sau hãy chọn giáo viên chấm.' : undefined}
    action={teacher === 'plans' ? { label: 'Xem gói Premium', onClick: onOpenPlans } : undefined}
  />
}
function Result({ view, teacher, onOpenPlans }: { view: SpeakingResultView; teacher: TeacherAdvice; onOpenPlans: () => void }) {
  return <>
    <ReferenceNote lowQuality={view.transcriptWarning !== ''} teacher={teacher} onOpenPlans={onOpenPlans} />
    <BandLimitNotice messages={view.bandLimits} className="sres-alert" />
    <div className="sres-dash">
      <BandCard view={view} />
      <CriteriaCard view={view} />
      <NextSteps view={view} />
    </div>
    <Metrics view={view} />
    <h2 className="sres-h2">Chi tiết theo từng tiêu chí</h2>
    <CriteriaAccordion criteria={view.criteria} tiles={pronunciationTiles(view)} />
    {view.transcripts.some((entry) => entry.words.length > 0) && <>
      <h2 className="sres-h2">Phát âm từng từ, từng âm</h2>
      <PronunciationBreakdown view={view} />
    </>}
    {view.partNotes.length > 0 && <section className="sres-card" aria-label="Nhận xét theo part">
      <header><h2>Nhận xét theo part</h2></header>
      {view.partNotes.map((entry, index) => <p key={index} className="sres-part"><b>Part {entry.partNo}</b><span>{entry.note}</span></p>)}
    </section>}
    {view.errors.length > 0 && <>
      <h2 className="sres-h2">Lỗi nên sửa</h2>
      <section className="sres-errors" aria-label="Lỗi nên sửa">{groupErrors(view.errors).map((group) => <article key={group.name}>
        <h3>{group.name}<small>{group.items.length} chỗ</small></h3>
        <ul>{group.items.map((entry, index) => <li key={index}>
          <blockquote><q>{entry.excerpt}</q>{entry.partNo !== null && <small>Part {entry.partNo}</small>}</blockquote>
          {entry.suggestion && <p><b>Cách sửa:</b> {entry.suggestion}</p>}
        </li>)}</ul>
      </article>)}</section>
    </>}
    {view.transcripts.length > 0 && <>
      <h2 className="sres-h2">Bản chép lời</h2>
      <section className="sres-transcripts" aria-label="Bản chép lời">{view.transcripts.map((entry, index) => <details key={index}>
        <summary>Part {entry.partNo} · câu {entry.questionNo}{entry.question && <span>{entry.question}</span>}</summary>
        <p>{entry.transcript || 'Không nhận dạng được lời nói trong câu này.'}</p>
      </details>)}</section>
    </>}
  </>
}
/**
 * The graded result with the plans and key dialogs it opens; the page, a lesson and a test report all show it. A test
 * passes `teacherChoice={false}`: its learner cannot choose a teacher, who only grades what the AI failed to.
 */
export function SpeakingResultDetail({ view, teacherChoice = true }: { view: SpeakingResultView; teacherChoice?: boolean }) {
  const wallet = useWritingWallet()
  const { checkAccess } = wallet
  // Undefined until it is read, or when it cannot be read: nothing is offered then, since it could be wrong.
  const [subscription, setSubscription] = useState<Subscription | null>()
  useEffect(() => {
    if (!teacherChoice) return
    let live = true
    void checkAccess().then((access) => { if (live) setSubscription(access.subscription) })
    return () => { live = false }
  }, [teacherChoice, checkAccess])
  const teacher = !teacherChoice || subscription === undefined ? null : hasActivePremium(subscription) ? 'choose' : 'plans'
  const [plansOpen, setPlansOpen] = useState(false)
  const [keyProduct, setKeyProduct] = useState<ActivationProduct | null>(null)
  // The words and sound scores of speech that was not English are guesses of an English recogniser: they are not shown.
  if (view.notEnglish) return <NotEnglishNotice />
  return <>
    <Result view={view} teacher={teacher} onOpenPlans={() => setPlansOpen(true)} />
    <PremiumPlansDialog open={plansOpen} onClose={() => setPlansOpen(false)}
      onChoose={(product) => { setPlansOpen(false); setKeyProduct(product) }} />
    <KeyActivationDialog product={keyProduct} isLoggedIn={wallet.isLoggedIn} client={wallet.client}
      onActivated={(result) => { wallet.onActivated(result); void checkAccess().then((access) => setSubscription(access.subscription)) }}
      onClose={() => setKeyProduct(null)} returnFocus={() => undefined} />
  </>
}

/** The page of a submission opened by its own address. */
export function SpeakingSubmissionResultPage() {
  const { submissionId = '' } = useParams()
  return <SpeakingResultScreen submissionId={submissionId} />
}

/**
 * The result of one submission: the waiting screen while it is graded, then the result, all in the same place. The review
 * page shows this in itself after the answers are sent, so the learner is not taken to another page to wait. `justSent`
 * says the server has just taken the answers, so the wait starts at the speech analysis before the first status is read.
 */
export function SpeakingResultScreen({ submissionId, justSent = false, onRetryAnswer }: { submissionId: string; justSent?: boolean; onRetryAnswer?: () => void }) {
  const navigate = useNavigate()
  const { submission, error, short, retry } = useSpeakingSubmissionResult(submissionId)
  const status = submission?.status
  const view = status === 'GRADED' && submission?.result ? parseSpeakingResult(submission.result) : null
  const working = status !== undefined && WORKING.has(status)
  // The points of an AI grade are taken when it is done: the balance in the page header is read again then.
  useEffect(() => {
    if (status === 'GRADED') void reloadSessionPoints()
  }, [status])
  const retryAnswer = onRetryAnswer ?? (() => {
    if (submission) navigate(`/practice/speaking/review/${submission.packageVersionId}?parts=${[...new Set(submission.recordings.map((recording) => recording.sectionId))].join(',')}`)
  })

  // The answer of a teacher has its own, wider page with a soft background; the AI result keeps the flat one.
  const teacher = status === 'AWAITING_EXAMINER'
  return <div className={`sres-page${teacher ? ' sres-page--teacher' : ''}`}>
    <header className="sres-top">
      <Link className="sres-exit" to={CATALOG_PATH} aria-label="Về danh mục Speaking"><X size={16} aria-hidden="true" /></Link>
      <span><Mic size={16} aria-hidden="true" /> Bài luyện Speaking</span>
    </header>
    <main className={`sres-main${view ? ' sres-main--graded' : ' sres-main--state'}${teacher ? ' sres-main--teacher' : ''}`}>
      <div className="sres-titlebar"><h1>Kết quả chấm bài</h1>{view && <p className="sres-done"><CheckCircle2 size={16} aria-hidden="true" /> Đã chấm xong</p>}</div>
      {/* One panel from the first read to the last stage: a second one would start the waited time again. */}
      {((!submission && !error) || (working && !short))
        && <SpeakingWaitingPanel status={status ?? (justSent ? 'QUEUED' : undefined)} />}
      {short && <Notice tone="warn" icon={<AlertTriangle size={20} />} title="Chưa nhận được kết quả">
        <p>Số dư point hiện tại chưa đủ để nhận kết quả bài này. Bài chấm của bạn được giữ lại, bạn nạp thêm point rồi thử lại nhé.</p>
        <button type="button" onClick={retry}>Thử lại</button></Notice>}
      {status === 'NEEDS_EXAMINER' && <Notice tone="stop" icon={<AlertTriangle size={20} />} title="Hệ thống chấm đang lỗi">
        <p>Hệ thống chấm đang lỗi, vui lòng thử lại sau. Bạn không bị trừ point.</p></Notice>}
      {submission?.examinerFallbackAvailable && <ExaminerFallbackActions submissionId={submissionId} skill="SPEAKING" onSent={retry}
        onRetry={retryAnswer} />}
      {status === 'NEEDS_EXAMINER' && submission && !submission.recordings.some((recording) => recording.uploaded)
        && <Button type="button" variant="outline" onClick={retryAnswer}>Ghi âm lại</Button>}
      {submission && status === 'AWAITING_EXAMINER' && !submission.examinerFallbackAvailable && <SpeakingExaminerResult submission={submission} onReload={retry} />}
      {status === 'ABANDONED' && <Notice tone="stop" icon={<AlertTriangle size={20} />} title="Bài nộp đã dừng">
        <p>Bài này chưa được gửi đủ bản ghi nên đã dừng. Bạn có thể ghi âm và gửi lại.</p></Notice>}
      {error && <Notice tone="stop" icon={<AlertTriangle size={20} />} title="Có lỗi xảy ra"><p>{error}</p>
        <button type="button" onClick={retry}>Tải lại</button></Notice>}
      {view && <SpeakingResultDetail view={view} />}
      {view && submission && <MyRecordings submission={submission} hint="Nghe lại từng câu để đối chiếu với nhận xét. Bản ghi được lưu trong thời gian có hạn." />}
      {view && <div className="sres-report"><ReportAiResult gradedAt={submission?.createdAt} subjectType="SPEAKING_SUBMISSION" subjectId={submissionId} /></div>}
      <Link className="sres-back" to={CATALOG_PATH}>← Về danh mục Speaking</Link>
    </main>
  </div>
}
