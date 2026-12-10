import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, Circle } from 'lucide-react'
import { z } from 'zod'
import { useToast } from '@/components/toast/toastContext'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import { AdminError, AdminLoading } from '@/features/admin/components/AdminState'
import type { ErrorType } from '@/features/admin/error-types/types'
import { sourceLabel, taskLabel } from '@/features/admin/examiner-review/lib/reviewLabels'
import { CRITERIA, type CriterionKey } from '@/features/admin/examiner-review/types'
import { adminErrorMessage } from '@/features/admin/lib/adminErrors'
import { useAdminError } from '@/features/admin/lib/useAdminError'
import { useAdminResource } from '@/features/admin/lib/useAdminResource'
import { AdminPage } from '@/features/admin/pages/AdminPage'
import { claimGradingJob, completeGrading, fetchActiveErrorTypes, getGradingDraft, getGradingEssay, saveGradingDraft } from '../api/examinerGradingApi'
import { BandStepper } from '../components/BandStepper'
import { CommentBox } from '../components/CommentBox'
import { ChecklistJudging } from '../components/ChecklistJudging'
import { EssayMarkingPane } from '../components/EssayMarkingPane'
import { GradingActionBar } from '../components/GradingActionBar'
import { ShortGradingForm } from '../components/ShortGradingForm'
import { SplitPane } from '../components/SplitPane'
import { CRITERION_HINTS, CRITERION_PHRASES, OVERALL_PHRASES } from '../lib/commentPhrases'
import { usedCodes } from '../lib/annotations'
import { isSpeakingErrorCode } from '../lib/speakingCriteria'
import { BLIND_NOTE, UNSUPPORTED_NOTE, checklist, emptyComments, emptyScores, overallWorking, type Comments, type Scores } from '../lib/gradingLabels'
import { NO_CHECKLIST_NOTE, SHORT_BLIND_NOTE, restoreJudgments, type Judgments } from '../lib/shortChecklist'
import { completionSchema, draftPayloadSchema, type Annotation, type Draft, type GradingEssay } from '../types'
import '../examiner-grading.css'

const QUEUE = '/examiner/grading/writing'
/** The error kinds that apply to an essay; reading and listening strategies do not. */
const WRITING_CATEGORIES: readonly string[] = ['GRAMMAR', 'VOCABULARY', 'COHERENCE', 'TASK', 'SPELLING_NUMBER']

interface Workspace { essay: GradingEssay; draft: Draft | null; errorTypes: ErrorType[]; systemSent: boolean }

/** Taking the job comes first: the essay is only readable by the examiner who took it. */
async function loadWorkspace(jobId: string, signal: AbortSignal): Promise<Workspace> {
  const entry = await claimGradingJob(jobId)
  const [essay, draft, errorTypes] = await Promise.all([getGradingEssay(jobId, signal), getGradingDraft(jobId, signal), fetchActiveErrorTypes(signal)])
  // The catalogue shares its categories with Speaking: a Speaking code is heard in a recording, never marked in an essay.
  return { essay, draft, systemSent: entry.systemSent === true, errorTypes: errorTypes.filter((type) => type.status === 'ACTIVE' && WRITING_CATEGORIES.includes(type.category) && !isSpeakingErrorCode(type.code)) }
}

/** What the examiner had filled in when the draft was saved. Anything that does not fit the essay any more is dropped. */
function restore(draft: Draft | null, essay: GradingEssay) {
  const scores = emptyScores()
  const comments = emptyComments()
  let feedback = ''
  let annotations: Annotation[] = []
  const parsed = draftPayloadSchema.safeParse(draft?.payload)
  if (parsed.success) {
    for (const item of parsed.data.criteria ?? []) {
      const criterion = CRITERIA.find(({ key }) => key === item.criterion)
      if (criterion) { scores[criterion.key] = item.band ?? null; comments[criterion.key] = item.comment ?? '' }
    }
    feedback = parsed.data.feedback ?? ''
    annotations = (parsed.data.annotations ?? []).filter((item) => essay.essay.slice(item.start, item.end) === item.excerpt)
  }
  return { scores, comments, feedback, annotations,
    judgments: restoreJudgments(essay.taskPoints ?? [], parsed.success ? parsed.data.taskPoints : null) }
}

function Step({ done, children }: { done: boolean; children: string }) {
  return (
    <li className={done ? 'is-done' : undefined}>
      {done ? <Check aria-hidden="true" size={16} /> : <Circle aria-hidden="true" size={16} />}
      <span>{children}</span>
      <span className="adm-sr-only">{done ? ' (xong)' : ' (chưa xong)'}</span>
    </li>
  )
}

