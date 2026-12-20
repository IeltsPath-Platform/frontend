import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import { requiredText } from '@/lib/validation/fields'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import { AdminField } from '@/features/admin/components/AdminField'
import { adminErrorMessage } from '@/features/admin/lib/adminErrors'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import { managerApi, type Learner } from '../api/pointApi'

const REASON_MAX = 500

const adjustPointsSchema = z.object({
  delta: z.string().superRefine((value, ctx) => {
    const text = value.trim()
    if (text === '') ctx.addIssue({ code: 'custom', message: 'Số điểm không được để trống.' })
    else if (!/^-?\d+$/.test(text) || Number(text) === 0) ctx.addIssue({ code: 'custom', message: 'Số điểm phải là số nguyên khác 0.' })
  }),
  reason: requiredText('Lý do', REASON_MAX),
})

interface FormProps {
  user: Learner
  onCancel: () => void
  onDone: (message: string) => void
}

/**
 * Adds or removes points by hand, with a reason kept in the ledger. The key is made when the form opens, so sending
 * again after a timeout repeats the same request instead of moving the points twice.
 */
export function AdjustPointsForm({ user, onCancel, onDone }: FormProps) {
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const [delta, setDelta] = useState('')
  const [reason, setReason] = useState('')
  const notifyError = useAdminErrorToast()
  const [saving, setSaving] = useState(false)
  const form = useFormErrors(adjustPointsSchema, { delta, reason })

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!form.validate()) return
    const amount = Number(delta)
    setSaving(true)
    try {
      const { balanceAfter } = await managerApi.adjustPoints({ userId: user.id, delta: amount, reason: reason.trim(), idempotencyKey })
      const change = amount > 0 ? `Đã cộng ${amount} điểm cho ${user.email}.` : `Đã trừ ${-amount} điểm của ${user.email}.`
      onDone(`${change} Số dư mới: ${balanceAfter}.`)
    } catch (reasonError) {
      notifyError(adminErrorMessage(reasonError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form aria-label={`Điều chỉnh điểm của ${user.email}`} noValidate onSubmit={submit}>
      <AdminField label="Số điểm (âm để trừ)" {...form.field('delta')}>
        <input className="adm-input" inputMode="numeric" onChange={(event) => setDelta(event.target.value)} placeholder="Ví dụ: 50 hoặc -20" value={delta} />
      </AdminField>
      <AdminField label="Lý do" {...form.field('reason')}>
        <textarea className="adm-textarea" maxLength={REASON_MAX} onChange={(event) => setReason(event.target.value)} placeholder="Ví dụ: Hoàn điểm do lỗi chấm bài ngày 25/11" rows={3} value={reason} />
      </AdminField>
      <div className="adm-form-footer">
        <button className="adm-btn" disabled={saving} onClick={onCancel} type="button">Hủy</button>
        <button className="adm-btn adm-btn--primary" disabled={saving} type="submit">{saving ? 'Đang lưu…' : 'Điều chỉnh điểm'}</button>
      </div>
    </form>
  )
}
