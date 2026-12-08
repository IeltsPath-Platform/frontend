import { AdminError, AdminLoading } from '../../components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { useInfiniteList } from '../../lib/useInfiniteList'
import { listAuthEvents } from '../api/userAdminApi'
import { auditDetailText, auditEventLabel } from '../lib/auditLabels'
import '../user-security.css'

const PAGE_SIZE = 20

const eventTime = (value: string) => new Date(value).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })

/** The security log of one account: what changed, when, and which administrator did it. Kept for 365 days. */
export function AccountAuditLog({ userId, actorName }: { userId: string; actorName: (actorId: string) => string }) {
  const log = useInfiniteList(`auth-events:${userId}`, async (page, signal) => {
    const result = await listAuthEvents(userId, page, PAGE_SIZE, signal)
    return { content: result.items, page, totalElements: result.total, totalPages: Math.ceil(result.total / PAGE_SIZE) }
  })

  return (
    <section aria-label="Nhật ký tài khoản" className="um-history">
      <div className="um-history__head">
        <h3>Nhật ký tài khoản</h3>
        {log.items.length > 0 ? <InfiniteCount items={log.items.length} noun="sự kiện" total={log.total} /> : null}
      </div>
      {log.status === 'loading' && log.items.length === 0 ? <AdminLoading label="Đang tải nhật ký…" /> : null}
      {log.status === 'error' ? <AdminError message={log.error ?? 'Không tải được nhật ký.'} onRetry={log.reload} /> : null}
      {log.status === 'success' && log.items.length === 0 ? <p className="adm-muted um-history__empty">Chưa có sự kiện nào.</p> : null}
      {log.items.length > 0 ? (
        <ol className="um-timeline">
          {log.items.map((event) => {
            const detail = auditDetailText(event.detail)
            const actor = event.detail?.actorId ? actorName(event.detail.actorId) : null
            return (
              <li className="um-timeline__item" key={event.id}>
                <div className="um-timeline__main">
                  <strong>{auditEventLabel(event.eventType)}</strong>
                  {detail !== '—' ? <span className="um-timeline__detail">{detail}</span> : null}
                  {actor ? <span className="um-timeline__actor">bởi {actor}</span> : null}
                </div>
                <time dateTime={event.createdAt}>{eventTime(event.createdAt)}</time>
              </li>
            )
          })}
        </ol>
      ) : null}
      <InfiniteSentinel as="div" hasMore={log.hasMore} itemCount={log.items.length} loadingMore={log.loadingMore} moreError={log.moreError} noun="sự kiện" onReachEnd={log.loadMore} onRetry={log.retryMore} resetKey={userId} />
    </section>
  )
}