function GradingForm({ jobId, essay, draft, errorTypes }: { jobId: string; essay: GradingEssay; draft: Draft | null; errorTypes: ErrorType[] }) {
  const [initial] = useState(() => restore(draft, essay))
  const [judgments, setJudgments] = useState<Judgments>(initial.judgments)
  const [scores, setScores] = useState<Scores>(initial.scores)
  const [comments, setComments] = useState<Comments>(initial.comments)
  const [feedback, setFeedback] = useState(initial.feedback)
  const [annotations, setAnnotations] = useState<Annotation[]>(initial.annotations)
  const [busy, setBusy] = useState<'save' | 'complete' | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [, setError] = useAdminError()
  const { toast } = useToast()
  const navigate = useNavigate()

  // The overall band is worked out from the four criteria, never chosen: a saved draft keeps the criteria, not a band of its own.
  const working = overallWorking(scores)
  const band = working?.band ?? null
  const check = checklist(scores, comments, feedback)
  const taskItems = essay.taskPoints ?? []
  const taskPoints = taskItems.map((item) => ({ code: item.code, judgment: judgments[item.code] ?? null }))
  const pointMessage = 'Hãy chọn Đạt hoặc Chưa đạt cho mọi KP của đề.'
  const pointForm = useFormErrors(z.object({ taskPoints: z.array(z.object({ code: z.guid(),
    judgment: z.enum(['PASS', 'FAIL'], { error: pointMessage }),
  })).length(taskItems.length, pointMessage) }), { taskPoints })
  const taskPayload = taskItems.length > 0 ? { taskPoints } : {}

  const criteria = () => CRITERIA.map(({ key }) => ({ criterion: key, band: scores[key], comment: comments[key] }))

  async function saveDraft() {
    if (busy) return
    setBusy('save')
    setError(null)
    try {
      await saveGradingDraft(jobId, { band, criteria: criteria(), feedback, annotations, errorCodes: usedCodes(annotations), ...taskPayload })
      toast({ title: 'Thành công', description: 'Đã lưu nháp.', tone: 'success' })
    } catch (reason) {
      setError(adminErrorMessage(reason))
    } finally {
      setBusy(null)
    }
  }

  async function complete() {
    if (busy) return
    if (!pointForm.validate()) { setConfirming(false); return }
    const body = completionSchema.safeParse({ band, criteria: criteria(), errorCodes: usedCodes(annotations), feedback, annotations, ...taskPayload })
    if (!body.success) {
      setValidationError('Mỗi band phải từ 0 đến 9, theo bước 0,5, và mọi tiêu chí cần có nhận xét.')
      setConfirming(false)
      return
    }
    setBusy('complete')
    setValidationError(null)
    setError(null)
    try {
      await completeGrading(jobId, body.data)
      toast({ title: 'Thành công', description: 'Đã hoàn tất chấm bài. Bài vừa chấm nằm ở tab "Đã chấm".', tone: 'success' })
      navigate(QUEUE)
    } catch (reason) {
      setError(adminErrorMessage(reason))
      setConfirming(false)
      setBusy(null)
    }
  }

  function setScore(key: CriterionKey, value: number | null) {
    setScores({ ...scores, [key]: value })
  }

  const essayPane = <EssayMarkingPane annotations={annotations} errorTypes={errorTypes} essay={essay} onChange={setAnnotations} />

  const scoringPane = (
    <>
      {CRITERIA.map(({ key, label }, index) => (
        <section className="adm-card eg-criterion" key={key}>
          <header className="eg-criterion__head">
            <div className="eg-criterion__title">
              <span aria-hidden="true" className="eg-criterion__n">{index + 1}</span>
              <div>
                <h2>{label}</h2>
                <p className="eg-criterion__hint">{CRITERION_HINTS[key]}</p>
              </div>
            </div>
            <BandStepper label={`Band ${label}`} onChange={(value) => setScore(key, value)} value={scores[key]} />
          </header>
          <CommentBox
            label={`Nhận xét ${label}`}
            onChange={(value) => setComments({ ...comments, [key]: value })}
            phrases={CRITERION_PHRASES[key]}
            placeholder="Nhận xét cho tiêu chí này: điểm tốt, điểm cần sửa, ví dụ trong bài."
            value={comments[key]} />
        </section>
      ))}
      {taskItems.length > 0 ? <ChecklistJudging items={taskItems} judgments={judgments}
        onJudge={(code, judgment) => setJudgments((current) => ({ ...current, [code]: judgment }))}
        title="KP của đề" required error={pointForm.field('taskPoints').error} /> : null}
      <section className="adm-card eg-criterion eg-criterion--overall">
        <header className="eg-criterion__head">
          <div className="eg-criterion__title">
            <div>
              <h2>Điểm tổng</h2>
              <p className="eg-criterion__hint">Tự tính: trung bình 4 tiêu chí, làm tròn 0,5. Không nhập tay.</p>
            </div>
          </div>
          <output aria-label="Band tổng" className="eg-overall">{band === null ? '—' : band.toFixed(1)}</output>
        </header>
        <p className="adm-muted">
          {working === null
            ? 'Chấm đủ 4 tiêu chí, band tổng sẽ tự hiện ở đây.'
            : `(${working.bands.map((value) => value.toFixed(1)).join(' + ')}) ÷ 4 = ${Number(working.mean.toFixed(3))}, làm tròn thành ${working.band.toFixed(1)}.`}
        </p>
      </section>      <section className="adm-card">
        <h2>Nhận xét chung</h2>
        <CommentBox
          label="Nhận xét chung"
          minRows={5}
          onChange={setFeedback}
          phrases={OVERALL_PHRASES}
          placeholder="Tóm tắt cho học viên: điểm mạnh, việc nên sửa trước, cách luyện tiếp."
          value={feedback} />
      </section>
      <section className="adm-card">
        <h2>Kiểm tra trước khi hoàn tất</h2>
        <ul className="adm-eg-checklist">
          <Step done={check.allGraded}>Đã chấm đủ 4 tiêu chí</Step>
          <Step done={check.allCommented}>Mỗi tiêu chí có nhận xét</Step>
          <Step done={check.hasFeedback}>Có nhận xét chung</Step>
        </ul>
      </section>
      <GradingActionBar
        busy={busy}
        confirming={confirming}
        onAskConfirm={() => { if (pointForm.validate()) setConfirming(true) }}
        onBack={() => setConfirming(false)}
        onConfirm={() => void complete()}
        onSave={() => void saveDraft()}
        ready={check.ready} />
      {validationError && <p className="adm-field__error" role="alert">{validationError}</p>}
    </>
  )

  return <SplitPane left={essayPane} right={<div aria-label="Chấm điểm" className="eg-scoring" role="region" onChangeCapture={() => setValidationError(null)}>{scoringPane}</div>} storageKey="examiner-grading-split" />
}

