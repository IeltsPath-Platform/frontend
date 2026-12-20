import { useState, type MouseEvent } from 'react'
import { useCursorList } from '@/features/admin/lib/useCursorList'
import { searchProducts } from '../api/pointApi'
import type { Product } from '../data/types'
import { CursorListState } from './CursorListState'
import { productGrant } from './product-text'

/**
 * A growing catalog is searched remotely; selection survives a new search. As a filter (`allowAll`) it is a dropdown;
 * as a form step it lists the products in place, so the choice cannot be missed.
 */
export function ProductSearch({ value, onChange, allowAll = false }: { value: Product | null; onChange: (product: Product | null) => void; allowAll?: boolean }) {
  const [q, setQ] = useState('')
  const products = useCursorList(`product-picker:${q}`, (cursor, signal) => searchProducts({ q }, cursor, signal))

  function choose(product: Product | null, event: MouseEvent<HTMLButtonElement>) {
    onChange(product)
    event.currentTarget.closest('details')?.removeAttribute('open')
  }

  const search = <input aria-label="Tìm sản phẩm" className="adm-input" type="search" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Tìm mã hoặc tên sản phẩm" />
  const list = (
    <CursorListState quiet list={products} resetKey={q} label="Đang tải sản phẩm" noun="sản phẩm">
      {(rows) => <div role="group" aria-label="Sản phẩm" className={allowAll ? 'pm-picker__list' : 'pm-options'}>{rows.map((item) => (
        <button key={item.id} type="button" aria-label={item.name} aria-pressed={value?.id === item.id} className={`pm-option${value?.id === item.id ? ' is-selected' : ''}`} onClick={(event) => choose(item, event)}>
          <span className="pm-option__text">{item.name}<small>{productGrant(item)}</small></span>
        </button>
      ))}</div>}
    </CursorListState>
  )

  if (!allowAll) return <div className="pm-product-step">{search}{list}</div>
  return (
    <details className="pm-picker">
      <summary>{value ? value.name : 'Tất cả sản phẩm'}</summary>
      <div className="pm-picker__panel">
        {search}
        <button type="button" className="adm-btn" onClick={(event) => choose(null, event)}>Tất cả sản phẩm</button>
        {list}
      </div>
    </details>
  )
}
