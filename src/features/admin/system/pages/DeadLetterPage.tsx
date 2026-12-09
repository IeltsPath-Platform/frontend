import { useState } from 'react'
import { Eye, RefreshCw, RotateCcw } from 'lucide-react'
import { useToast } from '@/components/toast/toastContext'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { AdminPager } from '../../components/AdminPager'
import { AdminRowMenu } from '../../components/AdminRowMenu'
import { AdminPage } from '../../pages/AdminPage'
import { adminErrorMessage } from '../../lib/adminErrors'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { useAdminError } from '../../lib/useAdminError'
import { useAdminResource } from '../../lib/useAdminResource'
import { DEAD_LETTER_SERVICES, listDeadLetters, replayDeadLetters, type DeadLetterCount, type DeadLetterService } from '../api/deadLetterApi'
import { DeadLetterMessagesModal } from '../components/DeadLetterMessagesModal'
import { shortQueueName } from '../lib/deadLetterLabels'
import { usePage } from '../../../point-management/shared/paging'
import '../dead-letters.css'

const PAGE_SIZE = 10

interface ServiceQueues {
  service: DeadLetterService
  rows: DeadLetterCount[] | null
  error: string | null
}

interface Board {
  checkedAt: Date
  services: ServiceQueues[]
}

/** Every service is asked on its own, so one that is down shows its own error and the others still load. */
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
  const [serviceKey, setServiceKey] = useState('')
  const [running, setRunning] = useState<string | null>(null)
  const [opened, setOpened] = useState<{ service: DeadLetterService; queue: string } | null>(null)

  const rows = board.data?.services.flatMap((entry) => entry.rows ?? []) ?? []
  const waitingQueues = rows.filter((row) => row.messages > 0).length
  const waitingMessages = rows.reduce((sum, row) => sum + row.messages, 0)
  // The queues with something waiting come first, the fullest on top.
  const shown = (board.data?.services ?? [])
    .filter((entry) => !serviceKey || entry.service.key === serviceKey)
    .flatMap((entry) => (entry.rows ?? []).map((row) => ({ service: entry.service, row })))
    .filter(({ row }) => showEmpty || row.messages > 0)
    .sort((left, right) => right.row.messages - left.row.messages)
  const [page, setPage] = usePage(`${serviceKey}:${showEmpty}`)
  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const current = Math.min(page, pageCount)
  const visible = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const subtitle = board.data
    ? `${waitingMessages} tin lỗi · ${waitingQueues} hàng đợi đang có tin · ${rows.length} hàng đợi được theo dõi · kiểm tra lúc ${board.data.checkedAt.toLocaleTimeString('vi-VN')}`
    : 'Tin mà các dịch vụ đã bỏ cuộc sau khi xử lý lỗi.'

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
      {board.status === 'loading' && !board.data ? <AdminLoading label="Đang đọc hàng đợi lỗi…" /> : null}
      {board.data?.services.filter((entry) => entry.error).map((entry) => (
        <AdminError key={entry.service.key} message={`${entry.service.name}: ${entry.error}`} onRetry={board.refresh} />
      ))}
      {board.data ? (
        <>
          <section aria-label="Bộ lọc" className="adm-block dlq-filters">
            <div aria-label="Chọn hàng đợi hiển thị" className="dlq-chips" role="group">
              <button aria-pressed={!showEmpty} className="dlq-chip" onClick={() => setShowEmpty(false)} type="button">Đang có tin lỗi</button>
              <button aria-pressed={showEmpty} className="dlq-chip" onClick={() => setShowEmpty(true)} type="button">Tất cả hàng đợi</button>
            </div>
            <div aria-label="Lọc theo dịch vụ" className="dlq-chips" role="group">
              <button aria-pressed={serviceKey === ''} className="dlq-chip" onClick={() => setServiceKey('')} type="button">Mọi dịch vụ</button>
              {board.data.services.map(({ service, rows: queues }) => {
                const count = queues?.reduce((sum, row) => sum + row.messages, 0)
                return (
                  <button aria-pressed={serviceKey === service.key} className="dlq-chip" key={service.key} onClick={() => setServiceKey(service.key)} type="button">
                    {service.name}
                    <span className={`dlq-count${count ? ' is-waiting' : ''}`}>{count ?? '!'}</span>
                  </button>
                )
              })}
            </div>
          </section>
          <section aria-label="Danh sách hàng đợi" className="adm-block">
            <div className="adm-table-wrap">
              <table className="adm-table dlq-table">
                <caption className="adm-sr-only">Hàng đợi lỗi</caption>
                <thead><tr><th className="adm-stt" scope="col">STT</th><th scope="col">Dịch vụ</th><th scope="col">Hàng đợi</th><th scope="col">Tin đang chờ</th><th className="adm-col-actions" scope="col">Hành động</th></tr></thead>
                <tbody>
                  {visible.length === 0 ? <tr><td className="adm-muted" colSpan={5}>{showEmpty ? 'Chưa có hàng đợi nào.' : 'Không có tin lỗi nào.'}</td></tr> : visible.map(({ service, row }, index) => (
                    <tr key={row.deadLetterQueue}>
                      <td className="adm-stt">{(current - 1) * PAGE_SIZE + index + 1}</td>
                      <td><strong>{service.name}</strong><small>{service.scope}</small></td>
                      <td><strong>{shortQueueName(row.queue, service.key)}</strong><small>{row.deadLetterQueue}</small></td>
                      <td><span className={`adm-badge ${row.messages > 0 ? 'adm-badge--danger' : 'adm-badge--muted'}`}>{row.messages > 0 ? `${row.messages} tin` : 'Trống'}</span></td>
                      <td className="adm-col-actions">
                        {row.messages > 0 ? (
                          <AdminRowMenu
                            items={[
                              { key: 'view', label: 'Xem tin', icon: <Eye aria-hidden="true" size={17} />, onSelect: () => setOpened({ service, queue: row.deadLetterQueue }) },
                              { key: 'replay', label: 'Chạy lại', icon: <RotateCcw aria-hidden="true" size={17} />, disabled: running !== null, onSelect: () => void replay(service, row) },
                            ]}
                            label={`Hành động của ${row.deadLetterQueue}`}
                          />
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {shown.length > 0 ? <AdminPager noun="hàng đợi" onPage={setPage} page={current} pageCount={pageCount} total={shown.length} /> : null}
          </section>
        </>
      ) : null}
      {opened ? <DeadLetterMessagesModal onClose={() => setOpened(null)} queue={opened.queue} service={opened.service} /> : null}
    </AdminPage>
  )
}
