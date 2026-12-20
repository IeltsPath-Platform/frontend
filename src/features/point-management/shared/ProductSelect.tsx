import { useEffect, useId, useRef, useState, type FocusEvent } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { useCursorList } from '@/features/admin/lib/useCursorList'
import { searchProducts } from '../api/pointApi'
import type { Product } from '../data/types'
import { CursorListState } from './CursorListState'
import { productGrant } from './product-text'
import '@/features/admin/course-drafts/components/ContentSelect.css'

/**
 * The product dropdown, drawn like the content pickers of the author pages: a select that opens a searchable list. It is
 * the control of an `AdminField`, which prints the label. `emptyLabel` is what shows with no product, and the first
 * choice of a filter; a form that needs a product sets `required` and gets no such choice.
 */
export function ProductSelect({ value, onChange, emptyLabel, required = false, id, onBlur, ...aria }: {
  value: Product | null
  onChange: (product: Product | null) => void
  emptyLabel: string
  required?: boolean
  id?: string
  onBlur?: (event: FocusEvent<HTMLElement>) => void
  'aria-invalid'?: boolean
  'aria-required'?: boolean
  'aria-describedby'?: string
}) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const products = useCursorList(`product-picker:${q}`, (cursor, signal) => searchProducts({ q }, cursor, signal))

  function close() {
    setOpen(false)
    setQ('')
  }

  function choose(product: Product | null) {
    onChange(product)
    close()
    trigger.current?.focus()
  }

  useEffect(() => {
    if (!open) return undefined
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) close() }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      close()
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', outside)
    // Capture on window runs before the drawer's own Esc handler, so Esc closes this list and not the form around it.
    window.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', escape, true)
    }
  }, [open])

  return (
    <div
      className="adm-picklist"
      onBlur={(event) => {
        // Moving between the button, the search box and the choices is still the same field.
        if (event.currentTarget.contains(event.relatedTarget)) return
        if (event.relatedTarget) close()
        onBlur?.(event)
      }}
      ref={root}
    >
      <div className="adm-picklist__anchor">
        <button
          {...aria}
          aria-controls={panelId}
          aria-expanded={open}
          aria-label={`Sản phẩm: ${value?.name ?? emptyLabel}`}
          className="adm-select adm-picklist__trigger"
          id={id}
          onClick={() => (open ? close() : setOpen(true))}
          ref={trigger}
          type="button"
        >
          <span className={value ? 'adm-picklist__value' : 'adm-picklist__value is-empty'}>{value?.name ?? emptyLabel}</span>
          <ChevronDown aria-hidden="true" size={16} />
        </button>
        {open ? (
          <div aria-label="Chọn sản phẩm" className="adm-picklist__panel" id={panelId} role="group">
            <div className="adm-picklist__search">
              <Search aria-hidden="true" size={16} />
              <input
                aria-label="Tìm sản phẩm"
                autoFocus
                onChange={(event) => setQ(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }}
                placeholder="Tìm mã hoặc tên sản phẩm"
                type="search"
                value={q}
              />
            </div>
            <div className="adm-picklist__scroll">
              {required ? null : (
                <button aria-pressed={!value} className="adm-picklist__option" onClick={() => choose(null)} type="button">
                  <span className="adm-picklist__name">{emptyLabel}</span>
                  {value ? null : <Check aria-hidden="true" size={16} />}
                </button>
              )}
              <CursorListState empty={<p className="adm-picklist__none">Không có sản phẩm phù hợp.</p>} label="Đang tải sản phẩm" list={products} noun="sản phẩm" quiet resetKey={q}>
                {(rows) => (
                  <ul>
                    {rows.map((product) => (
                      <li key={product.id}>
                        <button aria-label={product.name} aria-pressed={product.id === value?.id} className="adm-picklist__option" onClick={() => choose(product)} type="button">
                          <span className="adm-picklist__name">{product.name}<small>{productGrant(product)}</small></span>
                          {product.id === value?.id ? <Check aria-hidden="true" size={16} /> : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </CursorListState>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
