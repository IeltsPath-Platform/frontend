import { useState } from 'react'
import { useCursorList } from '@/features/admin/lib/useCursorList'
import { searchProducts } from '../api/pointApi'
import type { Product } from '../data/types'
import { CursorListState } from './CursorListState'

/** A growing catalog is searched remotely; selection survives a new search. */
export function ProductSearch({ value, onChange, allowAll = false }: { value: Product | null; onChange: (product: Product | null) => void; allowAll?: boolean }) {
  const [q, setQ] = useState('')
  const products = useCursorList(`product-picker:${q}`, (cursor, signal) => searchProducts({ q }, cursor, signal))
  return <details className="pm-filterbar"><summary>{value ? value.name : allowAll ? 'Tất cả sản phẩm' : 'Chọn sản phẩm'}</summary>
    <label className="adm-field"><span>Tìm sản phẩm</span><input className="adm-input" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Mã hoặc tên sản phẩm" /></label>
    {value ? <p>Sản phẩm đã chọn: <strong>{value.name}</strong></p> : null}
    <button type="button" className="adm-btn" onClick={() => onChange(null)}>{allowAll ? 'Tất cả sản phẩm' : 'Bỏ chọn'}</button>
    <div style={{ maxHeight: 240, overflowY: 'auto' }}>
      <CursorListState list={products} resetKey={q} label="Đang tải sản phẩm" noun="sản phẩm">{(rows) => <div role="group" aria-label="Sản phẩm">{rows.map((item) => <button key={item.id} type="button" className="adm-btn" aria-pressed={value?.id === item.id} style={{ display: 'block', minHeight: 40, width: '100%' }} onClick={() => onChange(item)}>{item.name}</button>)}</div>}</CursorListState>
    </div>
  </details>
}
