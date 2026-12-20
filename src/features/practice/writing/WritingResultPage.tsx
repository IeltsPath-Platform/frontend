import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ExaminerFallbackActions } from '../ExaminerFallbackActions'
import { AiReferenceNote } from '@/components/AiReferenceNote'
import { SiteNavbar } from '@/components/SiteNavbar'
import { mapKnowledgeJudgments, mapStudyPoints } from '@/features/learning-path/api/learningAdapters'
import { LearnTrail } from '@/features/learning-path/components/LearnTrail'
import { ApiErrorState, PageSkeleton } from '@/features/learning-path/components/PageState'
import { HISTORY_PATH, historyTrail, readOrigin } from '@/features/learning-path/lib/resultOrigin'
import { openPracticeTab } from '@/features/learning-path/lib/practiceTab'
import { startStudyPointPractice } from '@/features/learning-path/lib/studyPointPractice'
import { useApiResource } from '@/features/learning-path/lib/useApiResource'
import '@/features/learning-path/learning-path.css'
import '@/features/learning-path/practice-essay.css'
import { ReportAiResult } from '@/features/ai-result-report/ReportAiResult'
import type { AiResultSubject } from '@/features/ai-result-report/aiResultReportApi'
import { ExaminerResult } from './ExaminerResult'
import { getWritingSubmission } from './writingApi'
import type { WritingBandLimit, WritingCriterion, WritingSubmission } from './writingApi'
import { DataChecksView, TaskChecksView } from './WritingChecks'
import { CorrectedEssay, RevisionSummary } from './WritingErrors'
import { MarkedEssay } from './MarkedEssay'
import { WritingFixList } from './WritingFixList'
import { WritingPriorities } from './WritingPriorities'
import { categoryOf, type ActiveFix } from './writingFixes'
import { errorNames, markEssay, segmentAt } from './writingResultModel'
import { WritingNextSteps } from './WritingNextSteps'
import { formatClock, loadResultContext, measureEssay, roundBand, weakestBand } from './writingText'
import { StatusArt } from '@/components/StatusArt'
import { AiWaitPanel } from '@/components/loading/AiWaitPanel'
import { stillGrading, WRITING_GRADE_POLL_MS } from './awaitWritingGrade'
import '../reading/reading-workspace.css'
import './writing-result.css'

const CATALOG_PATH = '/practice-tests?skill=writing'

const CRITERIA: Record<string, { name: string; meaning: string }> = {
  TA: { name: 'Task Achievement', meaning: 'Hoàn thành yêu cầu đề bài' },
  TR: { name: 'Task Response', meaning: 'Đáp ứng yêu cầu đề bài' },
  CC: { name: 'Coherence & Cohesion', meaning: 'Mạch lạc và liên kết' },
  LR: { name: 'Lexical Resource', meaning: 'Vốn từ vựng' },
  GRA: { name: 'Grammatical Range & Accuracy', meaning: 'Ngữ pháp' },
}

function comment(band: number) {
  if (band >= 7) return 'Bài viết rất tốt! Hãy giữ nhịp luyện tập để chạm band cao hơn.'
  if (band >= 6) return 'Bài viết khá tốt! Hãy sửa các lỗi được đánh dấu để lên band cao hơn.'
  if (band >= 5) return 'Bài viết đạt yêu cầu cơ bản. Tập trung vào tiêu chí thấp nhất để cải thiện nhanh.'
  return 'Bài viết còn nhiều điểm cần cải thiện. Hãy sửa từng vấn đề một, đừng cố sửa hết cùng lúc.'
}

/** The rubric's text for a half band only says it lies between two bands, which tells the learner nothing to do. */
const HALF_BAND_DESCRIPTOR = /^Meets every point of band/i

