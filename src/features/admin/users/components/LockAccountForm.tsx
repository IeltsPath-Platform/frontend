import { useState, type FormEvent } from 'react'
import { LOCK_REASON_LABEL } from '../lib/userLabels'
import { LOCK_REASONS, type LockReason, type User } from '../types'

/** Asks why an account is being locked; the reason goes to the account's log. */
export function LockAccountForm({ user, onCancel, onLock }: { user: User; onCancel: () => void; onLock: (reason: LockReason) => Promise<void> }) {
  const [reason, setReason] = useState<LockReason | ''>('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!reason) return
    setSaving(true)
    await onLock(reason)
    setSaving(false)
  }

  return (
    <form className="um-form" onSubmit={(event) => void submit(event)}>
      <p>{user.email} sẽ không đăng nhập được cho đến khi được mở khóa.</p>
      <label className="adm-field"><span>Lý do khóa</span>
        <select className="adm-select" onChange={(event) => setReason(event.target.value as LockReason | '')} value={reason}>
          <option value="">Chọn lý do</option>
          {LOCK_REASONS.map((value) => <option key={value} value={value}>{LOCK_REASON_LABEL[value]}</option>)}
        </select>
      </label>
      <div className="adm-form-footer">
        <button className="adm-btn" disabled={saving} onClick={onCancel} type="button">Hủy</button>
        <button className="adm-btn adm-btn--danger" disabled={saving || !reason} type="submit">Khóa tài khoản</button>
      </div>
    </form>
  )
}
