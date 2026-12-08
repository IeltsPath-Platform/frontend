import { useState } from 'react'
import { z } from 'zod'
import {
  AI_RESULT_FAULTS,
  AI_RESULT_FAULT_LABEL,
  AI_RESULT_NOTE_MAX,
  AI_RESULT_REASON_LABEL,
  AI_RESULT_STATUS_LABEL,
  AI_RESULT_SUBJECT_LABEL,
  errorCodeOf,
  type AiResultFault,
  type AiResultStatus,
} from '@/features/ai-result-report/aiResultReportApi'
import { requiredChoice, requiredText } from '@/lib/validation/fields'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import { AdminField } from '../../components/AdminField'
import { AdminDetails, AdminModal } from '../../components/AdminLayer'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { ChoiceChips } from '../../knowledge-graph/components/ChoiceChips'
import { adminErrorMessage } from '../../lib/adminErrors'
import { useAdminError } from '../../lib/useAdminError'
import { useAdminResource } from '../../lib/useAdminResource'
import {
  fetchAiResultReport,
  readAiResult,
  resolveAiResultReport,
  type AiResultReportDetail,
  type ChecklistJudgment,
  type ReadResult,
} from '../api/aiResultReportReviewApi'

const noteRule = requiredText('Ghi chú gửi học viên', AI_RESULT_NOTE_MAX)
/** Dismissing needs the note alone; accepting also needs what the examiner found wrong. */
const dismissSchema = z.object({ note: noteRule })
const acceptSchema = z.object({ fault: requiredChoice('kết luận'), note: noteRule })
const FAULT_CHOICES = AI_RESULT_FAULTS.map((value) => ({ value, label: AI_RESULT_FAULT_LABEL[value] }))

const STATUS_TONE: Record<AiResultStatus, string> = { PENDING: 'adm-badge--warn', ACCEPTED: 'adm-badge--ok', DISMISSED: 'adm-badge--muted' }

const JUDGMENT_LABEL: Record<ChecklistJudgment, string> = { PASS: 'Đạt', FAIL: 'Chưa đạt', NOT_ASSESSED: 'Chưa xác định' }
const JUDGMENT_TONE: Record<ChecklistJudgment, string> = { PASS: 'adm-badge--ok', FAIL: 'adm-badge--danger', NOT_ASSESSED: 'adm-badge--muted' }

const when = (value: string | null | undefined) => (value ? new Date(value).toLocaleString('vi-VN') : '—')

