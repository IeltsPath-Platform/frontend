import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ErrorType } from '@/features/admin/error-types/types'
import { useToast } from '@/components/toast/toastContext'
import { adminErrorMessage } from '@/features/admin/lib/adminErrors'
import { useAdminError } from '@/features/admin/lib/useAdminError'
import { completeShortGrading, saveGradingDraft } from '../api/examinerGradingApi'
import {
  allJudged, restoreShortDraft, shortCompletionBody, shortDraftPayload,
  type Judgments,
} from '../lib/shortChecklist'
import type { ChecklistItem, Draft, GradingEssay, Judgment } from '../types'
import { ChecklistJudging } from './ChecklistJudging'
import { CommentBox } from './CommentBox'
import { EssayMarkingPane } from './EssayMarkingPane'
import { GradingActionBar } from './GradingActionBar'
import { SplitPane } from './SplitPane'

const QUEUE = '/examiner/grading/writing'

/**
 * The grading screen of a short answer: the checklist of its prompt with Đạt or Chưa đạt for every item, the errors marked in the
 * essay and an optional comment. There is no band and no criterion: the learner gets a result item by item.
 */
export function ShortGradingForm({ jobId, essay, items, draft, errorTypes }: {
  jobId: string
  essay: GradingEssay
  items: readonly ChecklistItem[]
  draft: Draft | null
  errorTypes: ErrorType[]
}) {
  const [initial] = useState(() => restoreShortDraft(draft, items, essay.essay))
  const [judgments, setJudgments] = useState<Judgments>(initial.judgments)
  const [feedback, setFeedback] = useState(initial.feedback)
  const [annotations, setAnnotations] = useState(initial.annotations)
  const [busy, setBusy] = useState<'save' | 'complete' | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [, setError] = useAdminError()
  const { toast } = useToast()
  const navigate = useNavigate()

  const ready = allJudged(items, judgments)

  async function saveDraft() {
    if (busy) return
    setBusy('save')
    setError(null)
    try {
      await saveGradingDraft(jobId, shortDraftPayload(items, judgments, feedback, annotations))
      toast({ title: 'Thành công', description: 'Đã lưu nháp.', tone: 'success' })
    } catch (reason) {
      setError(adminErrorMessage(reason))
    } finally {
      setBusy(null)
    }
  }

  async function complete() {
    if (busy) return
    const body = shortCompletionBody(items, judgments, feedback, annotations)
    if (!body.ok) {
      setValidationError(body.message)
      setConfirming(false)
      return
    }
    setBusy('complete')
    setValidationError(null)
    setError(null)
    try {
      await completeShortGrading(jobId, body.body)
      toast({ title: 'Thành công', description: 'Đã hoàn tất chấm bài. Bài vừa chấm nằm ở tab "Đã chấm".', tone: 'success' })
      navigate(QUEUE)
    } catch (reason) {
      // The server's own words (for instance that every item must be judged once) are in Vietnamese, and the judgments stay as they are.
      setError(adminErrorMessage(reason))
      setConfirming(false)
      setBusy(null)
    }
  }

  function judge(code: string, judgment: Judgment) {
    setJudgments({ ...judgments, [code]: judgment })
  }

  const scoringPane = (
    <>
      <ChecklistJudging items={items} judgments={judgments} onJudge={judge} />
      <section className="adm-card">
        <h2>Nhận xét thêm (không bắt buộc)</h2>
        <CommentBox
          label="Nhận xét thêm"
          minRows={4}
          onChange={setFeedback}
          phrases={[]}
          placeholder="Điều bạn muốn nói thêm với học viên, nếu có."
          value={feedback} />
      </section>
      <GradingActionBar
        busy={busy}
        confirming={confirming}
        onAskConfirm={() => setConfirming(true)}
        onBack={() => setConfirming(false)}
        onConfirm={() => void complete()}
        onSave={() => void saveDraft()}
        ready={ready} />
      {validationError && <p className="adm-field__error" role="alert">{validationError}</p>}
    </>
  )

  return (
    <SplitPane
      left={<EssayMarkingPane annotations={annotations} errorTypes={errorTypes} essay={essay} onChange={setAnnotations} />}
      right={<div aria-label="Chấm điểm" className="eg-scoring" role="region" onChangeCapture={() => setValidationError(null)}>{scoringPane}</div>}
      storageKey="examiner-grading-split" />
  )
}
