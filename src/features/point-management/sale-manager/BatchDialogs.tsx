import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import { usePointCursor } from '../shared/usePointCursor'
import { CursorFooter } from '../shared/CursorFooter'
import { managerApi, pointSearch } from '../api/pointApi'
import { splitEvenly } from '../data/selectors'
import type { BatchDto, SaleDto } from '../data/types'
import { formatNumber } from '../shared/format'

function digitsOf(text: string): number {
  return Number(text.replace(/\D/g, ''))
}

/** What a refused action says: the server's own Vietnamese sentence. */
function messageOf(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function AllocateBody({ batch, onClose, onDone }: {
  batch: BatchDto
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [q, setQ] = useState('')
  const sales = usePointCursor(`allocate-sales:${q}`, (cursor, signal) => pointSearch.sales({ q, active: true }, cursor, signal))
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const notifyError = useAdminErrorToast()
  const [saving, setSaving] = useState(false)
  const active = sales.items
  const pool = batch.pool
  const added = active.map((sale) => digitsOf(amounts[sale.id] ?? ''))
  const total = Object.values(amounts).reduce((sum, value) => sum + digitsOf(value), 0)
  const over = total > pool

  function splitAll() {
    const parts = splitEvenly(pool, active.length)
    setAmounts(Object.fromEntries(active.map((sale, index) => [sale.id, String(parts[index])])))
  }

  async function save() {
    setSaving(true)
    try {
      await managerApi.allocate(batch.code, Object.entries(amounts)
        .map(([saleId, amount]) => ({ saleId, quantity: digitsOf(amount) }))
        .filter((line) => line.quantity > 0))
      onDone(`Đã phân bổ ${formatNumber(total)} key cho sale.`)
      onClose()
    } catch (cause) {
      notifyError(messageOf(cause, 'Chưa phân bổ được key. Vui lòng thử lại.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="adm-theme pm-dialog">
      <DialogHeader>
        <DialogTitle>Phân bổ key cho sale</DialogTitle>
        <DialogDescription>
          Đợt {batch.code} · còn <strong>{formatNumber(pool)} key</strong> chưa phân bổ
        </DialogDescription>
      </DialogHeader>
      <input aria-label="Tìm nhân viên nhận phân bổ" className="adm-input" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Tên hoặc email nhân viên" />
      {sales.status === 'loading' ? <p role="status">Đang tải danh sách sale…</p> : null}
      {sales.status === 'error' ? <p className="adm-field__error" role="alert">{sales.error} <button type="button" className="adm-btn" onClick={sales.reload}>Thử lại</button></p> : null}
      {sales.status === 'success' ? (
        <div style={{ maxHeight: 320, overflowY: 'auto' }}>
        <div className="adm-table-wrap">
          <table className="adm-table pm-table">
            <thead>
              <tr><th scope="col">Nhân viên sale</th><th scope="col">Đang giữ</th><th scope="col">Thêm</th><th scope="col">Sau phân bổ</th></tr>
            </thead>
            <tbody>
              {active.map((sale: SaleDto, index) => (
                <tr key={sale.id}>
                  <td className="pm-strong">{sale.displayName}</td>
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
                  <td className="pm-strong">{formatNumber(sale.held + added[index])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <CursorFooter list={sales} resetKey={q} noun="nhân viên" />
        </div>
      ) : null}
      <p className={`pm-total${over ? ' is-over' : ''}`} role="status">
        Đã chọn {formatNumber(total)} / {formatNumber(pool)} key chưa phân bổ ·{' '}
        {over ? `Vượt ${formatNumber(total - pool)} key` : `Còn lại ${formatNumber(pool - total)}`}
      </p>
      <div className="pm-dialog__actions pm-dialog__actions--split">
        <button className="adm-btn" disabled={pool === 0 || active.length === 0} onClick={splitAll} type="button">Chia đều các sale đang hiển thị</button>
        <span className="pm-inline">
          <button className="adm-btn" disabled={saving} onClick={onClose} type="button">Hủy</button>
          <button className="adm-btn adm-btn--primary" disabled={total === 0 || over || saving} onClick={() => void save()} type="button">
            {saving ? 'Đang lưu…' : 'Lưu phân bổ'}
          </button>
        </span>
      </div>
    </div>
  )
}

export function AllocateDialog({ batch, open, onClose, onDone }: {
  batch: BatchDto
  open: boolean
  onClose: () => void
  onDone: (message: string) => void
}) {
  return (
    <Dialog onOpenChange={(next) => { if (!next) onClose() }} open={open}>
      <DialogContent className="max-w-2xl">
        {open ? <AllocateBody batch={batch} onClose={onClose} onDone={onDone} /> : null}
      </DialogContent>
    </Dialog>
  )
}

const REVOKE_NOTE_MAX = 500

function RevokeBody({ count, onConfirm, onClose }: {
  count: number
  onConfirm: (note: string) => Promise<void>
  onClose: () => void
}) {
  const notifyError = useAdminErrorToast()
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')

  async function confirm() {
    setSaving(true)
    try {
      await onConfirm(note.trim())
    } catch (cause) {
      notifyError(messageOf(cause, 'Chưa thu hồi được key. Vui lòng thử lại.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="adm-theme pm-dialog">
      <DialogHeader>
        <DialogTitle>Thu hồi {formatNumber(count)} key?</DialogTitle>
        <DialogDescription>
          Key đã kích hoạt không bị ảnh hưởng. Key đã thu hồi không dùng lại được và việc này ghi vào nhật ký.
        </DialogDescription>
      </DialogHeader>
      <label className="adm-field">
        <span>Ghi chú (không bắt buộc)</span>
        <textarea
          className="adm-input"
          maxLength={REVOKE_NOTE_MAX}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Lý do thu hồi, ví dụ: đợt phát hành bị hủy"
          rows={3}
          value={note}
        />
      </label>
      <div className="pm-dialog__actions">
        <button className="adm-btn" disabled={saving} onClick={onClose} type="button">Hủy</button>
        <button className="adm-btn adm-btn--destructive" disabled={count === 0 || saving} onClick={() => void confirm()} type="button">
          Thu hồi {formatNumber(count)} key
        </button>
      </div>
    </div>
  )
}

/** Asks before keys are taken back, with an optional note for the audit log; a key already activated is never touched. */
export function ConfirmRevokeDialog({ count, open, onConfirm, onClose }: {
  count: number
  open: boolean
  onConfirm: (note: string) => Promise<void>
  onClose: () => void
}) {
  return (
    <Dialog onOpenChange={(next) => { if (!next) onClose() }} open={open}>
      <DialogContent>
        {open ? <RevokeBody count={count} onConfirm={onConfirm} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function ReassignBody({ count, onConfirm, onClose }: {
  count: number
  onConfirm: (saleId: string) => Promise<void>
  onClose: () => void
}) {
  const [q, setQ] = useState('')
  const sales = usePointCursor(`reassign-sales:${q}`, (cursor, signal) => pointSearch.sales({ q, active: true }, cursor, signal))
  const active = sales.items
  const [selectedSale, setSelectedSale] = useState<SaleDto | null>(null)
  const chosen = selectedSale?.id ?? ''
  const notifyError = useAdminErrorToast()
  const [saving, setSaving] = useState(false)

  async function confirm() {
    setSaving(true)
    try {
      await onConfirm(chosen)
    } catch (cause) {
      notifyError(messageOf(cause, 'Chưa chuyển được key. Vui lòng thử lại.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="adm-theme pm-dialog">
      <DialogHeader>
        <DialogTitle>Chuyển key sang sale khác</DialogTitle>
        <DialogDescription>Chỉ {formatNumber(count)} key chưa cấp cho học viên được chuyển.</DialogDescription>
      </DialogHeader>
      <input aria-label="Tìm nhân viên nhận key" className="adm-input" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Tên hoặc email nhân viên" />
      {sales.status === 'loading' ? <p role="status">Đang tải nhân viên…</p> : null}
      {sales.status === 'error' ? <p role="alert">{sales.error} <button className="adm-btn" onClick={sales.reload} type="button">Thử lại</button></p> : null}
      <p>Chuyển cho: <strong>{selectedSale?.displayName || 'Chưa chọn nhân viên'}</strong></p>
      <div className="pm-picker__list" style={{ maxHeight: 240, overflowY: 'auto' }} role="group" aria-label="Chọn nhân viên nhận key">
        {active.map((sale) => <button className={`pm-option${chosen === sale.id ? ' is-selected' : ''}`} key={sale.id} type="button" aria-pressed={chosen === sale.id} onClick={() => setSelectedSale(sale)}>{sale.displayName}</button>)}
        <CursorFooter list={sales} resetKey={q} noun="nhân viên" />
      </div>
      <div className="pm-dialog__actions">
        <button className="adm-btn" disabled={saving} onClick={onClose} type="button">Hủy</button>
        <button className="adm-btn adm-btn--primary" disabled={count === 0 || !chosen || saving} onClick={() => void confirm()} type="button">
          Chuyển key
        </button>
      </div>
    </div>
  )
}

export function ReassignDialog({ count, open, onConfirm, onClose }: {
  count: number
  open: boolean
  onConfirm: (saleId: string) => Promise<void>
  onClose: () => void
}) {
  return (
    <Dialog onOpenChange={(next) => { if (!next) onClose() }} open={open}>
      <DialogContent>
        {open ? <ReassignBody count={count} onClose={onClose} onConfirm={onConfirm} /> : null}
      </DialogContent>
    </Dialog>
  )
}
