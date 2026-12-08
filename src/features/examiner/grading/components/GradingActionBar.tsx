import { timeOfDay } from '../lib/gradingLabels'

/**
 * Save and finish, at the bottom of the grading pane: what went wrong, the confirmation before the review is final, and when the
 * draft was last saved. The screen owns the work; this only shows the buttons for it.
 */
export function GradingActionBar({ busy, confirming, error, ready, savedAt, onSave, onAskConfirm, onConfirm, onBack }: {
  busy: 'save' | 'complete' | null
  confirming: boolean
  error: string | null
  /** False keeps "Hoàn tất chấm" closed. */
  ready: boolean
  savedAt: string | null
  onSave: () => void
  onAskConfirm: () => void
  onConfirm: () => void
  onBack: () => void
}) {
  return (
    <footer className="eg-actionbar">
      {error ? <p className="adm-alert adm-alert--error" role="alert">{error}</p> : null}
      {confirming ? (
        <div aria-label="Xác nhận hoàn tất" className="adm-alert" role="group">
          <p>Sau khi hoàn tất, học viên nhận kết quả và bạn không sửa được nữa.</p>
          <div className="adm-eg-actions">
            <button className="adm-btn adm-btn--primary ex-action" disabled={busy !== null} onClick={onConfirm} type="button">{busy === 'complete' ? 'Đang gửi…' : 'Xác nhận hoàn tất'}</button>
            <button className="adm-btn ex-action" disabled={busy !== null} onClick={onBack} type="button">Quay lại chấm</button>
          </div>
        </div>
      ) : (
        <div className="adm-eg-actions">
          <button className="adm-btn ex-action" disabled={busy !== null} onClick={onSave} type="button">{busy === 'save' ? 'Đang lưu…' : 'Lưu nháp'}</button>
          <button className="adm-btn adm-btn--primary ex-action" disabled={busy !== null || !ready} onClick={onAskConfirm} type="button">Hoàn tất chấm</button>
        </div>
      )}
      {savedAt ? <p className="adm-muted" role="status">Đã lưu nháp lúc {timeOfDay(savedAt)}</p> : null}
    </footer>
  )
}
