import { ArrowLeft, Bell, BookOpen, Heart, UserPlus, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SiteNavbar } from '@/components/SiteNavbar'
import { useAuthSession } from '@/features/auth/authSession'
import { hasAnyRole } from '@/features/auth/staffRoles'
import { communityApi, type NotificationPreference } from '../api/communityApi'
import { MailPreferenceToggle } from '../components/MailPreferenceToggle'
import { isAiResultReportResolved } from '../lib/notificationView'
import './community.css'
import './NotificationPreferencesPage.css'
import { Loading } from '@/components/loading/Loading'

const labels: Record<string, { title: string; description: string; icon: LucideIcon; tone: string }> = {
  'community.post-reacted.v1': { title: 'Cảm xúc với thẻ thành tích', description: 'Khi có người thả tim hoặc cổ vũ thẻ thành tích bạn chia sẻ.', icon: Heart, tone: 'rose' },
  'community.user-followed.v1': { title: 'Lượt theo dõi mới', description: 'Khi có người bắt đầu theo dõi bạn.', icon: UserPlus, tone: 'green' },
  'assessment.grading-requested.v1': { title: 'Bài viết cần chấm', description: 'Khi học viên chọn bạn chấm bài.', icon: Bell, tone: 'amber' },
  'assessment.grading-due-soon.v1': { title: 'Sắp đến hạn chấm', description: 'Nhắc khi bài được giao sắp đến hạn.', icon: Bell, tone: 'amber' },
  'assessment.grading-overdue.v1': { title: 'Bài chấm quá hạn', description: 'Khi bài viết bạn chọn chấm bị quá hạn.', icon: Bell, tone: 'rose' },
  'assessment.grading-completed.v1': { title: 'Đã có kết quả chấm', description: 'Khi bài viết của bạn được chấm xong.', icon: Bell, tone: 'green' },
  'access.subscription-granted.v1': { title: 'Đã kích hoạt Premium', description: 'Khi quyền Premium được cấp cho tài khoản.', icon: Bell, tone: 'violet' },
  'access.subscription-expiry-notice.v1': { title: 'Premium sắp hết hạn', description: 'Nhắc khi quyền Premium sắp hết hạn hoặc đã hết hạn.', icon: Bell, tone: 'amber' },
  'assessment.result-ready.v1': { title: 'Đã có kết quả bài thi', description: 'Khi kết quả bài thi đã sẵn sàng.', icon: Bell, tone: 'green' },
  'library.vocabulary-review-due.v1': { title: 'Từ vựng đến hạn ôn', description: 'Nhắc mỗi sáng khi bạn có từ vựng đến hạn ôn tập.', icon: BookOpen, tone: 'blue' },
}

/** The answer to a report of an AI result: its type is matched by name, since it is not one of the versioned event names. */
const AI_RESULT_REPORT_LABEL = { title: 'Phản hồi báo cáo kết quả AI', description: 'Khi giám khảo trả lời báo cáo kết quả AI bạn đã gửi.', icon: Bell, tone: 'green' }
const labelOf = (eventType: string) => labels[eventType] ?? (isAiResultReportResolved(eventType) ? AI_RESULT_REPORT_LABEL : { title: eventType, description: '', icon: Bell, tone: 'blue' })

/** Community has no comments any more; an older server may still list these switches, so they are never shown. */
const RETIRED = new Set(['community.post-commented.v1', 'community.comment-replied.v1', 'community.comment-mentioned.v1'])

const roleGroups = [
  { id: 'learner', title: 'Học viên', eventTypes: new Set([
    'community.post-reacted.v1', 'community.user-followed.v1', 'access.subscription-granted.v1', 'access.subscription-expiry-notice.v1',
    'assessment.result-ready.v1', 'assessment.grading-completed.v1', 'assessment.grading-overdue.v1',
    'library.vocabulary-review-due.v1',
  ]) },
  { id: 'examiner', title: 'Giám khảo', eventTypes: new Set([
    'assessment.grading-requested.v1', 'assessment.grading-due-soon.v1',
  ]) },
]

