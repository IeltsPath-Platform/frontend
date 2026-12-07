import { useState } from 'react'
import { useToast } from '@/components/toast/toastContext'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { adminErrorMessage } from '../../lib/adminErrors'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { useAdminError } from '../../lib/useAdminError'
import { useAdminResource } from '../../lib/useAdminResource'
import { DEAD_LETTER_SERVICES, listDeadLetters, replayDeadLetters, type DeadLetterService } from '../api/deadLetterApi'

function ServiceQueues({ service }: { service: DeadLetterService }) {
  const resource = useAdminResource(`dead-letters|${service.key}`, (signal) => listDeadLetters(service, signal))
  const { confirm, confirmDialog } = useAdminConfirm()
  const { toast } = useToast()
  const [, setError] = useAdminError()
  const [running, setRunning] = useState<string | null>(null)
  const waiting = resource.data?.filter((row) => row.messages > 0) ?? []

  async function replay(queue: string, messages: number) {
    if (!(await confirm({
      title: 'Chạy lại tin lỗi?',
      message: `Gửi lại tối đa 50 trong ${messages} tin của ${queue}. Chỉ chạy khi nguyên nhân lỗi đã được sửa. Tin cũ có thể không còn ý nghĩa (ví dụ email nhắc đã quá hạn).`,
      confirmLabel: 'Chạy lại',
      tone: 'danger',
    }))) return
    setRunning(queue)
    setError(null)
    try {
      const result = await replayDeadLetters(service, queue)
      toast({ title: 'Đã chạy lại', description: `${result.moved} tin đã gửi lại, còn ${result.remaining} tin.`, tone: 'success' })
      resource.reload()
    } catch (reason) {
      setError(adminErrorMessage(reason))
    } finally {
      setRunning(null)
    }
  }

  return (
    <section aria-label={service.label}>
      {confirmDialog}
      <h3>{service.label}</h3>
      {resource.status === 'loading' ? <AdminLoading label="Đang tải hàng đợi…" /> : null}
      {resource.status === 'error' ? <AdminError message={resource.error ?? 'Không tải được hàng đợi.'} onRetry={resource.reload} /> : null}
      {resource.status === 'success' && resource.data && waiting.length === 0 ? <p className="adm-muted">Không có tin lỗi trong {resource.data.length} hàng đợi được theo dõi.</p> : null}
      {resource.status === 'success' && waiting.length > 0 ? (
        <ul className="sys-summary-list">
          {waiting.map((row) => (
            <li key={row.deadLetterQueue}>
              <span>{row.deadLetterQueue}: <strong>{row.messages}</strong> tin</span>{' '}
              <button aria-label={`Chạy lại ${row.deadLetterQueue}`} className="adm-btn adm-btn--small" disabled={running !== null} onClick={() => void replay(row.deadLetterQueue, row.messages)} type="button">Chạy lại</button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

/** Messages a service gave up on. Only the queues each service registers appear, so zero here is not a full health check. */
export function DeadLetterPanel() {
  return (
    <section aria-label="Hàng đợi lỗi" className="adm-card sys-panel">
      <h2>Hàng đợi lỗi</h2>
      <p className="adm-muted">Chỉ gồm các hàng đợi đã đăng ký chạy lại. Hàng đợi của Assessment chưa có ở đây.</p>
      {DEAD_LETTER_SERVICES.map((service) => <ServiceQueues key={service.key} service={service} />)}
    </section>
  )
}
