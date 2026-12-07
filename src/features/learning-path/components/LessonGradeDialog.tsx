import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { GradeOptions } from '@/features/practice/writing/gradeOptions'
import '@/features/practice/writing/writing-workspace.css'
import '@/features/practice/writing/writing-examiner.css'

/**
 * Asks how a lesson essay is graded and what it costs, before anything is sent. A short answer and a whole essay can both
 * go to a teacher; a revision only goes to the AI, so it has no teacher button. When the essay will not count toward mastery
 * (a revision, or a prompt that already counted) the dialog says so and the learner has to confirm: nothing is spent until
 * they press the button.
 */
export function LessonGradeDialog({ context, costLabel, premium, warning, options, canChooseTeacher, onAi, onTeacher, onClose }: {
  /** The line under the title, such as "Viết ngắn · Viết lại câu". */
  context: string
  /** "Miễn phí", "3 điểm", or null while the price is not known. */
  costLabel: string | null
  /** A Premium learner pays nothing, whatever their balance. */
  premium: boolean
  /** The sentence that says the essay costs points and counts for nothing; null when it counts. */
  warning: string | null
  /** What the learner can pay with; the teacher entry is read from it. */
  options: GradeOptions
  /** False for a revision, which only the AI grades. */
  canChooseTeacher: boolean
  onAi: () => void
  onTeacher: () => void
  onClose: () => void
}) {
  const { teacher, ai } = options
  const lacksPoints = !premium && !ai.enabled
  return (
    <Dialog open onOpenChange={(opened) => { if (!opened) onClose() }}>
      <DialogContent className="ww-dialog">
        <DialogTitle className="ww-dialog-title">{warning ? 'Xác nhận nộp bài' : 'Chọn cách chấm bài'}</DialogTitle>
        <DialogDescription>{context}</DialogDescription>
        {warning ? <p className="ww-error" role="alert">{warning}</p> : null}
        <p className="ww-dialog-context">
          {costLabel ? `AI chấm: ${costLabel}` : 'AI chấm: điểm được trừ khi bài được chấm xong.'}
          {!premium && ai.balance !== null ? ` · số dư ${ai.balance} điểm` : ''}
        </p>
        {lacksPoints ? <p className="ww-error">Số dư hiện tại chưa đủ. Nạp thêm điểm để được chấm bài.</p> : null}
        {canChooseTeacher && !teacher.enabled && teacher.reason ? <p className="ww-muted">{teacher.reason}</p> : null}
        <div className="ww-dialog-actions">
          <button type="button" className="ww-secondary" onClick={onClose}>Hủy</button>
          {canChooseTeacher ? (
            <button type="button" className="ww-secondary" disabled={!teacher.enabled} onClick={onTeacher}>Chọn giáo viên</button>
          ) : null}
          <button type="button" className="ww-primary" onClick={onAi}>
            {warning ? 'Vẫn nộp bài' : 'Chấm bằng AI'}{costLabel ? ` · ${costLabel}` : ''}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