/** Closed, a criterion says its band and the main thing to improve; open, the rest, told apart by headings and space. */
function Criterion({ item, worst, limits, group, open }: { item: WritingCriterion; worst: boolean; limits: WritingBandLimit[]; group: string; open: boolean }) {
  const info = CRITERIA[item.code] ?? { name: item.code, meaning: '' }
  const next = item.nextBand && !HALF_BAND_DESCRIPTOR.test(item.nextBand.descriptor) ? item.nextBand : null
  const evidence = item.evidence ?? []
  return (
    <details className={`wr-acc__item${worst ? ' is-worst' : ''}`} name={group} open={open || undefined}>
      <summary>
        <span className="wr-acc__band" aria-label={`Band ${item.band.toFixed(1)}, ước tính`}>{item.band.toFixed(1)}</span>
        <span className="wr-acc__head">
          <span className="wr-acc__name">{info.name}<small>{info.meaning}</small>{worst && <em className="wr-badge">Cần cải thiện nhất</em>}</span>
          {item.improvements[0] && <span className="wr-acc__peek">{item.improvements[0]}</span>}
        </span>
        <ChevronDown aria-hidden="true" className="wr-chevron" size={20} />
      </summary>
      <div className="wr-acc__panel">
        {limits.length > 0 && <ul className="wr-limits">{limits.map((limit) => <li key={limit.reason}>{limit.message}</li>)}</ul>}
        <div className="wr-acc__cols">
          {item.improvements.length > 0 && <section>
            <h4>Cần cải thiện</h4>
            {item.improvements.map((text) => <p key={text}>{text}</p>)}
          </section>}
          {evidence.length > 0 && <section>
            <h4>Dẫn chứng trong bài</h4>
            <ul>{evidence.map((text) => <li key={text}><q>{text}</q></li>)}</ul>
          </section>}
          {item.strengths.length > 0 && <section>
            <h4>Làm tốt</h4>
            <ul className="wr-acc__good">{item.strengths.map((text) => <li key={text}><Check aria-hidden="true" size={16} /><span>{text}</span></li>)}</ul>
          </section>}
          {next && <section className="wr-acc__next">
            <h4>Để lên band {next.band.toFixed(1)}</h4>
            <p>{next.descriptor}</p>
          </section>}
        </div>
      </div>
    </details>
  )
}

/** The server keeps this many mistakes of an essay at most: a list this long may have left the later ones out. */
const MAX_LISTED_CORRECTIONS = 30

/**
 * Everything the grader found in one essay. Without a {@code submissionId} the essay is not a Writing submission of
 * its own (a test or placement essay): the actions that need one are left out. {@code reportSubject} says what the
 * learner reports when the AI result is wrong; a Writing submission is reported by its own id, a test essay is not.
 */
