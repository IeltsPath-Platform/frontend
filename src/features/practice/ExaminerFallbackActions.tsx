import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/components/toast/toastContext'
import { sendExaminerFallback } from './examinerFallbackApi'

export function ExaminerFallbackActions({ submissionId, skill, inPractice = false, onSent, onRetry }: {
  submissionId: string
  skill: 'WRITING' | 'SPEAKING'
  inPractice?: boolean
  onSent: () => void
  onRetry?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const { toast } = useToast()
  async function send() {
    if (inFlight.current || (skill === 'SPEAKING' && !consent)) return
    inFlight.current = true
    setBusy(true)
    try {
      const remainingToday = await sendExaminerFallback(submissionId, skill)
      toast({ title: `Đã gửi giáo viên. Hôm nay bạn còn ${remainingToday} lượt gửi.`, tone: 'success' })
      setOpen(false)
      onSent()
    } catch (cause) {
      toast({ title: cause instanceof Error ? cause.message : 'Chưa gửi được bài cho giáo viên. Bạn thử lại sau.', tone: 'error' })
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  return <>
    {onRetry && <Button disabled={busy} onClick={onRetry} type="button">Thử lại</Button>}
    <Button variant="outline" disabled={busy} onClick={() => { setConsent(false); setOpen(true) }} type="button">Gửi giáo viên chấm</Button>
    <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next) }}>
      <DialogContent>
        <DialogTitle>Gửi bài này cho giáo viên?</DialogTitle>
        <DialogDescription>{inPractice
          ? 'Trong lúc chờ giáo viên, bạn chưa thể nhờ AI chấm lại và chỉ nộp được bộ luyện khi giáo viên chấm xong. Việc chấm có thể mất vài ngày. Bạn mất số điểm bằng một lần AI chấm (Premium không mất điểm).'
          : 'Việc chấm có thể mất vài ngày. Bạn mất số điểm bằng một lần AI chấm (Premium không mất điểm).'}</DialogDescription>
        {skill === 'SPEAKING' && <label className="flex items-start gap-2">
          <input type="checkbox" checked={consent} disabled={busy} onChange={(event) => setConsent(event.target.checked)} />
          <span>Tôi đồng ý để giáo viên nghe bản ghi giọng nói của mình để chấm bài.</span>
        </label>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={() => setOpen(false)} type="button">Để sau</Button>
          <Button disabled={busy || (skill === 'SPEAKING' && !consent)} onClick={() => void send()} type="button">
            {busy ? 'Đang gửi…' : 'Gửi bài'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  </>
}
