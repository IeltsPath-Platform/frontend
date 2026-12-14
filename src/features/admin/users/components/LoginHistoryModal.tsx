import { AdminError, AdminLoading } from '../../components/AdminState'
import { AdminModal } from '../../components/AdminLayer'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { useCursorList } from '../../lib/useCursorList'
import { useState } from 'react'
import { searchLoginHistory } from '../api/loginHistoryApi'
import { deviceLabel } from '@/lib/deviceLabel'
import { loginResultLabel } from '../lib/loginHistoryLabels'
import type { User } from '../types'
import '../users.css'
import '../user-security.css'


function LoginHistoryTable({ userId }: { userId: string }) {
  const [q, setQ] = useState('')
  const [success, setSuccess] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const key = `login-history:${userId}:${q}:${success}:${from}:${to}`
  const history = useCursorList(key, (cursor, signal) => searchLoginHistory(userId, { q, success: success === '' ? undefined : success === 'true', from: from ? new Date(from).toISOString() : undefined, to: to ? new Date(to).toISOString() : undefined }, cursor, signal))

  const items = history.items

  return (
    <div className="um-history">
      <div className="adm-filters"><input className="adm-input" aria-label="Tìm trong lịch sử đăng nhập" placeholder="Tìm IP hoặc thiết bị" value={q} onChange={(event) => setQ(event.target.value)} /><select className="adm-select" aria-label="Kết quả đăng nhập" value={success} onChange={(event) => setSuccess(event.target.value)}><option value="">Tất cả kết quả</option><option value="true">Thành công</option><option value="false">Thất bại</option></select></div>
      <InfiniteCount items={items.length} noun="lượt" total={history.total} />
      <div className="adm-filters"><label className="adm-field">Từ thời điểm<input type="datetime-local" className="adm-input" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label className="adm-field">Trước thời điểm<input type="datetime-local" className="adm-input" value={to} onChange={(event) => setTo(event.target.value)} /></label></div>
      {history.status === 'loading' ? <AdminLoading label="Đang tải lịch sử đăng nhập…" /> : null}
      {history.status === 'error' ? <AdminError message={history.error ?? 'Không tải được lịch sử đăng nhập.'} onRetry={history.reload} /> : null}
      <div className="adm-table-wrap">
        <table className="adm-table">
          <caption className="adm-sr-only">Lịch sử đăng nhập</caption>
          <thead><tr><th className="adm-stt" scope="col">STT</th><th scope="col">Thời gian</th><th scope="col">Kết quả</th><th scope="col">Địa chỉ IP</th><th scope="col">Thiết bị</th></tr></thead>
          <tbody>{items.length === 0 && history.status === 'success' ? <tr><td className="adm-muted adm-kp-table__empty" colSpan={5}>Chưa có lượt đăng nhập nào.</td></tr> : items.map((attempt, index) => (
            <tr key={attempt.id}>
              <td className="adm-stt">{index + 1}</td>
              <td>
                <div className="um-history-time">
                  <strong>{new Date(attempt.createdAt).toLocaleTimeString('vi-VN')}</strong>
                  <span className="adm-muted">{new Date(attempt.createdAt).toLocaleDateString('vi-VN')}</span>
                </div>
              </td>
              <td><span className={`adm-badge ${attempt.success ? 'adm-badge--ok' : 'adm-badge--danger'}`}>{loginResultLabel(attempt)}</span></td>
              <td className="um-history-ip">{attempt.ipAddress || '—'}</td>
              <td title={attempt.userAgent ?? undefined}>{deviceLabel(attempt.userAgent)}</td>
            </tr>
          ))}<tr><td colSpan={5}><InfiniteSentinel as="div" hasMore={history.hasMore} itemCount={items.length} loadingMore={history.loadingMore} moreError={history.moreError} noun="lượt" onReachEnd={history.loadMore} onRetry={history.retryMore} resetKey={key} /></td></tr></tbody>
        </table>
      </div>
    </div>
  )
}

export function LoginHistoryModal({ user, onClose }: { user: User; onClose: () => void }) {
  return (
    <AdminModal title="Lịch sử đăng nhập" description={user.fullName ? `${user.fullName} · ${user.email}` : user.email} onClose={onClose}>
      {() => <LoginHistoryTable userId={user.id} />}
    </AdminModal>
  )
}
