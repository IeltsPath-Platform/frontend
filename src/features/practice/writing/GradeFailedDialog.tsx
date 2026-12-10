import { useRef, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/components/toast/toastContext'
import { sendExaminerFallback } from '../examinerFallbackApi'
import './grade-failed-dialog.css'

/**
 * The AI could not grade a practice essay and the server allows a teacher to take it. It opens over the editor, so the
 * learner keeps the essay in front of them: grade again with the AI, or send it to a teacher without leaving the page.
 */
export function GradeFailedDialog({ submissionId, retrying, onRetry, onSent, onClose }: {
  submissionId: string
  /** The AI is grading the same essay again. */
  retrying: boolean
  onRetry: () => void
  /** The teacher has the essay. */
  onSent: () => void
  onClose: () => void
}) {
  const [sending, setSending] = useState(false)
  const inFlight = useRef(false)
  const { toast } = useToast()
  const busy = sending || retrying

  async function send() {
    if (inFlight.current) return
    inFlight.current = true
    setSending(true)
    try {
      const remainingToday = await sendExaminerFallback(submissionId, 'WRITING')
      toast({ title: `Đã gửi giáo viên. Hôm nay bạn còn ${remainingToday} lượt gửi.`, tone: 'success' })
      onSent()
    } catch (cause) {
      toast({ title: cause instanceof Error ? cause.message : 'Chưa gửi được bài cho giáo viên. Bạn thử lại sau.', tone: 'error' })
    } finally {
      inFlight.current = false
      setSending(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent className="gf-dialog">
        <span className="gf-dialog__mark" aria-hidden="true"><TriangleAlert size={30} /></span>
        <div className="gf-dialog__copy">
          <DialogTitle className="gf-dialog__title">Chưa chấm được bài</DialogTitle>
          <DialogDescription className="gf-dialog__description">
            Hệ thống chấm bài đang gặp sự cố. Bài viết của bạn vẫn được giữ nguyên và point chưa bị trừ.
          </DialogDescription>
        </div>
        <div className="gf-dialog__actions">
          <button type="button" className="ww-primary" disabled={busy} onClick={onRetry}>
            {retrying ? 'Đang chấm lại…' : 'Thử lại bằng AI'}
          </button>
          <button type="button" className="ww-secondary" disabled={busy} onClick={() => void send()}>
            {sending ? 'Đang gửi…' : 'Gửi giáo viên chấm'}
          </button>
          <p className="gf-dialog__note">Gửi giáo viên mất số điểm bằng một lần AI chấm (Premium không mất điểm). Giáo viên có thể mất vài ngày để chấm.</p>
        </div>
        <button type="button" className="gf-dialog__later" disabled={busy} onClick={onClose}>Để sau</button>
      </DialogContent>
    </Dialog>
  )
}
