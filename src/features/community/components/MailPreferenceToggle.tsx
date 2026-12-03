import { Mail } from 'lucide-react'
import { useEffect, useState } from 'react'
import { communityApi } from '../api/communityApi'

/**
 * Switch for learning emails: essay graded, result ready, late grading, and (for examiners) new jobs and jobs due soon.
 * Security and billing emails are always sent, so they have no switch here.
 */
export function MailPreferenceToggle() {
  const [learning, setLearning] = useState<boolean | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    communityApi.mailPreferences()
      .then((preferences) => setLearning(preferences.learning))
      .catch(() => setError('Không tải được tùy chọn email.'))
  }, [])

  async function change(next: boolean) {
    const previous = learning
    setLearning(next)
    setError('')
    try {
      const saved = await communityApi.updateMailPreferences(next)
      setLearning(saved.learning)
    } catch {
      setLearning(previous)
      setError('Không lưu được tùy chọn. Hãy thử lại.')
    }
  }

  return (
    <section className="notification-preferences-group" aria-labelledby="mail-preference-title">
      <h2 id="mail-preference-title">Email</h2>
      {error && <p className="notification-preferences-error" role="alert">{error}</p>}
      {learning !== null && (
        <ul className="notification-preferences-list">
          <li className={learning ? 'is-on' : ''}>
            <span className="notification-preferences-icon tone-blue" aria-hidden="true"><Mail size={20} /></span>
            <div className="notification-preferences-text">
              <strong>Email học tập</strong>
              <p>Nhận email khi bài viết được chấm, có kết quả bài thi, hoặc (với giáo viên chấm bài) khi có bài mới và bài sắp quá hạn. Email về bảo mật và thanh toán luôn được gửi.</p>
            </div>
            <label className="notification-switch"><span className="sr-only">Email học tập</span>
              <input type="checkbox" role="switch" checked={learning} onChange={(event) => void change(event.target.checked)} />
              <span className="notification-switch-track" aria-hidden="true"><span className="notification-switch-thumb" /></span>
            </label>
          </li>
        </ul>
      )}
    </section>
  )
}