/** What the learner wrote or said, and what the AI made of it: the two things the examiner weighs the report against. */
function ReviewedResult({ report }: { report: AiResultReportDetail }) {
  const spoken = report.subjectType === 'SPEAKING_SUBMISSION'
  const read = readAiResult(report.result)
  const checklist = read?.checklist ?? []
  // A short writing result is judged item by item and has no band, so the checklist takes the place of band and criteria.
  const band = checklist.length > 0 ? null : read?.band ?? report.overallBand ?? null
  const result: ReadResult | null = read ?? (band !== null ? { band, summary: null, criteria: [], checklist: [] } : null)
  const stored = report.result === undefined || report.result === null ? null : report.result
  return (
    <>
      {report.question?.trim() ? (
        <section aria-label="Đề bài">
          <h3 className="adm-wq-section">Đề bài</h3>
          <div className="adm-wq-text">{report.question.trim()}</div>
        </section>
      ) : null}
      <section aria-label={spoken ? 'Bản chép lời của học viên' : 'Bài viết của học viên'}>
        <h3 className="adm-wq-section">{spoken ? 'Bản chép lời của học viên' : 'Bài viết của học viên'}</h3>
        <div className="adm-wq-text">{report.text?.trim() || 'Không có nội dung.'}</div>
      </section>
      <section aria-label="Kết quả của AI">
        <h3 className="adm-wq-section">Kết quả của AI{band !== null ? <span className="adm-badge">Band {band.toFixed(1)}</span> : null}</h3>
        {result?.summary ? <div className="adm-wq-text">{result.summary}</div> : null}
        {checklist.length > 0 ? (
          <div className="adm-table-wrap">
            <table aria-label="Checklist viết ngắn" className="adm-table">
              <thead><tr><th scope="col">Mục</th><th scope="col">Đánh giá</th><th scope="col">Trích dẫn</th><th scope="col">Lý do</th></tr></thead>
              <tbody>
                {checklist.map((item, index) => (
                  <tr key={`${item.code}-${index}`}>
                    <th scope="row">{item.code}</th>
                    <td><span className={`adm-badge ${JUDGMENT_TONE[item.judgment]}`}>{JUDGMENT_LABEL[item.judgment]}</span></td>
                    <td className="adm-wq-comment">{item.excerpt ?? '—'}</td>
                    <td className="adm-wq-comment">{item.reason ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {checklist.length === 0 && result && result.criteria.length > 0 ? (
          <div className="adm-table-wrap">
            <table aria-label="Điểm từng tiêu chí" className="adm-table">
              <thead><tr><th scope="col">Tiêu chí</th><th scope="col">Band</th><th scope="col">Nhận xét</th></tr></thead>
              <tbody>
                {result.criteria.map((criterion) => (
                  <tr key={criterion.code}>
                    <th scope="row">{criterion.code}</th>
                    <td>{criterion.band === null ? '—' : criterion.band.toFixed(1)}</td>
                    <td className="adm-wq-comment">{criterion.comment ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {!result && stored !== null ? <pre className="adm-wq-text">{typeof stored === 'string' ? stored : JSON.stringify(stored, null, 2)}</pre> : null}
        {!result && stored === null ? <div className="adm-wq-text">Chưa có kết quả AI đã lưu.</div> : null}
      </section>
    </>
  )
}

function ReportBody({ report, onResolved, onReload, close }: {
  report: AiResultReportDetail
  /** The queue behind the dialog changed, so it loads again. */
  onResolved: () => void
  /** The report changed under the dialog (it was resolved elsewhere), so it is read again. */
  onReload: () => void
  close: () => void
}) {
  const [, setError] = useAdminError()
  const [note, setNote] = useState('')
  const [fault, setFault] = useState('')
  const [attempt, setAttempt] = useState<'ACCEPT' | 'DISMISS'>('ACCEPT')
  const [busy, setBusy] = useState(false)
  const accept = useFormErrors(acceptSchema, { fault, note })
  const dismiss = useFormErrors(dismissSchema, { note })
  const accepting = attempt === 'ACCEPT'
  const faultField = accept.field('fault')
  const pending = report.status === 'PENDING'
  const refunded = report.status === 'ACCEPTED' ? report.refundedPoints ?? 0 : 0

  async function decide(decision: 'ACCEPT' | 'DISMISS') {
    if (busy) return
    setAttempt(decision)
    if (!(decision === 'ACCEPT' ? accept : dismiss).validate()) return
    setBusy(true)
    setError(null)
    try {
      await resolveAiResultReport(report.id, decision === 'ACCEPT' ? { decision, fault: fault as AiResultFault, note } : { decision, note })
      onResolved()
      close()
    } catch (reason) {
      setError(adminErrorMessage(reason))
      if (errorCodeOf(reason) === 'AI_RESULT_REPORT_RESOLVED') { onResolved(); onReload() }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <AdminDetails items={[
        { label: 'Loại bài', value: AI_RESULT_SUBJECT_LABEL[report.subjectType] },
        { label: 'Lý do', value: AI_RESULT_REASON_LABEL[report.reason] },
        { label: 'Ghi chú của học viên', value: report.note?.trim() || '—' },
        { label: 'Gửi lúc', value: when(report.createdAt) },
        { label: pending ? 'Trạng thái' : 'Quyết định', value: <span className={`adm-badge ${STATUS_TONE[report.status]}`}>{AI_RESULT_STATUS_LABEL[report.status]}</span> },
        ...(pending ? [] : [
          ...(report.fault ? [{ label: 'Kết luận', value: AI_RESULT_FAULT_LABEL[report.fault] }] : []),
          { label: 'Ghi chú của giám khảo', value: report.resolutionNote?.trim() || '—' },
          ...(refunded > 0 ? [{ label: 'Đã hoàn', value: `${refunded} point` }] : []),
          { label: 'Xử lý lúc', value: when(report.resolvedAt) },
        ]),
      ]} />
      <ReviewedResult report={report} />
      {pending ? (
        <form aria-label="Xử lý báo cáo" noValidate onSubmit={(event) => event.preventDefault()}>
          <fieldset className="adm-wq-fields" disabled={busy}>
            <ChoiceChips
              error={accepting ? faultField.error : undefined}
              label="Kết luận"
              onChange={setFault}
              options={FAULT_CHOICES}
              required={faultField.required}
              value={fault}
            />
            <AdminField label="Ghi chú gửi học viên" {...(accepting ? accept : dismiss).field('note')}>
              <textarea className="adm-textarea" value={note} onChange={(event) => setNote(event.target.value)} />
            </AdminField>
            <div className="adm-form-footer">
              <button className="adm-btn" type="button" onClick={close}>Đóng</button>
              <button className="adm-btn adm-btn--noicon" type="button" onClick={() => void decide('DISMISS')}>Bỏ qua</button>
              <button className="adm-btn adm-btn--primary adm-btn--noicon" type="button" onClick={() => void decide('ACCEPT')}>Ghi nhận</button>
            </div>
          </fieldset>
        </form>
      ) : (
        <div className="adm-form-footer"><button className="adm-btn" type="button" onClick={close}>Đóng</button></div>
      )}
    </>
  )
}

/** One learner report of an AI result, in a centred modal: what was reported, the work and the AI result, and the two decisions. */
export function AiResultReportModal({ reportId, onClose, onResolved }: { reportId: string; onClose: () => void; onResolved: () => void }) {
  const resource = useAdminResource(`ai-result-report:${reportId}`, (signal) => fetchAiResultReport(reportId, signal))
  return (
    <AdminModal onClose={onClose} size="wide" title="Báo cáo kết quả AI">
      {(close) => (
        <>
          {resource.status === 'loading' ? <AdminLoading label="Đang tải báo cáo…" /> : null}
          {resource.status === 'error' ? <AdminError message={resource.error!} onRetry={resource.reload} /> : null}
          {resource.status === 'success' && resource.data
            ? <ReportBody close={close} onReload={resource.reload} onResolved={onResolved} report={resource.data} />
            : null}
          {resource.status !== 'success' ? <div className="adm-form-footer"><button className="adm-btn" type="button" onClick={close}>Đóng</button></div> : null}
        </>
      )}
    </AdminModal>
  )
}
