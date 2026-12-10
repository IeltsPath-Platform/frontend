import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/components/toast/toastContext'
import { cancelRequest } from './writing/gradingJobApi'

export function ExaminerFallbackWaiting({ reviewId, canCancel, onClosed }: {
  reviewId: string
  canCancel: boolean
  onClosed?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const { toast } = useToast()

  async function cancel() {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    try {
      await cancelRequest(reviewId)
      toast({ title: 'Đã hủy chờ giáo viên. Phí chấm (nếu có) đã được hoàn lại.', tone: 'success' })
      setOpen(false)
      onClosed?.()
    } catch (cause) {
      toast({ title: cause instanceof Error ? cause.message : 'Chưa hủy được yêu cầu. Bạn thử lại sau.', tone: 'error' })
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return <div className="space-y-3">
    <p>Nếu sau 4 ngày chưa có giáo viên chấm, bài tự đóng. Phí chấm (nếu có) sẽ được hoàn lại.</p>
    {canCancel && <Button variant="outline" disabled={busy} onClick={() => setOpen(true)} type="button">Hủy chờ</Button>}
    <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next) }}>
      <DialogContent>
        <DialogTitle>Hủy chờ giáo viên?</DialogTitle>
        <DialogDescription>Phí chấm (nếu có) sẽ được hoàn lại và bài quay về trạng thái lỗi để chấm lại bằng AI hoặc gửi lại.</DialogDescription>
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={() => setOpen(false)} type="button">Tiếp tục chờ</Button>
          <Button disabled={busy} onClick={() => void cancel()} type="button">{busy ? 'Đang hủy…' : 'Hủy chờ'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>
}
