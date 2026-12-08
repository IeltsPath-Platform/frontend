import { useState } from 'react'
import { useToast } from '@/components/toast/toastContext'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { adminErrorMessage } from '../../lib/adminErrors'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { useAdminError } from '../../lib/useAdminError'
import { useAdminResource } from '../../lib/useAdminResource'
import { DEAD_LETTER_SERVICES, listDeadLetters, peekDeadLetters, replayDeadLetters, type DeadLetterMessage, type DeadLetterService } from '../api/deadLetterApi'

function MessageList({ messages }: { messages: DeadLetterMessage[] }) {
  if (messages.length === 0) return <p className="adm-muted">Hàng đợi đã trống.</p>
  return (
    <ul className="sys-summary-list">
      {messages.map((message, index) => (
        <li key={message.messageId ?? index}>
          <span>Mã tin: {message.messageId ?? 'không có'}</span>
          <br />
          <span className="adm-muted">
            Lý do: {message.failure ?? 'không ghi lại'}. Bị từ chối {message.attempts} lần
            {message.lastFailedAt ? `, lần cuối ${new Date(message.lastFailedAt).toLocaleString('vi-VN')}` : ''}
            {message.routingKey ? `. Loại event: ${message.routingKey}` : ''}.
          </span>
        </li>
      ))}
    </ul>
  )
}

function ServiceQueues({ service }: { service: DeadLetterService }) {
  const resource = useAdminResource(`dead-letters|${service.key}`, (signal) => listDeadLetters(service, signal))
  const { confirm, confirmDialog } = useAdminConfirm()
  const { toast } = useToast()
  const [, setError] = useAdminError()
  const [running, setRunning] = useState<string | null>(null)
  const [opened, setOpened] = useState<{ queue: string; messages: DeadLetterMessage[] } | null>(null)
  const waiting = resource.data?.filter((row) => row.messages > 0) ?? []

  async function toggleMessages(queue: string) {
    if (opened?.queue === queue) {
      setOpened(null)
      return
    }
    setError(null)
    try {
      setOpened({ queue, messages: await peekDeadLetters(service, queue) })
    } catch (reason) {
      setError(adminErrorMessage(reason))
    }
  }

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
    } catch (reason) {
      setError(adminErrorMessage(reason))
    } finally {
      // A replay that stops part way has already moved some messages, so the counts are read again either way.
      setOpened(null)
      resource.reload()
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
              <button aria-label={`Chạy lại ${row.deadLetterQueue}`} className="adm-btn adm-btn--small" disabled={running !== null} onClick={() => void replay(row.deadLetterQueue, row.messages)} type="button">Chạy lại</button>{' '}
              <button aria-expanded={opened?.queue === row.deadLetterQueue} aria-label={`Xem tin lỗi ${row.deadLetterQueue}`} className="adm-btn adm-btn--small" onClick={() => void toggleMessages(row.deadLetterQueue)} type="button">{opened?.queue === row.deadLetterQueue ? 'Ẩn' : 'Xem tin'}</button>
              {opened?.queue === row.deadLetterQueue ? <MessageList messages={opened.messages} /> : null}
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
      <p className="adm-muted">Chỉ gồm các hàng đợi đã đăng ký chạy lại của bốn dịch vụ dưới đây.</p>
      {DEAD_LETTER_SERVICES.map((service) => <ServiceQueues key={service.key} service={service} />)}
    </section>
  )
}
