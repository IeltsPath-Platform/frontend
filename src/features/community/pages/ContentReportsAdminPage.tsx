import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ExternalLink, EyeOff, Flag, MessageSquare, FileText, RefreshCw, ShieldAlert } from 'lucide-react'
import { SiteNavbar } from '@/components/SiteNavbar'
import { useAuthSession } from '@/features/auth/authSession'
import { communityApi, type ContentReportQueueItem } from '../api/communityApi'
import './community.css'
import './ContentReportsAdminPage.css'

type Decision = 'DISMISS' | 'HIDE_CONTENT'

const shortId = (id: string) => `${id.slice(0, 8)}…`
const formatTime = (iso: string) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

export function ContentReportsAdminPage() {
  const { roles } = useAuthSession()
  const isAdmin = Boolean(roles?.includes('ADMIN'))
  const [items, setItems] = useState<ContentReportQueueItem[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [pendingId, setPendingId] = useState<string | null>(null)

  const fetchQueue = useCallback(async () => {
    try { setItems((await communityApi.pendingReports()).content); setError('') }
    catch { setError('Không thể tải hàng chờ báo cáo.') }
    finally { setLoading(false) }
  }, [])

  const load = () => {
    setLoading(true)
    void fetchQueue()
  }

  useEffect(() => {
    if (!isAdmin) return
    void (async () => { await fetchQueue() })()
  }, [isAdmin, fetchQueue])

  const resolve = async (item: ContentReportQueueItem, decision: Decision) => {
    setPendingId(item.id)
    try {
      await communityApi.resolveReport(item.id, decision)
      setItems((current) => current.filter((entry) => entry.id !== item.id))
      setError('')
    } catch {
      setError('Không thể xử lý báo cáo. Hãy tải lại hàng chờ.')
    } finally {
      setPendingId(null)
    }
  }

  return (
    <div className="community-page">
      <SiteNavbar />
      <main className="report-queue">
        <header className="report-queue__head">
          <div>
            <p className="community-eyebrow">Quản trị cộng đồng</p>
            <h1>Hàng chờ báo cáo</h1>
            <p className="report-queue__sub">Báo cáo cũ nhất hiện trước. Ẩn nội dung sẽ đóng mọi báo cáo khác về cùng nội dung.</p>
          </div>
          {isAdmin && !loading && (
            <div className="report-queue__tools">
              <span className="report-queue__count" aria-live="polite">{items.length} đang chờ</span>
              <button type="button" className="report-queue__refresh" onClick={load}>
                <RefreshCw size={16} aria-hidden="true" /> Tải lại
              </button>
            </div>
          )}
        </header>

        {!isAdmin ? (
          <p className="report-queue__notice report-queue__notice--error" role="alert">
            <ShieldAlert size={18} aria-hidden="true" /> Bạn không có quyền xem hàng chờ này.
          </p>
        ) : loading ? (
          <div className="report-queue__list" role="status" aria-label="Đang tải báo cáo…">
            {[0, 1].map((key) => <div key={key} className="report-card report-card--skeleton" />)}
          </div>
        ) : (
          <>
            {error && (
              <p className="report-queue__notice report-queue__notice--error" role="alert">
                {error} <button type="button" onClick={load}>Thử lại</button>
              </p>
            )}
            {items.length === 0 && !error ? (
              <div className="report-queue__empty">
                <CheckCircle2 size={40} aria-hidden="true" />
                <p>Không có báo cáo đang chờ.</p>
                <span>Cộng đồng đang sạch. Báo cáo mới sẽ xuất hiện ở đây.</span>
              </div>
            ) : (
              <ul className="report-queue__list">
                {items.map((item) => {
                  const isPost = item.contentType === 'POST'
                  const busy = pendingId === item.id
                  return (
                    <li key={item.id} className="report-card" aria-busy={busy}>
                      <div className="report-card__meta">
                        <span className={`report-card__type report-card__type--${isPost ? 'post' : 'comment'}`}>
                          {isPost ? <FileText size={14} aria-hidden="true" /> : <MessageSquare size={14} aria-hidden="true" />}
                          {isPost ? 'Bài viết' : 'Bình luận'}
                        </span>
                        <time dateTime={item.createdAt}>{formatTime(item.createdAt)}</time>
                      </div>

                      <p className={`report-card__preview${item.contentPreview ? '' : ' report-card__preview--missing'}`}>
                        {item.contentPreview ?? 'Nội dung không còn tồn tại.'}
                      </p>

                      <div className="report-card__reason">
                        <Flag size={15} aria-hidden="true" />
                        <blockquote>{item.reason}</blockquote>
                      </div>

                      <div className="report-card__people">
                        <small>Người báo cáo: {item.reporterDisplayName || shortId(item.reporterId)}</small>
                        {item.contentAuthorId && <small> · Tác giả: {item.contentAuthorDisplayName || shortId(item.contentAuthorId)}</small>}
                      </div>

                      <footer className="report-card__actions">
                        <Link className="report-card__open" to={isPost ? `/community/posts/${item.contentId}` : '/community'}>
                          <ExternalLink size={15} aria-hidden="true" /> Mở nội dung
                        </Link>
                        <div className="report-card__decide">
                          <button type="button" className="report-card__dismiss" disabled={busy} onClick={() => void resolve(item, 'DISMISS')}>Bỏ qua</button>
                          <button type="button" className="report-card__hide" disabled={busy} onClick={() => void resolve(item, 'HIDE_CONTENT')}>
                            <EyeOff size={15} aria-hidden="true" />Ẩn nội dung
                          </button>
                        </div>
                      </footer>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </main>
    </div>
  )
}
