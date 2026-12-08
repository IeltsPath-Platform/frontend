import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { useToast } from '@/components/toast/toastContext'
import { AdminLoading } from '../../components/AdminState'
import { AdminPage } from '../../pages/AdminPage'
import { adminErrorMessage } from '../../lib/adminErrors'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { useAdminError } from '../../lib/useAdminError'
import { useAdminResource } from '../../lib/useAdminResource'
import { DEAD_LETTER_SERVICES, listDeadLetters, replayDeadLetters, type DeadLetterCount, type DeadLetterService } from '../api/deadLetterApi'
import { DeadLetterColumn, type ServiceQueues } from '../components/DeadLetterColumn'
import { DeadLetterMessagesModal } from '../components/DeadLetterMessagesModal'
import '../dead-letters.css'

interface Board {
  checkedAt: Date
  services: ServiceQueues[]
}

/** Every service is asked on its own, so one that is down shows its error in its column and the others still load. */
async function loadBoard(signal: AbortSignal): Promise<Board> {
  const results = await Promise.allSettled(DEAD_LETTER_SERVICES.map((service) => listDeadLetters(service, signal)))
  return {
    checkedAt: new Date(),
    services: results.map((result, index) => ({
      service: DEAD_LETTER_SERVICES[index],
      rows: result.status === 'fulfilled' ? result.value : null,
      error: result.status === 'rejected' ? adminErrorMessage(result.reason) : null,
    })),
  }
}

/** Messages the services gave up on. Only the queues each service registers appear, so zero here is not a full health check. */
export function DeadLetterPage() {
  const board = useAdminResource('dead-letter-board', loadBoard)
  const { confirm, confirmDialog } = useAdminConfirm()
  const { toast } = useToast()
  const [, setError] = useAdminError()
  const [showEmpty, setShowEmpty] = useState(false)
  const [running, setRunning] = useState<string | null>(null)
  const [opened, setOpened] = useState<{ service: DeadLetterService; queue: string } | null>(null)

  const rows = board.data?.services.flatMap((entry) => entry.rows ?? []) ?? []
  const waitingQueues = rows.filter((row) => row.messages > 0).length
  const waitingMessages = rows.reduce((sum, row) => sum + row.messages, 0)
  const subtitle = board.data
    ? `${waitingMessages} tin lỗi · ${waitingQueues} hàng đợi đang có tin · ${rows.length} hàng đợi được theo dõi · kiểm tra lúc ${board.data.checkedAt.toLocaleTimeString('vi-VN')}`
    : 'Tin mà các dịch vụ đã bỏ cuộc sau khi xử lý lỗi, theo từng dịch vụ.'

  async function replay(service: DeadLetterService, queue: DeadLetterCount) {
    if (!(await confirm({
      title: 'Chạy lại tin lỗi?',
      message: `Gửi lại tối đa 50 trong ${queue.messages} tin của ${queue.deadLetterQueue} về hàng đợi ${queue.queue}. Chỉ chạy khi nguyên nhân lỗi đã được sửa; nếu chưa, tin sẽ lỗi lại và quay về đây. Tin cũ có thể không còn ý nghĩa (ví dụ email nhắc đã quá hạn).`,
      confirmLabel: 'Chạy lại',
      tone: 'danger',
    }))) return
    setRunning(queue.deadLetterQueue)
    setError(null)
    try {
      const result = await replayDeadLetters(service, queue.deadLetterQueue)
      toast({ title: 'Đã chạy lại', description: `${result.moved} tin đã gửi lại, còn ${result.remaining} tin.`, tone: 'success' })
    } catch (reason) {
      setError(adminErrorMessage(reason))
    } finally {
      // A replay that stops part way has already moved some messages, so the counts are read again either way.
      board.refresh()
      setRunning(null)
    }
  }

  return (
    <AdminPage
      actions={<button className="adm-btn" disabled={board.status === 'loading'} onClick={board.refresh} type="button"><RefreshCw aria-hidden="true" size={16} /> Tải lại</button>}
      plain
      subtitle={subtitle}
      title="Hàng đợi lỗi"
    >
      {confirmDialog}
      <div aria-label="Chọn hàng đợi hiển thị" className="dlq-tabs" role="group">
        <button aria-pressed={!showEmpty} className="dlq-tab" onClick={() => setShowEmpty(false)} type="button">Đang có tin lỗi</button>
        <button aria-pressed={showEmpty} className="dlq-tab" onClick={() => setShowEmpty(true)} type="button">Tất cả hàng đợi</button>
      </div>
      {board.status === 'loading' && !board.data ? <AdminLoading label="Đang đọc hàng đợi lỗi…" /> : null}
      {board.data ? (
        <div className="dlq-board">
          {board.data.services.map((entry) => (
            <DeadLetterColumn
              key={entry.service.key}
              onOpen={(queue) => setOpened({ service: entry.service, queue: queue.deadLetterQueue })}
              onReplay={(queue) => void replay(entry.service, queue)}
              onRetry={board.refresh}
              queues={entry}
              running={running}
              showEmpty={showEmpty}
            />
          ))}
        </div>
      ) : null}
      {opened ? <DeadLetterMessagesModal onClose={() => setOpened(null)} queue={opened.queue} service={opened.service} /> : null}
    </AdminPage>
  )
}
