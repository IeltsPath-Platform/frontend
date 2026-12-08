import { AdminError, AdminLoading } from '../../components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { useInfiniteList } from '../../lib/useInfiniteList'
import { listAuthEvents } from '../api/userAdminApi'
import { auditDetailText, auditEventLabel } from '../lib/auditLabels'
import '../user-security.css'

const PAGE_SIZE = 20

/** The security log of one account: what changed, when, and which administrator did it. Kept for 365 days. */
export function AccountAuditLog({ userId, actorName }: { userId: string; actorName: (actorId: string) => string }) {
  const log = useInfiniteList(`auth-events:${userId}`, async (page, signal) => {
    const result = await listAuthEvents(userId, page, PAGE_SIZE, signal)
    return { content: result.items, page, totalElements: result.total, totalPages: Math.ceil(result.total / PAGE_SIZE) }
  })

  if (log.status === 'loading' && log.items.length === 0) return <AdminLoading label="Đang tải nhật ký…" />
  if (log.status === 'error') return <AdminError message={log.error ?? 'Không tải được nhật ký.'} onRetry={log.reload} />

  return (
    <section aria-label="Nhật ký tài khoản" className="um-history">
      <h3>Nhật ký tài khoản</h3>
      <InfiniteCount items={log.items.length} noun="sự kiện" total={log.total} />
      <div className="adm-table-wrap">
        <table className="adm-table">
          <caption className="adm-sr-only">Nhật ký tài khoản</caption>
          <thead><tr><th scope="col">Thời gian</th><th scope="col">Sự kiện</th><th scope="col">Chi tiết</th><th scope="col">Người thực hiện</th></tr></thead>
          <tbody>
            {log.items.length === 0 && log.status === 'success' ? <tr><td className="adm-muted" colSpan={4}>Chưa có sự kiện nào.</td></tr> : log.items.map((event) => (
              <tr key={event.id}>
                <td>{new Date(event.createdAt).toLocaleString('vi-VN')}</td>
                <td>{auditEventLabel(event.eventType)}</td>
                <td>{auditDetailText(event.detail)}</td>
                <td>{event.detail?.actorId ? actorName(event.detail.actorId) : '—'}</td>
              </tr>
            ))}
            <tr><td colSpan={4}><InfiniteSentinel as="div" hasMore={log.hasMore} itemCount={log.items.length} loadingMore={log.loadingMore} moreError={log.moreError} noun="sự kiện" onReachEnd={log.loadMore} onRetry={log.retryMore} resetKey={userId} /></td></tr>
          </tbody>
        </table>
      </div>
    </section>
  )
}
