import { useAdminConfirm } from '@/features/admin/lib/useAdminConfirm'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useToast } from '@/components/toast/toastContext'
import { useAdminSearch } from '@/features/admin/adminSearch'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import { useAdminResource } from '@/features/admin/lib/useAdminResource'
import { managerApi, pointSearch } from '../api/pointApi'
import { managerStatusOf, unusedCount } from '../data/selectors'
import type { KeyDto, KeyState } from '../data/types'
import { formatDate, formatDateTime, formatNumber, formatShortDateTime } from '../shared/format'
import { KeyDetailDialog } from '../shared/KeyDetailDialog'
import { usePointCursor } from '../shared/usePointCursor'
import { CursorFooter } from '../shared/CursorFooter'
import { MANAGER_BASE } from '../shared/point-menu'
import { ManagerStatusBadge } from '../shared/StatusBadge'
import { AsyncBlock } from '../shared/AsyncBlock'
import { AllocateDialog, ConfirmRevokeDialog, ReassignDialog } from './BatchDialogs'

/**
 * The chips of the key list. Each maps to what the server can filter by; POOL and HELD split READY keys by whether a
 * sale holds them.
 */
type Filter = 'ALL' | 'POOL' | 'HELD' | 'ISSUED' | 'ACTIVATED' | 'REVOKED' | 'EXPIRED'
type DialogName = 'allocate' | 'revoke-selected' | 'revoke-unused' | 'reassign'

const FILTER_LABEL: Record<Filter, string> = {
  ALL: 'Tất cả',
  POOL: 'Còn trong kho',
  HELD: 'Sale đang giữ',
  ISSUED: 'Chờ kích hoạt',
  ACTIVATED: 'Đã kích hoạt',
  REVOKED: 'Thu hồi',
  EXPIRED: 'Hết hạn',
}

