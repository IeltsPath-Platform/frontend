import { useState } from 'react'
import { useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { pointSearch, saleApi } from '../api/pointApi'
import { SALE_STATUS_LABEL } from '../data/selectors'
import type { KeyDto, KeyState, Product } from '../data/types'
import { formatShortDateTime } from '../shared/format'
import { KeyDetailDialog } from '../shared/KeyDetailDialog'
import { ProductSearch } from '../shared/ProductSearch'
import { SaleStatusBadge } from '../shared/StatusBadge'
import { usePointCursor } from '../shared/usePointCursor'
import { CursorListState } from '../shared/CursorListState'

type Filter = 'ALL' | 'ISSUED' | 'ACTIVATED' | 'REVOKED' | 'EXPIRED'
const FILTERS: readonly Filter[] = ['ALL', 'ISSUED', 'ACTIVATED', 'REVOKED', 'EXPIRED']
export function IssuedKeysPage() {
  const q = useDebouncedAdminSearch()
  const [product, setProduct] = useState<Product | null>(null)
  const [filter, setFilter] = useState<Filter>('ALL')
  const [detail, setDetail] = useState<KeyDto | null>(null)
  const key = `issued:${product?.id ?? ''}:${filter}:${q}`
  const state: KeyState | undefined = filter === 'ALL' ? undefined : filter
  const keys = usePointCursor(key, (cursor, signal) => pointSearch.issued({ productId: product?.id, state, q }, cursor, signal))
  return <>
    <section className="adm-titlebar"><div><h1>Key đã phát hành</h1><p>Theo dõi key bạn đã phát hành, theo sản phẩm và trạng thái.</p></div></section>
    <ProductSearch value={product} onChange={setProduct} allowAll />
    <section aria-label="Key đã phát hành" className="adm-card"><div className="pm-chips">{FILTERS.map((value) => <button aria-pressed={filter === value} className={`pm-chip${filter === value ? ' is-active' : ''}`} key={value} onClick={() => setFilter(value)} type="button">{value === 'ALL' ? 'Tất cả' : SALE_STATUS_LABEL[value]}</button>)}</div>
      <CursorListState list={keys} label="Đang tải key" noun="key" resetKey={key}>{(rows) => rows.length ? <div className="adm-table-wrap"><table className="adm-table pm-table"><thead><tr><th>Mã key</th><th>Trạng thái</th><th>Sản phẩm</th><th>Ngày cấp</th><th>Thao tác</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td className="pm-code">{row.maskedCode}</td><td><SaleStatusBadge status={row.state} /></td><td>{row.productName}</td><td>{formatShortDateTime(row.issuedAt)}</td><td><button className="adm-btn adm-btn--small" onClick={() => setDetail(row)} type="button">Xem chi tiết</button></td></tr>)}</tbody></table></div> : <p>Không có key khớp bộ lọc.</p>}</CursorListState>
    </section>
    <KeyDetailDialog keyRecord={detail} onClose={() => setDetail(null)} reveal={async (id) => (await saleApi.reveal(id)).code} saleName={null} />
  </>
}
