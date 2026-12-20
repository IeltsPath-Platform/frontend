import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { pointSearch } from '../api/pointApi'
import type { Product } from '../data/types'
import { MANAGER_BASE } from '../shared/point-menu'
import { ProductSearch } from '../shared/ProductSearch'
import { usePointCursor } from '../shared/usePointCursor'
import { CursorListState } from '../shared/CursorListState'
import { BatchTable } from './BatchTable'

export function BatchListPage() {
  const q = useDebouncedAdminSearch()
  const [product, setProduct] = useState<Product | null>(null)
  const [month, setMonth] = useState('')
  const key = `batches:${product?.id ?? ''}:${month}:${q}`
  const batches = usePointCursor(key, (cursor, signal) => pointSearch.batches({ productId: product?.id, month: month || undefined, q }, cursor, signal), { getId: (row) => row.code })
  return <>
    <section className="adm-titlebar"><div><h1>Đợt key</h1><p>Mỗi đợt gồm các key cùng một sản phẩm và cùng hạn dùng, tạo trong một lần.</p></div><Link className="adm-btn adm-btn--primary" to={`${MANAGER_BASE}/batches/new`}>+ Tạo đợt key mới</Link></section>
    <div className="pm-filterrow">
      <ProductSearch value={product} onChange={setProduct} allowAll />
      <label className="pm-filterbar">Tháng tạo<input type="month" className="adm-input" value={month} onChange={(event) => setMonth(event.target.value)} /></label>
    </div>
    <section aria-label="Danh sách đợt key" className="adm-card"><CursorListState list={batches} label="Đang tải đợt key" noun="đợt" resetKey={key}>{(rows) => rows.length ? <BatchTable batches={rows} /> : <p>Không có đợt key khớp bộ lọc.</p>}</CursorListState></section>
  </>
}
