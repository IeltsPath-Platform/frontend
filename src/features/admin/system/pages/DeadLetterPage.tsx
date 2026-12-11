import { useDebouncedAdminSearch } from '../../adminSearch'
import { useState } from 'react'
import { Eye, RefreshCw, RotateCcw } from 'lucide-react'
import { useToast } from '@/components/toast/toastContext'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { AdminRowMenu } from '../../components/AdminRowMenu'
import { AdminPage } from '../../pages/AdminPage'
import { adminErrorMessage } from '../../lib/adminErrors'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { useAdminError } from '../../lib/useAdminError'
import { useCursorList } from '../../lib/useCursorList'
import { DEAD_LETTER_SERVICES, searchDeadLetterQueues, replayDeadLetters, type DeadLetterCount, type DeadLetterService } from '../api/deadLetterApi'
import { DeadLetterMessagesModal } from '../components/DeadLetterMessagesModal'
import { shortQueueName } from '../lib/deadLetterLabels'
import '../dead-letters.css'

/** Messages the services gave up on. Only the queues each service registers appear, so zero here is not a full health check. */
export function DeadLetterPage() {
  const keyword = useDebouncedAdminSearch()
  const { confirm, confirmDialog } = useAdminConfirm()
  const { toast } = useToast()
  const [, setError] = useAdminError()
  const [showEmpty, setShowEmpty] = useState(false)
  const [serviceKey, setServiceKey] = useState('')
  const [running, setRunning] = useState<string | null>(null)
  const [opened, setOpened] = useState<{ service: DeadLetterService; queue: string } | null>(null)

  const [sort, setSort] = useState('MESSAGES_DESC')
  const key = `dead-letter:${keyword}:${serviceKey}:${showEmpty}:${sort}`
  const [metadata, setMetadata] = useState<{ key: string; checkedAt: string; unavailable: Record<string, string>; counts: Record<string, number | null> } | null>(null)
  const board = useCursorList(key, async (cursor, signal) => {
    const result = await searchDeadLetterQueues(keyword, serviceKey, showEmpty, sort, cursor, signal)
    if (cursor === null && !signal.aborted) setMetadata({ key, checkedAt: result.checkedAt, unavailable: result.unavailableServices, counts: result.messageCounts })
    return result
  })
  const current = board.status === 'success' && metadata?.key === key ? metadata : null
  const visible = board.items.map((row) => ({ service: DEAD_LETTER_SERVICES.find((owner) => owner.key === row.service)!, row }))
  const subtitle = current
    ? `Kiểm tra lúc ${new Date(current.checkedAt).toLocaleTimeString('vi-VN')}${Object.keys(current.unavailable).length ? ' · Dữ liệu chưa đầy đủ' : ''}`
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
      {board.status === 'loading' ? <AdminLoading label="Đang đọc hàng đợi lỗi…" /> : null}
      {board.status === 'error' ? <AdminError message={board.error!} onRetry={board.reload} /> : null}
      {current && Object.entries(current.unavailable).map(([service, message]) => (
        <AdminError key={service} message={`${service}: ${message}`} onRetry={board.refresh} />
      ))}
      {board.status === 'success' ? (
        <>
          <section aria-label="Bộ lọc" className="adm-block dlq-filters">
            <div aria-label="Chọn hàng đợi hiển thị" className="dlq-chips" role="group">
              <button aria-pressed={!showEmpty} className="dlq-chip" onClick={() => setShowEmpty(false)} type="button">Đang có tin lỗi</button>
              <button aria-pressed={showEmpty} className="dlq-chip" onClick={() => setShowEmpty(true)} type="button">Tất cả hàng đợi</button>
            </div>
            <div aria-label="Lọc theo dịch vụ" className="dlq-chips" role="group">
              <button aria-pressed={serviceKey === ''} className="dlq-chip" onClick={() => setServiceKey('')} type="button">Mọi dịch vụ</button>
              {DEAD_LETTER_SERVICES.map((service) => {
                const count = current?.counts[service.key]
                return (
                  <button aria-pressed={serviceKey === service.key} className="dlq-chip" key={service.key} onClick={() => setServiceKey(service.key)} type="button">
                    {service.name}
                    <span className={`dlq-count${count ? ' is-waiting' : ''}`}>{count ?? '—'}</span>
                  </button>
                )
              })}
            </div>
          </section>
          <label className="adm-field"><span>Sắp xếp</span><select className="adm-select" value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="MESSAGES_DESC">Nhiều tin nhất</option><option value="MESSAGES_ASC">Ít tin nhất</option><option value="NAME_ASC">Tên hàng đợi</option>
          </select></label>
          <section aria-label="Danh sách hàng đợi" className="adm-block">
            <div className="adm-table-wrap">
              <table className="adm-table dlq-table">
                <caption className="adm-sr-only">Hàng đợi lỗi</caption>
                <thead><tr><th className="adm-stt" scope="col">STT</th><th scope="col">Dịch vụ</th><th scope="col">Hàng đợi</th><th scope="col">Tin đang chờ</th><th className="adm-col-actions" scope="col">Hành động</th></tr></thead>
                <tbody>
                  {visible.length === 0 ? <tr><td className="adm-muted" colSpan={5}>{current && Object.keys(current.unavailable).length ? 'Chưa đủ dữ liệu để xác định các hàng đợi phù hợp.' : keyword ? 'Không có hàng đợi khớp từ khóa.' : showEmpty ? 'Chưa có hàng đợi nào.' : 'Không có tin lỗi nào.'}</td></tr> : visible.map(({ service, row }, index) => (
                    <tr key={row.id}>
                      <td className="adm-stt">{index + 1}</td>
                      <td><strong>{service.name}</strong><small>{service.scope}</small></td>
                      <td><strong>{shortQueueName(row.queue, service.key)}</strong><small>{row.deadLetterQueue}</small></td>
                      <td><span className={`adm-badge ${row.messages !== null && row.messages > 0 ? 'adm-badge--danger' : 'adm-badge--muted'}`}>{row.messages !== null && row.messages > 0 ? `${row.messages} tin` : row.messages === null ? 'Chưa xác định' : 'Trống'}</span></td>
                      <td className="adm-col-actions">
                        {row.messages !== null && row.messages > 0 ? (
                          <AdminRowMenu
                            items={[
                              { key: 'view', label: 'Xem tin', icon: <Eye aria-hidden="true" size={17} />, onSelect: () => setOpened({ service, queue: row.deadLetterQueue }) },
                              { key: 'replay', label: 'Chạy lại', icon: <RotateCcw aria-hidden="true" size={17} />, disabled: running !== null, onSelect: () => void replay(service, { ...row, messages: row.messages! }) },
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
            <InfiniteCount items={visible.length} total={board.total} noun="hàng đợi" />
            <InfiniteSentinel hasMore={board.hasMore} itemCount={visible.length} loadingMore={board.loadingMore} moreError={board.moreError} noun="hàng đợi" onReachEnd={board.loadMore} onRetry={board.retryMore} resetKey={key} />
          </section>
        </>
      ) : null}
      {opened ? <DeadLetterMessagesModal onClose={() => setOpened(null)} queue={opened.queue} service={opened.service} /> : null}
    </AdminPage>
  )
}
