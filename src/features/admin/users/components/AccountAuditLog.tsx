import { AdminError, AdminLoading } from '../../components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { useCursorList } from '../../lib/useCursorList'
import { useState } from 'react'
import { searchAuthEvents } from '../api/userAdminApi'
import { auditDetailText, auditEventLabel, EVENT_LABEL } from '../lib/auditLabels'
import '../user-security.css'


/** The security log of one account: what changed, when, and which administrator did it. Kept for 365 days. */
export function AccountAuditLog({ userId, actorName }: { userId: string; actorName: (actorId: string) => string }) {
  const [q, setQ] = useState('')
  const [eventType, setEventType] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const key = `auth-events:${userId}:${q}:${eventType}:${from}:${to}`
  const log = useCursorList(key, (cursor, signal) => searchAuthEvents(userId, { q, eventType: eventType || undefined, from: from ? new Date(from).toISOString() : undefined, to: to ? new Date(to).toISOString() : undefined }, cursor, signal))
  const items = log.items

  return (
    <section aria-label="Nhật ký tài khoản" className="um-history">
      <h3>Nhật ký tài khoản</h3>
      <input className="adm-input" aria-label="Tìm trong nhật ký tài khoản" placeholder="Tìm sự kiện, mã đối chiếu hoặc IP được hiển thị" value={q} onChange={(event) => setQ(event.target.value)} />
      <div className="adm-filters"><select className="adm-select" aria-label="Loại sự kiện" value={eventType} onChange={(event) => setEventType(event.target.value)}><option value="">Mọi sự kiện</option>{Object.entries(EVENT_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><label className="adm-field">Từ thời điểm<input type="datetime-local" className="adm-input" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label className="adm-field">Trước thời điểm<input type="datetime-local" className="adm-input" value={to} onChange={(event) => setTo(event.target.value)} /></label></div>
      <InfiniteCount items={items.length} total={log.total} noun="sự kiện" />
      {log.status === 'loading' ? <AdminLoading label="Đang tải nhật ký…" /> : null}
      {log.status === 'error' ? <AdminError message={log.error ?? 'Không tải được nhật ký.'} onRetry={log.reload} /> : null}
      {log.status === 'success' ? (
        <>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <caption className="adm-sr-only">Nhật ký tài khoản</caption>
              <thead><tr><th scope="col">Thời gian</th><th scope="col">Sự kiện</th><th scope="col">Chi tiết</th><th scope="col">Người thực hiện</th></tr></thead>
              <tbody>
                {items.length === 0 ? <tr><td className="adm-muted" colSpan={4}>Chưa có sự kiện nào.</td></tr> : items.map((event) => (
                  <tr key={event.id}>
                    <td>{new Date(event.createdAt).toLocaleString('vi-VN')}</td>
                    <td>{auditEventLabel(event.eventType)}</td>
                    <td>{auditDetailText(event.detail)}</td>
                    <td>{event.detail?.actorId ? actorName(event.detail.actorId) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <InfiniteSentinel hasMore={log.hasMore} loadingMore={log.loadingMore} moreError={log.moreError} itemCount={items.length} onReachEnd={log.loadMore} onRetry={log.retryMore} resetKey={key} noun="sự kiện" />
        </>
      ) : null}
    </section>
  )
}
