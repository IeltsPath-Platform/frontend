import { useId, useState, type FormEvent } from 'react'
import { Flag } from 'lucide-react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/toast/toastContext'
import { HttpError } from '@/lib/httpClient'
import { optionalText, requiredChoice } from '@/lib/validation/fields'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import {
  AI_RESULT_NOTE_MAX,
  AI_RESULT_REASONS,
  AI_RESULT_REASON_LABEL,
  aiResultReportOutcome,
  isTooOldToReport,
  type AiResultReason,
  type AiResultReport,
  type AiResultSubject,
} from './aiResultReportApi'
import { useAiResultReport } from './useAiResultReport'

const reportSchema = z.object({
  reason: requiredChoice('lý do báo cáo'),
  note: optionalText('Ghi chú', AI_RESULT_NOTE_MAX),
}).superRefine((value, context) => {
  if (value.reason === 'OTHER' && value.note.trim() === '') {
    context.addIssue({ code: 'custom', path: ['note'], message: 'Ghi chú không được để trống khi chọn lý do Khác.' })
  }
})

const REQUIRED_MARK = "after:ml-1 after:text-destructive after:content-['*']"

function ReportDialog({ onClose, onSubmit }: {
  onClose: () => void
  onSubmit: (input: { reason: AiResultReason; note: string }) => Promise<void>
}) {
  const { toast } = useToast()
  const ids = useId()
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const form = useFormErrors(reportSchema, { reason, note })
  const reasonField = form.field('reason')
  const noteField = form.field('note')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy || !form.validate()) return
    setBusy(true)
    try {
      await onSubmit({ reason: reason as AiResultReason, note: note.trim() })
      onClose()
    } catch (error) {
      toast({ title: error instanceof HttpError ? error.message : 'Không gửi được báo cáo. Hãy thử lại.', tone: 'error' })
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Báo cáo kết quả AI</DialogTitle>
          <DialogDescription>Cho chúng tôi biết kết quả chấm của AI chưa đúng ở đâu.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={handleSubmit}>
          <div className="grid gap-2">
            <span className={`text-sm font-semibold ${REQUIRED_MARK}`} id={`${ids}-reason`}>Lý do</span>
            <RadioGroup
              aria-describedby={reasonField.error ? `${ids}-reason-error` : undefined}
              aria-invalid={reasonField.error ? true : undefined}
              aria-labelledby={`${ids}-reason`}
              aria-required
              disabled={busy}
              onValueChange={setReason}
              value={reason}
            >
              {AI_RESULT_REASONS.map((value) => (
                <label className="flex cursor-pointer items-center gap-2 text-sm" htmlFor={`${ids}-${value}`} key={value}>
                  <RadioGroupItem id={`${ids}-${value}`} value={value} />
                  <span>{AI_RESULT_REASON_LABEL[value]}</span>
                </label>
              ))}
            </RadioGroup>
            {reasonField.error ? <p className="text-sm text-destructive" id={`${ids}-reason-error`} role="alert">{reasonField.error}</p> : null}
          </div>

          <div className="grid gap-2">
            <label className={`text-sm font-semibold ${reason === 'OTHER' ? REQUIRED_MARK : ''}`} htmlFor={`${ids}-note`}>Ghi chú</label>
            <Textarea
              aria-describedby={noteField.error ? `${ids}-note-error` : undefined}
              aria-invalid={noteField.error ? true : undefined}
              aria-required={reason === 'OTHER' ? true : undefined}
              disabled={busy}
              id={`${ids}-note`}
              onBlur={noteField.onTouch}
              onChange={(event) => setNote(event.target.value)}
              rows={4}
              value={note}
            />
            {noteField.error ? <p className="text-sm text-destructive" id={`${ids}-note-error`} role="alert">{noteField.error}</p> : null}
          </div>

          <div className="flex justify-end gap-2">
            <Button disabled={busy} onClick={onClose} type="button" variant="ghost">Hủy</Button>
            <Button disabled={busy} type="submit">{busy ? 'Đang gửi…' : 'Gửi báo cáo'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * What became of a report the learner filed: waiting, accepted (what was wrong, the points returned, what it means for
 * the result) or not accepted, with the examiner's note.
 */
function ReportStatus({ report, justSent }: { report: AiResultReport; justSent: boolean }) {
  const outcome = aiResultReportOutcome(report)
  const refunded = report.status === 'ACCEPTED' ? report.refundedPoints ?? 0 : 0
  const resolutionNote = report.resolutionNote?.trim()
  return (
    <div
      className="flex max-w-xl flex-col gap-1 rounded-lg border border-border bg-muted px-3 py-2 text-left text-sm text-foreground"
      data-status={report.status}
      role="status"
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
        <Flag aria-hidden="true" size={14} />
        <span>Báo cáo kết quả AI · {outcome.headline}</span>
      </p>
      {justSent ? <p>Đã gửi báo cáo. Giáo viên sẽ xem xét.</p> : null}
      {outcome.due ? <p>{outcome.due}</p> : null}
      {refunded > 0 ? <p>Đã hoàn {refunded} point</p> : null}
      {outcome.effect ? <p>{outcome.effect}</p> : null}
      {resolutionNote ? <p className="whitespace-pre-line">Giáo viên: {resolutionNote}</p> : null}
    </div>
  )
}

/**
 * The way a learner reports an AI result they think is wrong. Shows a flag button that opens the form; once a report
 * exists for the result the button gives way to what became of it. One report per result.
 *
 * `quiet` shows the button as a text link, for a result where reporting is a side action.
 *
 * `gradedAt` is the date the screen already has for the result (when it was graded, or sent). A result past the reporting
 * window gets no button, but a report filed earlier still shows its status. No request is made for the date.
 */
export function ReportAiResult({ subjectType, subjectId, gradedAt, quiet = false }: AiResultSubject & { gradedAt?: string | null; quiet?: boolean }) {
  const { status, report, justSent, submit } = useAiResultReport({ subjectType, subjectId })
  const [open, setOpen] = useState(false)

  if (status === 'loading') return null
  if (report) return <ReportStatus justSent={justSent} report={report} />
  if (isTooOldToReport(gradedAt)) return null
  return (
    <>
      <Button
        className={quiet ? 'h-auto px-0 text-muted-foreground' : undefined}
        onClick={() => setOpen(true)}
        size="sm"
        type="button"
        variant={quiet ? 'link' : 'outline'}
      >
        <Flag aria-hidden="true" size={14} />
        Báo cáo kết quả AI
      </Button>
      {open ? <ReportDialog onClose={() => setOpen(false)} onSubmit={submit} /> : null}
    </>
  )
}
