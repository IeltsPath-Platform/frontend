import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, Circle } from 'lucide-react'
import { z } from 'zod'
import { AdminError, AdminLoading } from '@/features/admin/components/AdminState'
import { sourceLabel } from '@/features/admin/examiner-review/lib/reviewLabels'
import { adminErrorMessage } from '@/features/admin/lib/adminErrors'
import { useAdminResource } from '@/features/admin/lib/useAdminResource'
import { AdminPage } from '@/features/admin/pages/AdminPage'
import type { ErrorType } from '@/features/admin/error-types/types'
import { claimGradingJob, completeGrading, fetchActiveErrorTypes, getGradingDraft, getGradingSpeaking, saveGradingDraft } from '../api/examinerGradingApi'
import { BandStepper } from '../components/BandStepper'
import { CommentBox } from '../components/CommentBox'
import { PromptCard } from '../components/PromptCard'
import { RecordingPlayer } from '../components/RecordingPlayer'
import { SpeakingErrorPicker } from '../components/SpeakingErrorPicker'
import { SplitPane } from '../components/SplitPane'
import { BLIND_NOTE, UNSUPPORTED_NOTE, timeOfDay } from '../lib/gradingLabels'
import { MAX_FIX_FIRST, NOTE_LIMITS, type SpeakingNote } from '@/features/practice/speaking/speakingNotes'
import {
  SPEAKING_CRITERIA, SPEAKING_OVERALL_PHRASES, SPEAKING_PHRASES, buildDetail, composeFeedback, isSpeakingErrorCode, restoreDetail,
  restoreSpeakingDraft, speakingChecklist, speakingOverall, summaryReady,
  type DetailState, type SpeakingComments, type SpeakingKey, type SpeakingScores,
} from '../lib/speakingCriteria'
import { completionSchema, type Draft, type GradingSpeaking } from '../types'
import '../examiner-grading.css'

const QUEUE = '/examiner/grading/speaking'

interface Workspace { job: GradingSpeaking; draft: Draft | null; errorTypes: ErrorType[]; systemSent: boolean }

/**
 * Taking the job comes first: the recordings are only readable by the examiner who took it. The catalogue is shared with
 * Writing, so only the Speaking codes are offered.
 */