export function WritingResultDetail({ submission, submissionId, reportSubject, gradedAt }: {
  submission: WritingSubmission
  submissionId?: string
  reportSubject?: AiResultSubject
  /** The date the screen has for the grade, so a result past the reporting window offers no report. */
  gradedAt?: string | null
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const essayRef = useRef<HTMLElement>(null)
  const correctedRef = useRef<HTMLDetailsElement>(null)
  const context = useMemo(() => (submissionId ? loadResultContext(submissionId) : null), [submissionId])
  const reporting: AiResultSubject | null = reportSubject ?? (submissionId ? { subjectType: 'WRITING_SUBMISSION', subjectId: submissionId } : null)
  const criteria = submission.criteria ?? []
  const corrections = useMemo(() => submission.corrections ?? [], [submission.corrections])
  const essay = submission.essayText ?? ''
  const bands = criteria.map((item) => item.band)
  const weakest = weakestBand(bands)
  // Several criteria at the lowest band are not marked: a mark on most of them would not say where to start.
  const standout = bands.filter((value) => value === weakest).length === 1 ? weakest : null
  const firstOpen = Math.max(0, bands.findIndex((value) => value === weakest))
  const criteriaGroup = useId()
  const band = submission.overallBand ?? roundBand(bands)
  const metrics = useMemo(() => measureEssay(essay), [essay])
  const segments = useMemo(() => markEssay(essay, corrections), [essay, corrections])
  const tones = [...new Set(corrections.map((item) => categoryOf(item.category)))]
  const studyPoints = useMemo(() => mapStudyPoints(submission.studyPoints), [submission.studyPoints])
  const taskJudgments = useMemo(() => mapKnowledgeJudgments(submission.taskKnowledgePointJudgments), [submission.taskKnowledgePointJudgments])
  const groups = useMemo(() => submission.errorGroups ?? [], [submission.errorGroups])
  const names = useMemo(() => errorNames(corrections, groups), [corrections, groups])
  const [focus, setFocus] = useState<{ start: number; end: number } | null>(null)
  const [active, setActive] = useState<ActiveFix | null>(null)
  /** Picking a mark of the essay scrolls to its card in the list of mistakes and highlights both. */
  const pick = (number: number) => setActive((current) => ({ number, tick: (current?.tick ?? 0) + 1 }))

  /** Opens the corrected text; an essay with nothing rewritten only has the marked one to show. */
  function showCorrected() {
    const corrected = correctedRef.current
    if (corrected) corrected.open = true
    const target = corrected ?? essayRef.current
    target?.scrollIntoView({ behavior: 'smooth' })
  }

  /** Scrolls the marked essay to the first place the excerpt is written and lights that stretch up. */
  function showExcerpt(excerpt: string) {
    const segment = segmentAt(segments, essay, excerpt)
    if (!segment) return
    const start = essay.indexOf(excerpt)
    setFocus({ start, end: start + excerpt.length })
    document.getElementById(`wr-seg-${segment.start}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <>
        <div className="wr-hero">
          <section className="wr-band" aria-label="Điểm band">
            <p>Điểm band</p>
            <strong>{band.toFixed(1)}</strong>
            {bands.length > 0 && <small>Trung bình {criteria.length} tiêu chí: {(bands.reduce((a, c) => a + c, 0) / bands.length).toFixed(2)} → {band.toFixed(1)}</small>}
            <p className="wr-band-note">{comment(band)}</p>
          </section>

          <section className="wr-card" aria-label="Kết quả chấm bài">
            <header><h2>Điểm từng tiêu chí</h2><span>{context?.title ?? 'Thang 0–9'}</span></header>
            {criteria.map((item) => (
              <div className="wr-row" key={item.code}>
                <span>{CRITERIA[item.code]?.name ?? item.code}{item.band === standout && <em className="wr-badge">Cần cải thiện nhất</em>}</span>
                <i className="wr-bar"><u style={{ width: `${(item.band / 9) * 100}%` }} /></i>
                <b>{item.band.toFixed(1)}</b>
              </div>
            ))}
            {submission.summary && <p className="wr-summary">{submission.summary}</p>}
            <div className="wr-actions">
              <button type="button" className="wr-primary" onClick={showCorrected}>Xem bài đã sửa</button>
              {submissionId && <button type="button" className="wr-secondary" onClick={() => void navigate(context?.retryPath ?? CATALOG_PATH)}>Viết lại bài</button>}
              {submissionId && <Link className="wr-secondary" to={CATALOG_PATH}>Về danh mục Writing</Link>}
              {reporting && <ReportAiResult gradedAt={gradedAt} subjectType={reporting.subjectType} subjectId={reporting.subjectId} />}
              {context && <span className="wr-time">Thời gian: <b>{formatClock(context.seconds)}</b>{context.timeLimitSeconds ? ` / ${formatClock(context.timeLimitSeconds)}` : ''}</span>}
            </div>
          </section>
        </div>
        {/* Only a practice essay had the choice of a teacher; a test essay is always marked by the AI. */}
        <AiReferenceNote advice={submissionId ? 'Muốn có điểm chính xác, lần nộp sau hãy chọn giáo viên chấm.' : undefined} />

        <WritingPriorities priorities={submission.priorities ?? []} onShow={showExcerpt} />
        {submission.revision && <RevisionSummary revision={submission.revision} names={names} />}

        <section className="wr-metrics" aria-label="Số đo tự động từ bài viết">
          <p className="wr-muted">Số đo tự động từ bài viết</p>
          <div>
            <dl><dt>Số từ</dt><dd>{metrics.words}</dd></dl>
            <dl><dt>Số đoạn</dt><dd>{metrics.paragraphs}</dd></dl>
            <dl><dt>Từ/câu trung bình</dt><dd>{metrics.wordsPerSentence}</dd></dl>
            <dl><dt>Từ nối đã dùng</dt><dd>{metrics.linkingTotal}</dd><small>{metrics.linking.slice(0, 3).map((item) => `${item.word} ×${item.count}`).join(' · ') || 'chưa dùng từ nối'}</small></dl>
            <dl><dt>Từ lặp nhiều nhất</dt><dd>{metrics.mostRepeated ? `${metrics.mostRepeated.word} ×${metrics.mostRepeated.count}` : '—'}</dd><small>{metrics.mostRepeated ? 'nên đa dạng hóa' : 'không có từ lặp đáng kể'}</small></dl>
          </div>
        </section>

        <h2 className="wr-h2">Chi tiết theo từng tiêu chí</h2>
        <div className="wr-acc">
          {criteria.map((item, index) => (
            <Criterion key={item.code} group={criteriaGroup} item={item} open={index === firstOpen} worst={item.band === standout} limits={(submission.bandLimits ?? []).filter((limit) => limit.criterion === item.code)} />
          ))}
        </div>

        {submission.dataChecks && <DataChecksView checks={submission.dataChecks} onShow={showExcerpt} />}
        {submission.taskChecks && <TaskChecksView checks={submission.taskChecks} onShow={showExcerpt} />}

        <h2 className="wr-h2" id="wr-marked">Bài viết của bạn đã được đánh dấu</h2>
        {corrections.length >= MAX_LISTED_CORRECTIONS && <p className="wr-cut">Bài có nhiều lỗi nên chỉ {corrections.length} lỗi đầu tiên được đánh dấu. Những câu chưa đánh dấu vẫn có thể còn lỗi.</p>}
        <section className="wr-essay" ref={essayRef} aria-label="Bài viết đã đánh dấu">
          {tones.length > 0 && <p className="wr-legend">{tones.map((tone) => <span key={tone.label} className={`wr-mark wr-mark-${tone.tone}`}>{tone.label}</span>)}<small>Gạch chân: lỗi của cả câu. Tô nền: lỗi ở cụm từ. Bấm vào để xem giải thích.</small></p>}
          {segments.length === 0 && <p className="wr-muted">Không còn bản bài viết để hiển thị.</p>}
          <MarkedEssay activeNumber={active?.number} focus={focus} onPick={pick} segments={segments} />
        </section>

        {corrections.length > 0 && <WritingFixList active={active} corrections={corrections} errorGroups={groups} />}
        <CorrectedEssay essay={essay} corrections={corrections} incomplete={corrections.length >= MAX_LISTED_CORRECTIONS} ref={correctedRef} />

        <WritingNextSteps
          backTo={`${location.pathname}${location.search}`}
          points={studyPoints}
          judgments={taskJudgments}
          submissionId={submissionId}
          // A new tab keeps this long page where the learner is reading; only a blocked tab opens the set here.
          onPractise={(point) => startStudyPointPractice(point, `${location.pathname}${location.search}`, (path, options) => {
            if (!openPracticeTab(path, options.state)) void navigate(path, options)
          }, 'Kết quả bài viết')}
        />

        {submission.sampleAnswer && (
          <details className="wr-sample">
            <summary>Xem bài mẫu</summary>
            <p>{submission.sampleAnswer}</p>
          </details>
        )}
    </>
  )
}

function Graded({ submission, submissionId }: { submission: WritingSubmission; submissionId: string }) {
  const location = useLocation()
  const origin = useMemo(() => readOrigin(location.search), [location.search])
  return (
    <div className="wr-page">
      <SiteNavbar activePath={HISTORY_PATH} />
      <main className="wr-main">
        <LearnTrail items={historyTrail('Kết quả bài viết', origin)} />
        <WritingResultDetail submission={submission} submissionId={submissionId} />
      </main>
    </div>
  )
}

/** The grade of a Writing essay: band, the four criteria, measures from the text and the essay marked up. */
export function WritingResultPage() {
  const navigate = useNavigate()
  const { submissionId = '' } = useParams()
  const resource = useApiResource(`writing-result:${submissionId}`, () => getWritingSubmission(submissionId))
  const { data, status, reload } = resource
  // What was read last stays on screen when a later read fails, so a short outage does not end the wait.
  const [read, setRead] = useState<{ id: string; submission: WritingSubmission } | null>(null)
  if (data && data !== read?.submission) setRead({ id: submissionId, submission: data })
  const submission = data ?? (read?.id === submissionId ? read.submission : null)
  // The server grades in the background: an essay opened before its grade is ready is read again until it is.
  useEffect(() => {
    if (!submission || !stillGrading(submission)) return
    const timer = window.setTimeout(reload, WRITING_GRADE_POLL_MS)
    return () => window.clearTimeout(timer)
  }, [submission, status, reload])

  if (!submission) {
    if (status === 'loading') return <PageSkeleton label="Đang tải kết quả chấm bài…" variant="article" />
    return resource.error ? <ApiErrorState error={resource.error} onRetry={reload} /> : null
  }
  if (submission.status === 'AWAITING_EXAMINER' && !submission.examinerFallbackAvailable) return <ExaminerResult submission={submission} submissionId={submissionId} onReload={reload} />
  if (stillGrading(submission)) {
    return (
      <main className="reading-practice-page">
        <AiWaitPanel title="Đang chấm bài viết" hint="Kết quả sẽ tự hiện khi chấm xong. Bạn có thể rời trang và xem lại sau trong Lịch sử nộp bài." />
      </main>
    )
  }
  if (submission.status === 'PAYMENT_PENDING') {
    return (
      <main className="reading-practice-page">
        <StatusArt
          kind="empty"
          message={submission.code === 'INSUFFICIENT_POINTS'
            ? 'Bài viết đã chấm xong nhưng bạn chưa đủ điểm để nhận kết quả. Nạp thêm điểm rồi bấm Thử lại.'
            : 'Bài viết đã chấm xong nhưng chưa trừ được điểm. Hãy thử lại sau ít phút.'}
          page
          title="Chưa nhận được kết quả"
        >
          <button className="home-orange-cta" onClick={reload} type="button">Thử lại</button>
        </StatusArt>
      </main>
    )
  }
  if (submission.status !== 'GRADED') {
    return (
      <main className="reading-practice-page">
        <StatusArt
          kind="empty"
          message={`Bài này chưa được chấm xong${submission.failureCode ? ` (${submission.failureCode})` : ''}. Point chỉ bị trừ khi chấm thành công.`}
          page
          title="Bài viết chưa có điểm"
        >
          <Link className="home-orange-cta" to={CATALOG_PATH}>Về danh mục Writing</Link>
          {submission.examinerFallbackAvailable && <ExaminerFallbackActions submissionId={submissionId} skill="WRITING"
            onRetry={submission.status === 'FAILED' ? () => void navigate(loadResultContext(submissionId)?.retryPath ?? CATALOG_PATH) : undefined}
            onSent={reload} />}
        </StatusArt>
      </main>
    )
  }
  return <Graded submission={submission} submissionId={submissionId} />
}
