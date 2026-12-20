import { useState } from 'react'
import { ArrowLeft, Download, Eye, Undo2, Users } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useToast } from '@/components/toast/toastContext'
import { useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { AdminRowMenu } from '@/features/admin/components/AdminRowMenu'
import { AdminError, AdminLoading } from '@/features/admin/components/AdminState'
import { adminErrorMessage } from '@/features/admin/lib/adminErrors'
import { useAdminConfirm } from '@/features/admin/lib/useAdminConfirm'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import { useAdminResource } from '@/features/admin/lib/useAdminResource'
import { AdminPage } from '@/features/admin/pages/AdminPage'
import { managerApi, pointSearch } from '../api/pointApi'
import { managerStatusOf, unusedCount } from '../data/selectors'
import type { ActionDto, BatchDto, KeyDto, KeyState, SaleDto } from '../data/types'
import { CursorListState } from '../shared/CursorListState'
import { formatDate, formatDateTime, formatNumber } from '../shared/format'
import { KeyDetailDialog } from '../shared/KeyDetailDialog'
import { MANAGER_BASE } from '../shared/point-menu'
import { ManagerStatusBadge } from '../shared/StatusBadge'
import { usePointCursor } from '../shared/usePointCursor'
import { AllocateDrawer, ReassignDrawer, RevokeModal } from './BatchDialogs'

/**
 * The choices of the status filter. Each maps to what the server can filter by; POOL and HELD split READY keys by
 * whether a sale holds them.
 */
type Filter = 'ALL' | 'POOL' | 'HELD' | 'ISSUED' | 'ACTIVATED' | 'REVOKED' | 'EXPIRED'
type DialogName = 'allocate' | 'revoke-selected' | 'revoke-unused' | 'reassign'

const FILTER_LABEL: Record<Filter, string> = {
  ALL: 'Tất cả trạng thái',
  POOL: 'Còn trong kho',
  HELD: 'Sale đang giữ',
  ISSUED: 'Chờ kích hoạt',
  ACTIVATED: 'Đã kích hoạt',
  REVOKED: 'Thu hồi',
  EXPIRED: 'Hết hạn',
}
const FILTERS = Object.keys(FILTER_LABEL) as Filter[]

function filterQuery(filter: Filter): { state?: KeyState; pool?: boolean; held?: boolean } {
  switch (filter) {
    case 'ALL': return {}
    case 'POOL': return { state: 'READY', pool: true }
    case 'HELD': return { state: 'READY', held: true }
    default: return { state: filter }
  }
}

function revokedMessage(result: ActionDto): string {
  return `Đã thu hồi ${formatNumber(result.changed)} key; bỏ qua ${formatNumber(result.skipped)} key đã kích hoạt, hết hạn hoặc đã thu hồi.`
}

/** Downloads a blob the way a link would: a temporary object URL, clicked once, then released. */
function saveBlob(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

/** Where the keys of the batch are, as one bar and its figures. */
function BatchProgress({ batch }: { batch: BatchDto }) {
  const { byState, pool } = batch
  const parts = [
    { tone: 'ready', label: 'Còn trong kho', value: pool },
    { tone: 'given', label: 'Sale đang giữ hoặc đã cấp', value: byState.READY - pool + byState.ISSUED },
    { tone: 'activated', label: 'Đã kích hoạt', value: byState.ACTIVATED },
    ...(byState.REVOKED > 0 ? [{ tone: 'revoked', label: 'Thu hồi', value: byState.REVOKED }] : []),
    ...(byState.EXPIRED > 0 ? [{ tone: 'expired', label: 'Hết hạn', value: byState.EXPIRED }] : []),
  ]
  return (
    <section aria-label="Tình trạng của đợt" className="adm-block">
      <header className="pm-head"><h2>Tình trạng của {formatNumber(batch.quantity)} key</h2></header>
      <div aria-hidden="true" className="pm-stack">
        {parts.map((part) => part.value > 0 ? <span className={`pm-seg--${part.tone}`} key={part.tone} style={{ flex: `${part.value} 1 0` }} /> : null)}
      </div>
      <ul aria-label="Số key theo trạng thái" className="pm-legend">
        {parts.map((part) => <li key={part.tone}><i className={`pm-seg--${part.tone}`} />{part.label}: {formatNumber(part.value)}</li>)}
      </ul>
    </section>
  )
}

export function BatchDetailPage() {
  const { code = '' } = useParams()
  const q = useDebouncedAdminSearch()
  const resource = useAdminResource(`point-batch:${code}`, (signal) => managerApi.batch(code, signal))
  const batch = resource.data
  const [filter, setFilter] = useState<Filter>('ALL')
  const [selected, setSelected] = useState<ReadonlyMap<string, KeyDto>>(new Map())
  const [dialog, setDialog] = useState<DialogName | null>(null)
  const [detail, setDetail] = useState<KeyDto | null>(null)
  const { toast } = useToast()
  const notifyError = useAdminErrorToast()
  const { confirm, confirmDialog } = useAdminConfirm()
  const scope = `${code}:${filter}:${q}`
  const keys = usePointCursor(`point-keys:${scope}`, (cursor, signal) => pointSearch.keys(code, { ...filterQuery(filter), q: q || undefined }, cursor, signal))

  const saleIds = [...new Set(keys.items.map((key) => key.saleId).filter((id): id is string => id !== null))].sort()
  const sales = useAdminResource(`batch-sales:${saleIds.join(',')}`, async (signal) => {
    const rows: Pick<SaleDto, 'id' | 'displayName' | 'active'>[] = []
    for (let index = 0; index < saleIds.length; index += 50) rows.push(...await pointSearch.salesByIds(saleIds.slice(index, index + 50), signal))
    return rows
  })
  const saleName = (id: string | null) => id ? sales.data?.find((sale) => sale.id === id)?.displayName || id.slice(0, 8) : '—'
  const selectedKeys = [...selected.values()]
  const movable = selectedKeys.filter((key) => key.state === 'READY').length
  const revocable = selectedKeys.filter((key) => key.state === 'READY' || key.state === 'ISSUED').length
  const withdrawable = selectedKeys.filter((key) => key.state === 'READY' && key.saleId !== null).length
  const unused = batch ? unusedCount(batch.byState) : 0

  const counts: Record<Filter, number> | null = batch ? {
    ALL: batch.quantity,
    POOL: batch.pool,
    HELD: batch.byState.READY - batch.pool,
    ISSUED: batch.byState.ISSUED,
    ACTIVATED: batch.byState.ACTIVATED,
    REVOKED: batch.byState.REVOKED,
    EXPIRED: batch.byState.EXPIRED,
  } : null

  function toggle(key: KeyDto) {
    const next = new Map(selected)
    if (next.has(key.id)) next.delete(key.id)
    else next.set(key.id, key)
    setSelected(next)
  }

  function toggleAll(rows: readonly KeyDto[]) {
    const everyOn = rows.length > 0 && rows.every((key) => selected.has(key.id))
    const next = new Map(selected)
    for (const key of rows) {
      if (everyOn) next.delete(key.id)
      else next.set(key.id, key)
    }
    setSelected(next)
  }

  /** After an action: what changed, what was left alone, then the batch and its keys read again from the server. */
  function done(message: string) {
    setSelected(new Map())
    toast({ title: 'Thành công', description: message, tone: 'success' })
    resource.refresh()
    keys.refresh()
  }

  /** A refused action throws out to its dialog, which stays open and reports the server's sentence. */
  async function run(action: () => Promise<string>) {
    done(await action())
    setDialog(null)
  }

  async function exportCsv() {
    try {
      saveBlob(`${code}.csv`, await managerApi.exportBatch(code))
    } catch (cause) {
      notifyError(adminErrorMessage(cause))
    }
  }

  async function withdraw() {
    const held = selectedKeys.filter((key) => key.saleId !== null)
    const answer = await confirm({
      title: 'Rút key về kho?',
      message: `${formatNumber(withdrawable)} key sale đang giữ sẽ trở lại kho chung.`,
      confirmLabel: 'Rút key',
    })
    if (!answer) return
    try {
      await run(async () => {
        const result = await managerApi.withdraw(held.map((key) => key.id))
        return `Đã rút ${formatNumber(result.changed)} key về kho; bỏ qua ${formatNumber(result.skipped)} key đã cấp cho học viên.`
      })
    } catch (cause) {
      notifyError(adminErrorMessage(cause))
    }
  }

  return (
    <AdminPage
      actions={
        <>
          <Link className="adm-btn" to={`${MANAGER_BASE}/batches`}><ArrowLeft aria-hidden="true" size={14} /> Đợt key</Link>
          {batch ? (
            <>
              <button className="adm-btn" onClick={() => void exportCsv()} type="button"><Download aria-hidden="true" size={16} /> Xuất CSV</button>
              <button className="adm-btn adm-btn--danger" disabled={unused === 0} onClick={() => setDialog('revoke-unused')} type="button"><Undo2 aria-hidden="true" size={16} /> Thu hồi key chưa dùng</button>
              <button className="adm-btn adm-btn--primary" onClick={() => setDialog('allocate')} type="button"><Users aria-hidden="true" size={16} /> Phân bổ cho sale</button>
            </>
          ) : null}
        </>
      }
      plain
      subtitle={batch ? `${batch.productName} · ${batch.expiresOn ? `Hạn dùng ${formatDate(batch.expiresOn)}` : 'Không giới hạn hạn dùng'} · Tạo lúc ${formatDateTime(batch.createdAt)}` : undefined}
      title={batch ? `${batch.code} · ${batch.label}` : `Đợt ${code}`}
    >
      {batch ? <BatchProgress batch={batch} /> : (
        <section className="adm-block">
          {resource.status === 'error' ? <AdminError message={resource.error ?? 'Không tải được đợt key.'} onRetry={resource.reload} /> : <AdminLoading label="Đang tải đợt key" />}
        </section>
      )}

      {batch && counts ? (
        <section aria-label="Danh sách key" className="adm-block">
          <div className="adm-filters">
            <label className="adm-field">
              <span>Trạng thái</span>
              <select className="adm-select" onChange={(event) => { setFilter(event.target.value as Filter); setSelected(new Map()) }} value={filter}>
                {FILTERS.filter((value) => value === 'ALL' || value === filter || counts[value] > 0).map((value) => (
                  <option key={value} value={value}>{FILTER_LABEL[value]}{q ? '' : ` (${formatNumber(counts[value])})`}</option>
                ))}
              </select>
            </label>
          </div>

          {selected.size > 0 ? (
            <div className="pm-bulk" role="status">
              <span>
                <strong>{formatNumber(selected.size)} key đã chọn</strong>
                {selected.size > revocable ? ` · ${formatNumber(selected.size - revocable)} key không thu hồi được` : ''}
              </span>
              <span className="pm-bulk__actions">
                <button className="adm-btn adm-btn--small" disabled={movable === 0} onClick={() => setDialog('reassign')} type="button">Chuyển sale</button>
                <button className="adm-btn adm-btn--small" disabled={withdrawable === 0} onClick={() => void withdraw()} type="button">Rút về kho</button>
                <button className="adm-btn adm-btn--small adm-btn--danger" disabled={revocable === 0} onClick={() => setDialog('revoke-selected')} type="button">Thu hồi</button>
                <button className="adm-btn adm-btn--small" onClick={() => setSelected(new Map())} type="button">Bỏ chọn</button>
              </span>
            </div>
          ) : null}

          <CursorListState label="Đang tải key" list={keys} noun="key" resetKey={scope}>
            {(rows) => (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <caption className="adm-sr-only">Danh sách key của đợt</caption>
                  <thead>
                    <tr>
                      <th className="pm-col-check" scope="col">
                        <input aria-label="Chọn tất cả key đang hiện" checked={rows.every((key) => selected.has(key.id))} onChange={() => toggleAll(rows)} type="checkbox" />
                      </th>
                      <th className="adm-stt" scope="col">STT</th>
                      <th scope="col">Mã key</th>
                      <th scope="col">Trạng thái</th>
                      <th scope="col">Nhân viên sale</th>
                      <th scope="col">Cấp lúc</th>
                      <th scope="col">Kích hoạt lúc</th>
                      <th className="adm-col-actions" scope="col">Hành động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((key, index) => (
                      <tr key={key.id}>
                        <td className="pm-col-check">
                          <input aria-label={`Chọn key ${key.maskedCode}`} checked={selected.has(key.id)} onChange={() => toggle(key)} type="checkbox" />
                        </td>
                        <td className="adm-stt">{index + 1}</td>
                        <td><code>{key.maskedCode}</code></td>
                        <td><ManagerStatusBadge status={managerStatusOf(key)} /></td>
                        <td>{saleName(key.saleId)}</td>
                        <td>{formatDateTime(key.issuedAt)}</td>
                        <td>{formatDateTime(key.activatedAt)}</td>
                        <td className="adm-col-actions">
                          <AdminRowMenu
                            items={[{ key: 'view', label: 'Xem chi tiết', icon: <Eye aria-hidden="true" size={16} />, onSelect: () => setDetail(key) }]}
                            label={`Hành động của key ${key.maskedCode}`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CursorListState>
        </section>
      ) : null}

      {confirmDialog}
      {batch && dialog === 'allocate' ? <AllocateDrawer batch={batch} onClose={() => setDialog(null)} onDone={done} /> : null}
      {dialog === 'revoke-unused' ? (
        <RevokeModal count={unused} onClose={() => setDialog(null)} onConfirm={(note) => run(async () => revokedMessage(await managerApi.revokeUnused(code, note || undefined)))} />
      ) : null}
      {dialog === 'revoke-selected' ? (
        <RevokeModal count={revocable} onClose={() => setDialog(null)} onConfirm={(note) => run(async () => revokedMessage(await managerApi.revoke(selectedKeys.map((key) => key.id), note || undefined)))} />
      ) : null}
      {dialog === 'reassign' ? (
        <ReassignDrawer
          count={movable}
          onClose={() => setDialog(null)}
          onConfirm={(saleId) => run(async () => {
            const result = await managerApi.reassign(selectedKeys.map((key) => key.id), saleId)
            return `Đã chuyển ${formatNumber(result.changed)} key; bỏ qua ${formatNumber(result.skipped)} key đã cấp cho học viên.`
          })}
        />
      ) : null}
      {detail ? (
        <KeyDetailDialog
          badge={<ManagerStatusBadge status={managerStatusOf(detail)} />}
          keyRecord={detail}
          onClose={() => setDetail(null)}
          reveal={async (keyId) => (await managerApi.reveal(keyId)).code}
          saleName={detail.saleId ? saleName(detail.saleId) : null}
        />
      ) : null}
    </AdminPage>
  )
}