async function loadWorkspace(jobId: string, signal: AbortSignal): Promise<Workspace> {
  const entry = await claimGradingJob(jobId)
  const [job, draft, errorTypes] = await Promise.all([getGradingSpeaking(jobId, signal), getGradingDraft(jobId, signal), fetchActiveErrorTypes(signal)])
  return { job, draft, systemSent: entry.systemSent === true, errorTypes: errorTypes.filter((type) => type.status === 'ACTIVE' && isSpeakingErrorCode(type.code)) }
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

function GradingForm({ jobId, job, draft, errorTypes }: { jobId: string; job: GradingSpeaking; draft: Draft | null; errorTypes: ErrorType[] }) {
  const [initial] = useState(() => restoreSpeakingDraft(draft))
  const [scores, setScores] = useState<SpeakingScores>(initial.scores)
  const [comments, setComments] = useState<SpeakingComments>(initial.comments)
  // A code that is no longer offered (retired since the draft was saved) is not sent.
  const [errorCodes, setErrorCodes] = useState<string[]>(() => initial.errorCodes.filter((code) => errorTypes.some((type) => type.code === code)))
  const [detail, setDetail] = useState<DetailState>(() => restoreDetail(draft))
  const [savedAt, setSavedAt] = useState<string | null>(draft?.savedAt ?? null)
  // The errors heard feed the learner's study record, which only a lesson in a course has: free practice of the four skills has none.
  const picksErrors = job.source !== 'PRACTICE'
  const [busy, setBusy] = useState<'save' | 'complete' | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  // The overall band is worked out from the four criteria, never chosen: a saved draft keeps the criteria, not a band of its own.
  const working = speakingOverall(scores)
  const band = working?.band ?? null
  const summaryDone = summaryReady(detail)
  const check = speakingChecklist(scores, comments, summaryDone ? 'ok' : '')
  const feedback = summaryDone ? composeFeedback(detail) : ''
  const patchDetail = (patch: Partial<DetailState>) => setDetail((current) => ({ ...current, ...patch }))
  const patchQuestion = (index: number, patch: Partial<{ comment: string; modelAnswerAudio: string }>) =>
    setDetail((current) => {
      const before = current.questions[index] ?? { comment: '', modelAnswerAudio: '' }
      return { ...current, questions: { ...current.questions, [index]: { ...before, ...patch } } }
    })
  const addNote = (note: SpeakingNote) => setDetail((current) => ({ ...current, notes: [...current.notes, note] }))
  const removeNote = (note: SpeakingNote) => setDetail((current) => ({ ...current, notes: current.notes.filter((item) => item !== note) }))
  const setFix = (index: number, text: string) => setDetail((current) => ({ ...current, fixFirst: current.fixFirst.map((item, at) => (at === index ? text : item)) }))
  const criteria = () => SPEAKING_CRITERIA.map(({ key }) => ({ criterion: key, band: scores[key], comment: comments[key] }))

  async function saveDraft() {
    if (busy) return
    setBusy('save')
    setError(null)
    try {
      await saveGradingDraft(jobId, { band, criteria: criteria(), feedback, annotations: [], errorCodes: picksErrors ? errorCodes : [], speakingDetail: buildDetail(detail) })
      setSavedAt(new Date().toISOString())
    } catch (reason) {
      setError(adminErrorMessage(reason))
    } finally {
      setBusy(null)
    }
  }

  async function complete() {
    if (busy) return
    const body = completionSchema.safeParse({ band, criteria: criteria(), errorCodes: picksErrors ? errorCodes : [], feedback, annotations: [], speakingDetail: buildDetail(detail) })
    if (!body.success) {
      setError('Mỗi band phải từ 0 đến 9, theo bước 0,5, và mọi tiêu chí cần có nhận xét.')
      setConfirming(false)
      return
    }
    setBusy('complete')
    setError(null)
    try {
      await completeGrading(jobId, body.data)
      void navigate(QUEUE, { state: { completed: true } })
    } catch (reason) {
      setError(adminErrorMessage(reason))
      setConfirming(false)
      setBusy(null)
    }
  }

  const setScore = (key: SpeakingKey, value: number | null) => setScores({ ...scores, [key]: value })

  const listenPane = (
    <div className="eg-listen">
      <PromptCard images={null} prompt={job.prompt} />
      <section className="adm-card eg-listen__recordings">
        <h2>Bản ghi của học viên ({job.recordings.length})</h2>
        <p className="eg-listen__hint">
          Nghe từng câu. Bấm "Ghi chú tại mốc hiện tại" khi nghe tới chỗ cần góp ý: học viên sẽ thấy ghi chú ngay trên bản ghi và nghe lại đúng đoạn đó.
          Bản ghi chỉ nghe được trong lúc bạn giữ bài này.
        </p>
        <ol className="eg-recordings">
          {job.recordings.map((recording) => (
            <RecordingPlayer
              jobId={jobId}
              key={recording.index}
              notes={detail.notes.filter((note) => note.recordingIndex === recording.index)}
              onAddNote={addNote}
              onQuestion={(patch) => patchQuestion(recording.index, patch)}
              onRemoveNote={removeNote}
              question={detail.questions[recording.index] ?? { comment: '', modelAnswerAudio: '' }}
              recording={recording} />
          ))}
        </ol>
      </section>
    </div>
  )

  const scoringPane = (
    <>
      {SPEAKING_CRITERIA.map(({ key, label, hint }, index) => (
        <section className="adm-card eg-criterion" key={key}>
          <header className="eg-criterion__head">
            <div className="eg-criterion__title">
              <span aria-hidden="true" className="eg-criterion__n">{index + 1}</span>
              <div>
                <h2>{label}</h2>
                <p className="eg-criterion__hint">{hint}</p>
              </div>
            </div>
            <BandStepper label={`Band ${label}`} onChange={(value) => setScore(key, value)} value={scores[key]} />
          </header>
          <CommentBox
            label={`Nhận xét ${label}`}
            onChange={(value) => setComments({ ...comments, [key]: value })}
            phrases={SPEAKING_PHRASES[key]}
            placeholder="Nhận xét cho tiêu chí này: điểm tốt, điểm cần sửa, ví dụ trong bài nói."
            value={comments[key]} />
        </section>
      ))}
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
      </section>
      {picksErrors ? <SpeakingErrorPicker errorTypes={errorTypes} onChange={setErrorCodes} selected={errorCodes} /> : null}
      <section className="adm-card eg-summary">
        <h2>Tổng kết cho học viên</h2>
        <p className="adm-muted">Học viên đọc phần này đầu tiên, nên viết ngắn gọn và cụ thể.</p>
        <div className="eg-field">
          <span>Điểm mạnh</span>
          <CommentBox
            label="Điểm mạnh"
            minRows={3}
            onChange={(value) => patchDetail({ strengths: value.slice(0, NOTE_LIMITS.strengths) })}
            phrases={SPEAKING_OVERALL_PHRASES}
            placeholder="Học viên làm tốt điều gì?"
            value={detail.strengths} />
        </div>
        <div className="eg-field">
          <span>Cần sửa trước (tối đa {MAX_FIX_FIRST} việc)</span>
          {detail.fixFirst.map((text, index) => (
            <input
              aria-label={`Việc cần sửa trước ${index + 1}`}
              className="adm-input"
              key={index}
              maxLength={NOTE_LIMITS.fixItem}
              onChange={(event) => setFix(index, event.target.value)}
              placeholder={`${index + 1}. Một việc cụ thể, làm được ngay`}
              value={text} />
          ))}
        </div>
        <div className="eg-field">
          <span>Để lên band kế tiếp cần…</span>
          <CommentBox
            label="Để lên band kế tiếp"
            minRows={3}
            onChange={(value) => patchDetail({ nextBand: value.slice(0, NOTE_LIMITS.nextBand) })}
            phrases={[]}
            placeholder="Học viên cần thay đổi gì để được band cao hơn?"
            value={detail.nextBand} />
        </div>
      </section>
      <section className="adm-card">
        <h2>Kiểm tra trước khi hoàn tất</h2>
        <ul className="adm-eg-checklist">
          <Step done={check.allGraded}>Đã chấm đủ 4 tiêu chí</Step>
          <Step done={check.allCommented}>Mỗi tiêu chí có nhận xét</Step>
          <Step done={check.hasFeedback}>Có tổng kết: điểm mạnh, việc cần sửa trước, cách lên band</Step>
          <Step done={detail.notes.length > 0}>Có ít nhất một ghi chú theo mốc thời gian (nên có, không bắt buộc)</Step>
        </ul>
      </section>
      <footer className="eg-actionbar">
        {error ? <p className="adm-alert adm-alert--error" role="alert">{error}</p> : null}
        {confirming ? (
          <div aria-label="Xác nhận hoàn tất" className="adm-alert" role="group">
            <p>Sau khi hoàn tất, học viên nhận kết quả và bạn không sửa được nữa.</p>
            <div className="adm-eg-actions">
              <button className="adm-btn adm-btn--primary ex-action" disabled={busy !== null} onClick={() => void complete()} type="button">{busy === 'complete' ? 'Đang gửi…' : 'Xác nhận hoàn tất'}</button>
              <button className="adm-btn ex-action" disabled={busy !== null} onClick={() => setConfirming(false)} type="button">Quay lại chấm</button>
            </div>
          </div>
        ) : (
          <div className="adm-eg-actions">
            <button className="adm-btn ex-action" disabled={busy !== null} onClick={() => void saveDraft()} type="button">{busy === 'save' ? 'Đang lưu…' : 'Lưu nháp'}</button>
            <button className="adm-btn adm-btn--primary ex-action" disabled={busy !== null || !check.ready} onClick={() => setConfirming(true)} type="button">Hoàn tất chấm</button>
          </div>
        )}
        {savedAt ? <p className="adm-muted" role="status">Đã lưu nháp lúc {timeOfDay(savedAt)}</p> : null}
      </footer>
    </>
  )

  return <SplitPane left={listenPane} right={<div aria-label="Chấm điểm" className="eg-scoring" role="region">{scoringPane}</div>} storageKey="examiner-grading-split" />
}

function GradingWorkspace({ jobId }: { jobId: string }) {
  const workspace = useAdminResource(`speaking-grading-workspace:${jobId}`, (signal) => loadWorkspace(jobId, signal))
  const job = workspace.data?.job
  const subtitle = job ? `${sourceLabel({ attemptType: null, source: job.source, skill: 'SPEAKING' })}${workspace.data?.systemSent ? ' · Hệ thống gửi' : ''}. ${BLIND_NOTE.replace(', ghi lỗi trực tiếp trên bài viết', '')}` : undefined
  return (
    <AdminPage actions={<Link className="adm-btn" to={QUEUE}>Danh sách bài</Link>} subtitle={subtitle} title="Chấm bài Speaking">
      {workspace.status === 'loading' ? <AdminLoading /> : null}
      {workspace.status === 'error' ? <AdminError message={workspace.error!} onRetry={workspace.reload} /> : null}
      {workspace.data && job?.attemptId ? <p className="adm-alert" role="alert">{UNSUPPORTED_NOTE}</p> : null}
      {workspace.data && job && !job.attemptId ? <GradingForm draft={workspace.data.draft} errorTypes={workspace.data.errorTypes} job={job} jobId={jobId} /> : null}
    </AdminPage>
  )
}

export function SpeakingGradingPage() {
  const { jobId } = useParams<{ jobId: string }>()
  const id = z.guid().safeParse(jobId)
  return id.success
    ? <GradingWorkspace jobId={id.data} key={id.data} />
    : <AdminPage title="Chấm bài Speaking"><AdminError message="ID bài chấm không hợp lệ." /></AdminPage>
}
