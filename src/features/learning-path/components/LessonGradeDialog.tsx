import { CircleAlert, Sparkles, TicketCheck, UserCheck, Wallet } from 'lucide-react'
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
  const balance = !premium && ai.balance !== null ? ` · số dư ${ai.balance} điểm` : ''
  return (
    <Dialog open onOpenChange={(opened) => { if (!opened) onClose() }}>
      <DialogContent className={`ww-dialog we-method${canChooseTeacher ? '' : ' we-method--single'}`}>
        <div className="we-method-top">
          <DialogTitle className="ww-dialog-title">{warning ? 'Xác nhận nộp bài' : 'Chọn cách chấm bài'}</DialogTitle>
          <DialogDescription className="ww-dialog-context">{context}</DialogDescription>
        </div>
        <div className="we-method-body">
          {warning ? (
            <p className="we-method-status is-warn" role="alert"><CircleAlert aria-hidden="true" size={16} />{warning}</p>
          ) : null}
          <div className={canChooseTeacher ? 'we-method-cards' : 'we-method-cards we-method-cards--single'}>
            {canChooseTeacher ? (
              <section className={`we-method-card${teacher.enabled ? '' : ' is-off'}`} aria-label="Giáo viên chấm">
                <header className="we-method-head">
                  <span aria-hidden="true" className="we-method-icon"><UserCheck size={22} strokeWidth={1.75} /></span>
                  <h3>Giáo viên chấm</h3>
                </header>
                <p className="we-method-desc">Giáo viên IELTS đọc bài và nhận xét chi tiết, trong tối đa 48 giờ.</p>
                <p className={`we-method-status${teacher.enabled ? '' : ' is-warn'}`}>
                  {teacher.enabled ? <TicketCheck aria-hidden="true" size={16} /> : <CircleAlert aria-hidden="true" size={16} />}
                  {teacher.enabled
                    ? (teacher.credits === null ? 'Dùng 1 lượt giáo viên chấm của gói Premium.' : `Hôm nay còn ${teacher.credits} lượt giáo viên chấm.`)
                    : teacher.reason}
                </p>
                <button type="button" className="ww-primary" disabled={!teacher.enabled} onClick={onTeacher}>Chọn giáo viên</button>
              </section>
            ) : null}
            <section className="we-method-card selected" aria-label="AI chấm">
              <header className="we-method-head">
                <span aria-hidden="true" className="we-method-icon"><Sparkles size={22} strokeWidth={1.75} /></span>
                <h3>AI chấm</h3>
              </header>
              <p className="we-method-desc">Có nhận xét ngay trong vài giây. Kết quả AI chỉ mang tính tham khảo.</p>
              <p className={`we-method-status${lacksPoints ? ' is-warn' : ''}`}>
                {lacksPoints ? <CircleAlert aria-hidden="true" size={16} /> : <Wallet aria-hidden="true" size={16} />}
                {lacksPoints
                  ? `Số dư ${ai.balance} điểm, chưa đủ. Nạp thêm điểm để được chấm bài.`
                  : costLabel ? `Chi phí: ${costLabel}${balance}` : 'Điểm được trừ khi bài được chấm xong.'}
              </p>
              <button type="button" className="ww-primary" onClick={onAi}>
                {warning ? 'Vẫn nộp bài' : 'Chấm bằng AI'}{costLabel ? ` · ${costLabel}` : ''}
              </button>
            </section>
          </div>
          <button type="button" className="we-method-cancel" onClick={onClose}>Hủy</button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