function filterQuery(filter: Filter): { state?: KeyState; pool?: boolean; held?: boolean } {
  switch (filter) {
    case 'ALL': return {}
    case 'POOL': return { state: 'READY', pool: true }
    case 'HELD': return { state: 'READY', held: true }
    default: return { state: filter }
  }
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

export function BatchDetailPage() {
  const { code = '' } = useParams()
  const [searchParams] = useSearchParams()
  const { query } = useAdminSearch()
  const batch = useAdminResource(`point-batch:${code}`, (signal) => managerApi.batch(code, signal))
  const [filter, setFilter] = useState<Filter>('ALL')
  const [selected, setSelected] = useState<ReadonlyMap<string, KeyDto>>(new Map())
  const [dialog, setDialog] = useState<DialogName | null>(() => (searchParams.get('allocate') === '1' ? 'allocate' : null))
  const [detail, setDetail] = useState<KeyDto | null>(null)
  const { toast } = useToast()
  const notifyError = useAdminErrorToast()
  const { confirm, confirmDialog } = useAdminConfirm()
  const scope = `${filter}|${query}`
  const keys = usePointCursor(`point-keys:${code}:${scope}`, (cursor, signal) => pointSearch.keys(code, {
    ...filterQuery(filter), q: query.trim() || undefined,
  }, cursor, signal))

  const saleIds = [...new Set(keys.items.map((key) => key.saleId).filter((id): id is string => id !== null))].sort()
  const sales = useAdminResource(`batch-sales:${saleIds.join(',')}`, async (signal) => {
    const rows: Pick<import('../data/types').SaleDto, 'id' | 'displayName' | 'active'>[] = []
    for (let index = 0; index < saleIds.length; index += 50) rows.push(...await pointSearch.salesByIds(saleIds.slice(index, index + 50), signal))
    return rows
  })
  const saleName = (id: string | null) => id ? sales.data?.find((sale) => sale.id === id)?.displayName || id.slice(0, 8) : '—'
  const selectedKeys = [...selected.values()]
  const movable = selectedKeys.filter((key) => key.state === 'READY').length
  const revocable = selectedKeys.filter((key) => key.state === 'READY' || key.state === 'ISSUED').length
  const withdrawable = selectedKeys.filter((key) => key.state === 'READY' && key.saleId !== null).length

  function changeFilter(next: Filter) {
    setFilter(next)
    setSelected(new Map())
  }

  function toggle(key: KeyDto) {
    const next = new Map(selected)
    if (next.has(key.id)) next.delete(key.id)
    else next.set(key.id, key)
    setSelected(next)
  }

  function togglePage(rows: readonly KeyDto[]) {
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
    batch.refresh()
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
      notifyError(cause instanceof Error ? cause.message : 'Chưa xuất được file. Vui lòng thử lại.')
    }
  }

  async function withdraw(keys: readonly KeyDto[]) {
    const held = keys.filter((key) => key.saleId !== null)
    const answer = await confirm({
      title: 'Rút key về kho?',
      message: `${formatNumber(held.filter((key) => key.state === 'READY').length)} key sale đang giữ sẽ trở lại kho chung.`,
      confirmLabel: 'Rút key',
    })
    if (!answer) return
    try {
      await run(async () => {
        const result = await managerApi.withdraw(held.map((key) => key.id))
        return `Đã rút ${formatNumber(result.changed)} key về kho; bỏ qua ${formatNumber(result.skipped)} key đã cấp cho học viên.`
      })
    } catch (cause) {
      notifyError(cause instanceof Error ? cause.message : 'Chưa rút được key. Vui lòng thử lại.')
    }
  }

  const close = () => setDialog(null)

  return (
    <AsyncBlock resource={batch} label="Đang tải đợt key">
      {(item) => {
        const byState = item.byState
        const unused = unusedCount(byState)
        const counts: Record<Filter, number> = {
          ALL: item.quantity,
          POOL: item.pool,
          HELD: byState.READY - item.pool,
          ISSUED: byState.ISSUED,
          ACTIVATED: byState.ACTIVATED,
          REVOKED: byState.REVOKED,
          EXPIRED: byState.EXPIRED,
        }
        const visibleFilters = (Object.keys(FILTER_LABEL) as Filter[])
          .filter((value) => value === 'ALL' || value === filter || counts[value] > 0)
        const productName = item.productName

        return (
          <>
            <section className="adm-titlebar">
              <div>
                <p className="pm-crumb"><Link to={`${MANAGER_BASE}/batches`}>Đợt key</Link> › {item.code}</p>
                <h1>{item.code} · {item.label}</h1>
                <p>
                  {productName} · {formatNumber(item.quantity)} key · {item.expiresOn ? `hạn ${formatDate(item.expiresOn)}` : 'không giới hạn hạn dùng'}
                  {' '}· tạo lúc {formatDateTime(item.createdAt)}
                </p>
              </div>
              <div className="adm-titlebar__actions">
                <button className="adm-btn adm-btn--primary" onClick={() => setDialog('allocate')} type="button">Phân bổ cho sale</button>
                <button className="adm-btn" onClick={() => void exportCsv()} type="button">Xuất CSV</button>
                <button className="adm-btn" disabled={unused === 0} onClick={() => setDialog('revoke-unused')} type="button">Thu hồi key chưa dùng…</button>
              </div>
            </section>

            <section aria-label="Tình trạng của đợt" className="adm-card">
              <h2>Tình trạng của {formatNumber(item.quantity)} key</h2>
              <div aria-hidden="true" className="pm-stack">
                {([['ready', item.pool], ['given', counts.HELD + byState.ISSUED], ['activated', byState.ACTIVATED], ['revoked', byState.REVOKED], ['expired', byState.EXPIRED]] as const)
                  .map(([tone, value]) => value > 0 ? <span className={`pm-seg--${tone}`} key={tone} style={{ flex: `${value} 1 0` }} /> : null)}
              </div>
              <ul aria-label="Số key theo trạng thái" className="pm-legend">
                <li><i className="pm-seg--ready" />Còn trong kho: {formatNumber(item.pool)}</li>
                <li><i className="pm-seg--given" />Sale đang giữ hoặc đã cấp: {formatNumber(counts.HELD + byState.ISSUED)}</li>
                <li><i className="pm-seg--activated" />Đã kích hoạt: {formatNumber(byState.ACTIVATED)}</li>
                {byState.REVOKED > 0 ? <li><i className="pm-seg--revoked" />Thu hồi: {formatNumber(byState.REVOKED)}</li> : null}
                {byState.EXPIRED > 0 ? <li><i className="pm-seg--expired" />Hết hạn: {formatNumber(byState.EXPIRED)}</li> : null}
              </ul>
            </section>

            <section aria-label={`Danh sách key (${formatNumber(item.quantity)})`} className="adm-card">
              <div className="pm-chips" role="group" aria-label="Lọc theo trạng thái">
                {visibleFilters.map((value) => (
                  <button
                    aria-pressed={filter === value}
                    className={`pm-chip${filter === value ? ' is-active' : ''}`}
                    key={value}
                    onClick={() => changeFilter(value)}
                    type="button"
                  >
                    {FILTER_LABEL[value]}{query.trim() ? '' : ` (${formatNumber(counts[value])})`}
                  </button>
                ))}
              </div>

              <AsyncBlock resource={keys} label="Đang tải key">
                {(page) => (
                  page.items.length === 0 ? (
                    <div className="adm-state"><p>Không có key nào khớp bộ lọc.</p></div>
                  ) : (
                    <div className="adm-table-wrap">
                      <table className="adm-table pm-table">
                        <thead>
                          <tr>
                            <th className="pm-col-check" scope="col">
                              <input
                                aria-label="Chọn tất cả key trên trang này"
                                checked={page.items.every((key) => selected.has(key.id))}
                                onChange={() => togglePage(page.items)}
                                type="checkbox"
                              />
                            </th>
                            <th scope="col">Mã key</th>
                            <th scope="col">Trạng thái</th>
                            <th scope="col">Sale</th>
                            <th scope="col">Cấp lúc</th>
                            <th scope="col">Kích hoạt lúc</th>
                            <th scope="col"><span className="adm-sr-only">Thao tác</span></th>
                          </tr>
                        </thead>
                        <tbody>
                          {page.items.map((key) => (
                            <tr key={key.id}>
                              <td className="pm-col-check">
                                <input aria-label={`Chọn key ${key.maskedCode}`} checked={selected.has(key.id)} onChange={() => toggle(key)} type="checkbox" />
                              </td>
                              <td className="pm-code">{key.maskedCode}</td>
                              <td><ManagerStatusBadge status={managerStatusOf(key)} /></td>
                              <td>{saleName(key.saleId)}</td>
                              <td>{formatShortDateTime(key.issuedAt)}</td>
                              <td>{formatShortDateTime(key.activatedAt)}</td>
                              <td className="pm-col-action">
                                <button className="adm-btn adm-btn--small" onClick={() => setDetail(key)} type="button">Xem</button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                )}
              </AsyncBlock>

              {selected.size > 0 ? (
                <div className="pm-bulk" role="status">
                  <span>
                    <strong>{formatNumber(selected.size)} key đã chọn</strong>
                    {selected.size > revocable ? ` · ${formatNumber(selected.size - revocable)} key đã kích hoạt hoặc đã thu hồi sẽ bị bỏ qua khi thu hồi` : ''}
                  </span>
                  <span className="pm-bulk__actions">
                    <button className="adm-btn adm-btn--small" disabled={movable === 0} onClick={() => setDialog('reassign')} type="button">Chuyển sale</button>
                    <button
                      className="adm-btn adm-btn--small"
                      disabled={withdrawable === 0}
                      onClick={() => void withdraw(selectedKeys)}
                      type="button"
                    >
                      Rút về kho
                    </button>
                    <button className="adm-btn adm-btn--small" disabled={revocable === 0} onClick={() => setDialog('revoke-selected')} type="button">Thu hồi…</button>
                    <button className="adm-btn adm-btn--small" onClick={() => setSelected(new Map())} type="button">Bỏ chọn</button>
                  </span>
                </div>
              ) : null}

              <CursorFooter list={keys} resetKey={`${code}:${scope}`} noun="key" />
            </section>

            <div className="pm-rules">
              <strong>Quy tắc:</strong> key đã kích hoạt không thu hồi được · mọi lần chuyển sale, thu hồi hoặc xuất CSV ghi vào nhật ký.
            </div>

            {confirmDialog}
            <AllocateDialog batch={item} onClose={close} onDone={(message) => done(message)} open={dialog === 'allocate'} />
            <ConfirmRevokeDialog
              count={dialog === 'revoke-unused' ? unused : revocable}
              onClose={close}
              onConfirm={(note) => run(async () => {
                if (dialog === 'revoke-unused') {
                  const result = await managerApi.revokeUnused(item.code, note || undefined)
                  return `Đã thu hồi ${formatNumber(result.changed)} key; bỏ qua ${formatNumber(result.skipped)} key đã kích hoạt, hết hạn hoặc đã thu hồi.`
                }
                const result = await managerApi.revoke(selectedKeys.map((key) => key.id), note || undefined)
                return `Đã thu hồi ${formatNumber(result.changed)} key; bỏ qua ${formatNumber(result.skipped)} key đã kích hoạt, hết hạn hoặc đã thu hồi.`
              })}
              open={dialog === 'revoke-selected' || dialog === 'revoke-unused'}
            />
            <ReassignDialog
              count={movable}
              onClose={close}
              onConfirm={(saleId) => run(async () => {
                const result = await managerApi.reassign(selectedKeys.map((key) => key.id), saleId)
                return `Đã chuyển ${formatNumber(result.changed)} key; bỏ qua ${formatNumber(result.skipped)} key đã cấp cho học viên.`
              })}
              open={dialog === 'reassign'}
            />
            <KeyDetailDialog
              badge={detail ? <ManagerStatusBadge status={managerStatusOf(detail)} /> : undefined}
              keyRecord={detail}
              onClose={() => setDetail(null)}
              reveal={async (keyId) => (await managerApi.reveal(keyId)).code}
              saleName={detail?.saleId ? saleName(detail.saleId) : null}
            />
          </>
        )
      }}
    </AsyncBlock>
  )
}
