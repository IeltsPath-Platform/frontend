import { useState, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import { AdminField } from '@/features/admin/components/AdminField'
import { AdminDrawer, AdminModal } from '@/features/admin/components/AdminLayer'
import { adminErrorMessage } from '@/features/admin/lib/adminErrors'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import { managerApi, pointSearch } from '../api/pointApi'
import { splitEvenly } from '../data/selectors'
import type { BatchDto, SaleDto } from '../data/types'
import { CursorListState } from '../shared/CursorListState'
import { formatNumber } from '../shared/format'
import { usePointCursor } from '../shared/usePointCursor'

function digitsOf(text: string): number {
  return Number(text.replace(/\D/g, ''))
}

/** The sales who can be given keys, and the search box that narrows them. */
function useActiveSales(scope: string) {
  const [q, setQ] = useState('')
  const list = usePointCursor(`${scope}:${q}`, (cursor, signal) => pointSearch.sales({ q, active: true }, cursor, signal))
  const search = (
    <AdminField label="Tìm nhân viên sale">
      <input
        className="adm-input"
        onChange={(event) => setQ(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }}
        placeholder="Tên hoặc email"
        type="search"
        value={q}
      />
    </AdminField>
  )
  return { q, list, search }
}

function AllocateForm({ batch, onCancel, onDone }: { batch: BatchDto; onCancel: () => void; onDone: (message: string) => void }) {
  const sales = useActiveSales('allocate-sales')
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const notifyError = useAdminErrorToast()
  const [saving, setSaving] = useState(false)
  const pool = batch.pool
  const total = Object.values(amounts).reduce((sum, value) => sum + digitsOf(value), 0)
  const over = total > pool

  function splitAll() {
    const shown = sales.list.items
    const parts = splitEvenly(pool, shown.length)
    setAmounts(Object.fromEntries(shown.map((sale, index) => [sale.id, String(parts[index])])))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (total === 0 || over || saving) return
    setSaving(true)
    try {
      await managerApi.allocate(batch.code, Object.entries(amounts)
        .map(([saleId, amount]) => ({ saleId, quantity: digitsOf(amount) }))
        .filter((line) => line.quantity > 0))
      onDone(`Đã phân bổ ${formatNumber(total)} key cho sale.`)
    } catch (cause) {
      notifyError(adminErrorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form aria-label="Phân bổ key cho sale" noValidate onSubmit={(event) => void submit(event)}>
      {sales.search}
      <div className="pm-head">
        <p className={over ? 'adm-field__error' : 'adm-muted'} role="status">
          Đã chọn {formatNumber(total)} / {formatNumber(pool)} key · {over ? `Vượt ${formatNumber(total - pool)} key` : `Còn lại ${formatNumber(pool - total)} key`}
        </p>
        <button className="adm-btn adm-btn--small" disabled={pool === 0 || sales.list.items.length === 0} onClick={splitAll} type="button">Chia đều các sale đang hiện</button>
      </div>
      <CursorListState label="Đang tải nhân viên sale" list={sales.list} noun="nhân viên" resetKey={sales.q}>
        {(rows) => (
          <div className="adm-table-wrap">
            <table className="adm-table pm-table">
              <caption className="adm-sr-only">Số key phân bổ cho từng nhân viên sale</caption>
              <thead>
                <tr>
                  <th className="adm-stt" scope="col">STT</th>
                  <th scope="col">Nhân viên sale</th>
                  <th scope="col">Đang giữ</th>
                  <th scope="col">Thêm</th>
                  <th scope="col">Sau phân bổ</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((sale, index) => (
                  <tr key={sale.id}>
                    <td className="adm-stt">{index + 1}</td>
                    <td>{sale.displayName}</td>
                    <td>{formatNumber(sale.held)}</td>
                    <td>
                      <input
                        aria-label={`Thêm cho ${sale.displayName}`}
                        className="adm-input pm-qty"
                        inputMode="numeric"
                        onChange={(event) => setAmounts({ ...amounts, [sale.id]: event.target.value.replace(/\D/g, '') })}
                        value={amounts[sale.id] ?? ''}
                      />
                    </td>
                    <td>{formatNumber(sale.held + digitsOf(amounts[sale.id] ?? ''))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CursorListState>
      <div className="adm-form-footer">
        <button className="adm-btn" disabled={saving} onClick={onCancel} type="button">Hủy</button>
        <button className="adm-btn adm-btn--primary" disabled={total === 0 || over || saving} type="submit">{saving ? 'Đang lưu…' : 'Lưu phân bổ'}</button>
      </div>
    </form>
  )
}

export function AllocateDrawer({ batch, onClose, onDone }: {
  batch: BatchDto
  onClose: () => void
  onDone: (message: string) => void
}) {
  return (
    <AdminDrawer description={`Đợt ${batch.code}`} onClose={onClose} title="Phân bổ key cho sale">
      {(close) => <AllocateForm batch={batch} onCancel={close} onDone={(message) => { onDone(message); close() }} />}
    </AdminDrawer>
  )
}

const REVOKE_NOTE_MAX = 500

/** Asks before keys are taken back, with an optional note for the audit log; a key already activated is never touched. */
export function RevokeModal({ count, onConfirm, onClose }: {
  count: number
  onConfirm: (note: string) => Promise<void>
  onClose: () => void
}) {
  const notifyError = useAdminErrorToast()
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      await onConfirm(note.trim())
    } catch (cause) {
      notifyError(adminErrorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminModal onClose={onClose} title={`Thu hồi ${formatNumber(count)} key?`}>
      {(close) => (
        <form noValidate onSubmit={(event) => void submit(event)}>
          <p className="pm-warning">Key đã thu hồi không dùng lại được. Key đã kích hoạt không bị ảnh hưởng.</p>
          <AdminField label="Ghi chú (không bắt buộc)">
            <textarea
              className="adm-textarea"
              maxLength={REVOKE_NOTE_MAX}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Lý do thu hồi, ví dụ: đợt phát hành bị hủy"
              rows={3}
              value={note}
            />
          </AdminField>
          <div className="adm-form-footer">
            {/* Plain, so the only red button is the one that revokes. */}
            <button className="adm-btn adm-btn--noicon" disabled={saving} onClick={close} type="button">Hủy</button>
            <button className="adm-btn adm-btn--destructive" disabled={count === 0 || saving} type="submit">Thu hồi {formatNumber(count)} key</button>
          </div>
        </form>
      )}
    </AdminModal>
  )
}

function ReassignForm({ count, onConfirm, onCancel }: {
  count: number
  onConfirm: (saleId: string) => Promise<void>
  onCancel: () => void
}) {
  const sales = useActiveSales('reassign-sales')
  const [chosen, setChosen] = useState<SaleDto | null>(null)
  const notifyError = useAdminErrorToast()
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!chosen) return
    setSaving(true)
    try {
      await onConfirm(chosen.id)
    } catch (cause) {
      notifyError(adminErrorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form aria-label="Chuyển key sang sale khác" noValidate onSubmit={(event) => void submit(event)}>
      {sales.search}
      <p className="adm-muted" role="status">Chuyển cho: <strong>{chosen?.displayName ?? 'Chưa chọn nhân viên'}</strong></p>
      <CursorListState label="Đang tải nhân viên sale" list={sales.list} noun="nhân viên" resetKey={sales.q}>
        {(rows) => (
          <div aria-label="Chọn nhân viên nhận key" className="pm-choices" role="group">
            {rows.map((sale) => (
              <button aria-pressed={chosen?.id === sale.id} className="adm-topic-picker__option" key={sale.id} onClick={() => setChosen(sale)} type="button">
                <span className="adm-topic-picker__option-label">{sale.displayName}</span>
                {chosen?.id === sale.id ? <Check aria-hidden="true" size={16} /> : null}
              </button>
            ))}
          </div>
        )}
      </CursorListState>
      <div className="adm-form-footer">
        <button className="adm-btn" disabled={saving} onClick={onCancel} type="button">Hủy</button>
        <button className="adm-btn adm-btn--primary" disabled={count === 0 || !chosen || saving} type="submit">{saving ? 'Đang lưu…' : `Chuyển ${formatNumber(count)} key`}</button>
      </div>
    </form>
  )
}

/** Only keys no student has been given can change hands; `count` is how many of the picked ones that is. */
export function ReassignDrawer({ count, onConfirm, onClose }: {
  count: number
  onConfirm: (saleId: string) => Promise<void>
  onClose: () => void
}) {
  return (
    <AdminDrawer description={`${formatNumber(count)} key chưa cấp cho học viên`} onClose={onClose} title="Chuyển key sang sale khác">
      {(close) => <ReassignForm count={count} onCancel={close} onConfirm={onConfirm} />}
    </AdminDrawer>
  )
}