export function NotificationPreferencesPage() {
  // The server lists every type for every account; grading-queue reminders only concern examiners.
  const isExaminer = hasAnyRole(useAuthSession().roles, ['EXAMINER'])
  const [preferences, setPreferences] = useState<NotificationPreference[]>([])
  const [error, setError] = useState('')
  useEffect(() => { void communityApi.notificationPreferences().then((items) => setPreferences(items.filter((item) => !RETIRED.has(item.eventType)))).catch(() => setError('Không thể tải tùy chọn thông báo.')) }, [])
  const changePreference = async (eventType: string, enabled: boolean) => {
    const previous = preferences
    setPreferences((items) => items.map((item) => item.eventType === eventType ? { ...item, enabled } : item))
    try { await communityApi.updateNotificationPreference(eventType, enabled); setError('') }
    catch { setPreferences(previous); setError('Không thể lưu tùy chọn. Hãy thử lại.') }
  }
  const examinerTypes = roleGroups.find((group) => group.id === 'examiner')!.eventTypes
  const shown = isExaminer ? preferences : preferences.filter((item) => !examinerTypes.has(item.eventType))
  const activeCount = shown.filter((item) => item.enabled).length
  const groupedPreferences = roleGroups.filter((group) => group.id !== 'examiner' || isExaminer).map((group) => ({
    ...group,
    items: preferences.filter((preference) => group.eventTypes.has(preference.eventType) || (group.id === 'learner' && isAiResultReportResolved(preference.eventType))),
  })).filter((group) => group.items.length > 0)
  const ungroupedPreferences = preferences.filter((preference) => !isAiResultReportResolved(preference.eventType) && !roleGroups.some((group) => group.eventTypes.has(preference.eventType)))
  return <div className="community-page"><SiteNavbar /><main className="notification-preferences-page">
    <Link className="notification-preferences-back" to="/community"><ArrowLeft size={16} aria-hidden="true" /> Quay lại cộng đồng</Link>
    <header className="notification-preferences-hero">
      <span className="notification-preferences-hero-icon" aria-hidden="true"><Bell size={26} /></span>
      <div>
        <h1>Tùy chọn thông báo</h1>
        <p>Bạn có thể bật hoặc tắt từng loại thông báo. Mặc định tất cả đều được bật.</p>
      </div>
      {shown.length > 0 && <span className="notification-preferences-count">{activeCount}/{shown.length} đang bật</span>}
    </header>
    {error && <p className="notification-preferences-error" role="alert">{error}</p>}
    {preferences.length === 0 && !error ? <Loading label="Đang tải tùy chọn…" /> : <>
      {groupedPreferences.map((group) => <section className="notification-preferences-group" key={group.id} aria-labelledby={`notification-group-${group.id}`}>
        <h2 id={`notification-group-${group.id}`}>{group.title}</h2>
        <ul className="notification-preferences-list">{group.items.map((preference) => {
          const label = labelOf(preference.eventType)
          const Icon = label.icon
          return <li key={preference.eventType} className={preference.enabled ? 'is-on' : ''}>
            <span className={`notification-preferences-icon tone-${label.tone}`} aria-hidden="true"><Icon size={20} /></span>
            <div className="notification-preferences-text"><strong>{label.title}</strong><p>{label.description}</p></div>
            <label className="notification-switch"><span className="sr-only">{label.title}</span>
              <input type="checkbox" role="switch" checked={preference.enabled} onChange={(event) => void changePreference(preference.eventType, event.target.checked)} />
              <span className="notification-switch-track" aria-hidden="true"><span className="notification-switch-thumb" /></span>
            </label>
          </li>
        })}</ul>
      </section>)}
      {ungroupedPreferences.length > 0 && <section className="notification-preferences-group" aria-labelledby="notification-group-other">
        <h2 id="notification-group-other">Khác</h2><ul className="notification-preferences-list">{ungroupedPreferences.map((preference) => {
      const label = labelOf(preference.eventType)
      const Icon = label.icon
      return <li key={preference.eventType} className={preference.enabled ? 'is-on' : ''}>
        <span className={`notification-preferences-icon tone-${label.tone}`} aria-hidden="true"><Icon size={20} /></span>
        <div className="notification-preferences-text"><strong>{label.title}</strong><p>{label.description}</p></div>
        <label className="notification-switch"><span className="sr-only">{label.title}</span>
          <input type="checkbox" role="switch" checked={preference.enabled} onChange={(event) => void changePreference(preference.eventType, event.target.checked)} />
          <span className="notification-switch-track" aria-hidden="true"><span className="notification-switch-thumb" /></span>
        </label>
      </li>
      })}</ul></section>}
    </>}
    <MailPreferenceToggle />
  </main></div>
}
