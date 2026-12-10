/**
 * Save and finish, at the bottom of the grading pane: the buttons and the confirmation before the review is final. What went
 * the server reports is shown as a toast by the screen; client validation stays next to the form.
 */
export function GradingActionBar({ busy, confirming, ready, onSave, onAskConfirm, onConfirm, onBack }: {
  busy: 'save' | 'complete' | null
  confirming: boolean
  /** False keeps "Hoàn tất chấm" closed. */
  ready: boolean
  onSave: () => void
  onAskConfirm: () => void
  onConfirm: () => void
  onBack: () => void
}) {
  return (
    <footer className="eg-actionbar">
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
    </footer>
  )
}
