import { useAdminConfirm } from '@/features/admin/lib/useAdminConfirm'
import { useAdminResource } from '@/features/admin/lib/useAdminResource'
import { formatNumber } from '../shared/format'
import { productGrant } from '../shared/product-text'
import { searchProducts } from '../api/pointApi'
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
  const [sending, setSending] = useState(false)
  const { confirm, confirmDialog } = useAdminConfirm()
  // Only to say what each pack gives; a tile still works when this cannot be read.
  const catalog = useAdminResource('sale-product-catalog', (signal) => searchProducts({}, null, signal))
  const grantOf = (productId: string) => {
    const product = catalog.data?.content.find((item) => item.id === productId)
    return product ? productGrant(product) : ''
  }
  const unanswered = useRef<{ productId: string; key: string } | null>(null)
  async function issue(product: CountsDto) {
    if (inFlight.current) return
    inFlight.current = true
    const answer = await confirm({ title: 'Phát hành key?', message: `Phát một key ${product.label} cho học viên. Kho của bạn còn ${formatNumber(product.byState.READY)} key.`, confirmLabel: 'Phát hành' })
    if (!answer) { inFlight.current = false; return }
    setSending(true)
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
    } finally { inFlight.current = false; setSending(false) }
  }
  return <>
    <section className="adm-titlebar"><div><h1>Phát hành key</h1><p>Chọn sản phẩm trong kho của bạn để phát một key cho học viên.</p></div></section>
    <div className="pm-filterbar"><label className="adm-field"><span>Tìm sản phẩm hoặc đợt key</span>
      <input className="adm-input" type="search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') submitQuery?.() }} placeholder="Mã hoặc tên sản phẩm, đợt key" />
    </label></div>
    <section className="adm-card"><CursorListState quiet list={stock} resetKey={`stock:${q}`} label="Đang tải kho của bạn" noun="sản phẩm">{(rows) => rows.length === 0 ? <div className="adm-state"><p>{q ? 'Không có gói nào khớp từ khóa.' : 'Bạn chưa được phân bổ key nào. Hãy nhờ Quản lý bán hàng phân bổ.'}</p></div> : <div className="pm-packs">{rows.map((row) => <div className="pm-pack" key={row.key}><div><strong>{row.label}</strong><small>{grantOf(row.key)}</small></div><p className="pm-pack__stock"><strong>{formatNumber(row.byState.READY)}</strong>key chưa cấp</p>{row.byState.READY === 0 && <p className="adm-muted">Hết key của gói này. Hãy nhờ Quản lý bán hàng phân bổ thêm.</p>}<button className="adm-btn adm-btn--primary" disabled={row.byState.READY === 0 || sending} onClick={() => void issue(row)} type="button">Phát hành key</button></div>)}</div>}</CursorListState></section>
    {batches.status === 'success' && batches.items.length === 0 ? null : <section className="adm-card"><CursorListState quiet heading={<h2>Key của tôi theo từng đợt</h2>} list={batches} resetKey={`batches:${q}`} label="Đang tải tồn theo đợt" noun="đợt">{(rows) => <StackedBarChart hideTitle rows={rows.map((row) => ({ id: row.key, label: row.key, caption: row.label, group: '', values: [row.byState.READY, row.byState.ISSUED, row.byState.ACTIVATED] }))} series={SALE_CHART_SERIES} title="Key của tôi theo từng đợt" />}</CursorListState></section>}
    {confirmDialog}
    <IssuedKeyDialog issued={issued} onClose={() => setIssued(null)} />
  </>
}
