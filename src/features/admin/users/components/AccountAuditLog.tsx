import { AdminError, AdminLoading } from '../../components/AdminState'
import { AdminPager } from '../../components/AdminPager'
import { useAdminResource } from '../../lib/useAdminResource'
import { usePage } from '../../../point-management/shared/paging'
import { listAuthEvents } from '../api/userAdminApi'
import { auditDetailText, auditEventLabel } from '../lib/auditLabels'
import '../user-security.css'

const PAGE_SIZE = 6

/** The security log of one account: what changed, when, and which administrator did it. Kept for 365 days. */
export function AccountAuditLog({ userId, actorName }: { userId: string; actorName: (actorId: string) => string }) {
  const [page, setPage] = usePage(userId)
  const log = useAdminResource(`auth-events:${userId}:${page}`, (signal) => listAuthEvents(userId, page - 1, PAGE_SIZE, signal))
  const items = log.data?.items ?? []
  const total = log.data?.total ?? 0

  return (
    <section aria-label="Nhật ký tài khoản" className="um-history">
      <h3>Nhật ký tài khoản</h3>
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
          {total > 0 ? <AdminPager noun="sự kiện" onPage={setPage} page={page} pageCount={Math.ceil(total / PAGE_SIZE)} total={total} /> : null}
        </>
      ) : null}
    </section>
  )
}
