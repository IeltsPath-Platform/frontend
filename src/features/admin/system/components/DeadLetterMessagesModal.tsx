import { AdminModal } from '../../components/AdminLayer'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import { useAdminResource } from '../../lib/useAdminResource'
import { peekDeadLetters, type DeadLetterService } from '../api/deadLetterApi'
import { describeFailure, formatFailedAt } from '../lib/deadLetterLabels'

/** Why the first messages of one dead-letter queue are parked. Looking leaves them in the queue; their content is never sent. */
export function DeadLetterMessagesModal({ service, queue, onClose }: { service: DeadLetterService; queue: string; onClose: () => void }) {
  const messages = useAdminResource(`dead-letter-messages|${service.key}|${queue}`, () => peekDeadLetters(service, queue))
  return (
    <AdminModal description="Chỉ hiện thông tin mô tả, không hiện nội dung tin. Xem không làm tin rời hàng đợi." onClose={onClose} size="wide" title={`Tin lỗi trong ${queue}`}>
      {messages.status === 'loading' ? <AdminLoading label="Đang đọc tin lỗi…" /> : null}
      {messages.status === 'error' ? <AdminError message={messages.error ?? 'Không đọc được tin lỗi.'} onRetry={messages.reload} /> : null}
      {messages.status === 'success' && messages.data?.length === 0 ? <AdminEmpty title="Hàng đợi đã trống" /> : null}
      {messages.status === 'success' && messages.data && messages.data.length > 0 ? (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <caption className="adm-sr-only">Các tin đang nằm trong {queue}</caption>
            <thead><tr><th className="adm-stt" scope="col">STT</th><th scope="col">Mã tin</th><th scope="col">Lý do</th><th scope="col">Số lần thử lại</th><th scope="col">Lần lỗi cuối</th></tr></thead>
            <tbody>{messages.data.map((message, index) => (
              <tr key={message.messageId ?? index}>
                <td className="adm-stt">{index + 1}</td>
                <td><code className="dlq-code">{message.messageId ?? 'không có'}</code></td>
                <td title={message.failure ?? undefined}>{describeFailure(message.failure)}</td>
                <td>{message.attempts}</td>
                <td>{formatFailedAt(message.lastFailedAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : null}
    </AdminModal>
  )
}