function GradingWorkspace({ jobId }: { jobId: string }) {
  const workspace = useAdminResource(`grading-workspace:${jobId}`, (signal) => loadWorkspace(jobId, signal))
  const essay = workspace.data?.essay
  const short = essay?.task === 'SHORT'
  const checklistItems = essay?.checklist ?? []
  const subtitle = essay ? `${taskLabel(essay.task)} · ${sourceLabel({ attemptType: null, source: essay.source })}${workspace.data?.systemSent ? ' · Hệ thống gửi' : ''}. ${short ? SHORT_BLIND_NOTE : BLIND_NOTE}` : undefined
  const open = workspace.data && essay && !essay.attemptId ? { data: workspace.data, essay } : null
  return (
    <AdminPage actions={<Link className="adm-btn" to={QUEUE}>Danh sách bài</Link>} subtitle={subtitle} title="Chấm bài Writing">
      {workspace.status === 'loading' ? <AdminLoading /> : null}
      {workspace.status === 'error' ? <AdminError message={workspace.error!} onRetry={workspace.reload} /> : null}
      {workspace.data && essay?.attemptId ? <p className="adm-alert" role="alert">{UNSUPPORTED_NOTE}</p> : null}
      {open && short && checklistItems.length === 0 ? <p className="adm-alert" role="alert">{NO_CHECKLIST_NOTE}</p> : null}
      {open && short && checklistItems.length > 0
        ? <ShortGradingForm draft={open.data.draft} errorTypes={open.data.errorTypes} essay={open.essay} items={checklistItems} jobId={jobId} />
        : null}
      {open && !short
        ? <GradingForm draft={open.data.draft} errorTypes={open.data.errorTypes} essay={open.essay} jobId={jobId} />
        : null}
    </AdminPage>
  )
}

export function WritingGradingPage() {
  const { jobId } = useParams<{ jobId: string }>()
  const id = z.guid().safeParse(jobId)
  return id.success
    ? <GradingWorkspace jobId={id.data} key={id.data} />
    : <AdminPage title="Chấm bài Writing"><AdminError message="ID bài chấm không hợp lệ." /></AdminPage>
}
