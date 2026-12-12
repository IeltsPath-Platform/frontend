import { Undo2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import './writing-examiner.css'

/**
 * Asks the learner to confirm giving up a late request: nobody grades the essay after that, and a credit spent on an earlier day is not given back.
 * The learner can then send the essay again, to another teacher.
 */
export function CancelRequestDialog({ busy, error, onCancel, onClose }: {
  busy: boolean
  error: string
  onCancel: () => void
  onClose: () => void
}) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent className="ww-dialog">
        <DialogTitle className="ww-dialog-title"><Undo2 size={20} aria-hidden="true" /> Hủy yêu cầu chấm bài?</DialogTitle>
        <DialogDescription>
          Giáo viên sẽ không chấm bài này nữa. Lượt giáo viên chấm đã dùng không được cộng lại.
          Sau đó bạn có thể gửi lại bài cho một giáo viên khác bằng lượt của hôm nay.
        </DialogDescription>
        {error && <p className="ww-error" role="alert">{error}</p>}
        <div className="ww-dialog-actions">
          <button type="button" className="ww-secondary" disabled={busy} onClick={onClose}>Giữ yêu cầu</button>
          <button type="button" className="ww-primary" disabled={busy} onClick={onCancel}>
            {busy ? 'Đang hủy…' : 'Xác nhận hủy'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
