import { useRef, useState } from 'react'
import { useAdminSearch, useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import { HttpError } from '@/lib/httpClient'
import { pointSearch, saleApi } from '../api/pointApi'
import { SALE_CHART_SERIES } from '../data/selectors'
import type { CountsDto } from '../data/types'
import { StackedBarChart } from '../shared/StackedBarChart'
import { CursorListState } from '../shared/CursorListState'
import { usePointCursor } from '../shared/usePointCursor'
import { IssuedKeyDialog, type IssuedCode } from './IssuedKeyDialog'

export function IssuePage() {
  const { query, setQuery, submitQuery } = useAdminSearch()
  const q = useDebouncedAdminSearch()
  const stock = usePointCursor(`sale-products:${q}`, (cursor, signal) => pointSearch.counts('sale', 'products', { q }, cursor, signal), { getId: (row) => row.key })
  const batches = usePointCursor(`sale-batches:${q}`, (cursor, signal) => pointSearch.counts('sale', 'batches', { q }, cursor, signal), { getId: (row) => row.key })
  const [issued, setIssued] = useState<IssuedCode | null>(null)
  const notifyError = useAdminErrorToast()
  const inFlight = useRef(false)
  const unanswered = useRef<{ productId: string; key: string } | null>(null)
  async function issue(product: CountsDto) {
    if (inFlight.current) return
    inFlight.current = true
    const key = unanswered.current?.productId === product.key ? unanswered.current.key : crypto.randomUUID()
    unanswered.current = { productId: product.key, key }
    try {
      const result = await saleApi.issue(product.key, key)
      unanswered.current = null
      setIssued({ code: result.code, productName: product.label })
      stock.refresh(); batches.refresh()
    } catch (cause) {
      if (cause instanceof HttpError && !cause.isNetworkError) unanswered.current = null
      notifyError(cause instanceof Error ? cause.message : 'Chưa phát hành được key. Vui lòng thử lại.')
    } finally { inFlight.current = false }
  }
  return <>
    <section className="adm-titlebar"><div><h1>Phát hành key</h1><p>Chọn sản phẩm trong kho của bạn để phát một key cho học viên.</p></div></section>
    <div className="pm-filterbar"><label className="adm-field"><span>Tìm sản phẩm hoặc đợt key</span>
      <input className="adm-input" type="search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') submitQuery?.() }} placeholder="Mã hoặc tên sản phẩm, đợt key" />
    </label></div>
    <section className="adm-card"><CursorListState list={stock} resetKey={`stock:${q}`} label="Đang tải kho của bạn" noun="sản phẩm">{(rows) => <div className="pm-packs">{rows.map((row) => <div className="pm-pack" key={row.key}><strong>{row.label}</strong><p>{row.byState.READY} key chưa cấp</p>{row.byState.READY === 0 && <p className="adm-muted">Hết key của gói này. Hãy nhờ Quản lý bán hàng phân bổ thêm.</p>}<button className="adm-btn adm-btn--primary" disabled={row.byState.READY === 0} onClick={() => void issue(row)} type="button">Phát hành key</button></div>)}</div>}</CursorListState></section>
    <section className="adm-card"><CursorListState list={batches} resetKey={`batches:${q}`} label="Đang tải tồn theo đợt" noun="đợt">{(rows) => <StackedBarChart expandedTable rows={rows.map((row) => ({ id: row.key, label: row.key, caption: row.label, group: '', values: [row.byState.READY, row.byState.ISSUED, row.byState.ACTIVATED] }))} series={SALE_CHART_SERIES} title="Key của tôi theo từng đợt" />}</CursorListState></section>
    <IssuedKeyDialog issued={issued} onClose={() => setIssued(null)} />
  </>
}
