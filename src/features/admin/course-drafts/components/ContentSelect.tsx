import { useEffect, useId, useRef, useState, type HTMLAttributes } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { z } from 'zod'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { useContentList, useContentSearchText } from '../lib/useContentList'
import type { ContentFilters } from '../api/contentSearchApi'
import { ContentListFooter } from './ContentListFooter'
import './ContentSelect.css'

const optionSchema = z.object({ id: z.string(), code: z.string(), name: z.string().optional(), title: z.string().optional() })
export function ContentSelect({ resource, label, value, onChange, filters = {}, disabled, emptyLabel = 'Tất cả', ...control }: {
  resource: string; label: string; value: string; onChange: (id: string) => void; filters?: ContentFilters; disabled?: boolean; emptyLabel?: string
} & Pick<HTMLAttributes<HTMLElement>, 'id' | 'aria-invalid' | 'aria-required' | 'aria-describedby' | 'onBlur'>) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const choicesId = useId()
  const q = useContentSearchText(text)
  const list = useContentList(resource, optionSchema, { ...filters, q }, { enabled: open && !disabled })
  const selected = useContentList(resource, optionSchema, { ids: value }, { enabled: !!value && !disabled, size: 1 })
  const current = selected.items[0] ?? list.items.find((row) => row.id === value)
  const noun = label.replace(/^(Lọc|Thuộc) /, '').toLocaleLowerCase('vi')
  const close = () => { setOpen(false); setText('') }
  const choose = (id: string) => { onChange(id); close(); trigger.current?.focus() }

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) close() }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  // The list grows as it loads; near the bottom of a form, scroll it into sight.
  useEffect(() => { if (open) panel.current?.scrollIntoView?.({ block: 'nearest' }) }, [open, list.items.length])

  return <div className="adm-field adm-picklist" ref={root}
    onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close() }}
    onKeyDown={(event) => { if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); trigger.current?.focus() } }}>
    <span>{label}</span>
    <div className="adm-picklist__anchor">
      <button {...control} ref={trigger} aria-label={label} aria-expanded={open} aria-controls={choicesId} className="adm-select adm-picklist__trigger" type="button" onClick={() => open ? close() : setOpen(true)} disabled={disabled}>
        <span className={value ? 'adm-picklist__value' : 'adm-picklist__value is-empty'}>
          {current ? <><span className="adm-picklist__code">{current.code} · </span>{current.name ?? current.title}</> : value ? selected.status === 'loading' ? 'Đang tải lựa chọn…' : 'Lựa chọn không còn khả dụng' : emptyLabel}
        </span>
        <ChevronDown aria-hidden="true" size={16} />
      </button>
      {open ? <div className="adm-picklist__panel" ref={panel} id={choicesId} role="group" aria-label={label}>
        <div className="adm-picklist__search">
          <Search aria-hidden="true" size={16} />
          <input autoFocus type="search" aria-label={'Tìm ' + noun} placeholder={'Tìm ' + noun} value={text} onChange={(event) => setText(event.target.value)} disabled={disabled}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }} />
        </div>
        <div className="adm-picklist__scroll">
          <ul>
            <li><button className="adm-picklist__option" type="button" aria-pressed={!value} onClick={() => choose('')}>
              <span className="adm-picklist__name">{emptyLabel}</span>{!value ? <Check aria-hidden="true" size={16} /> : null}
            </button></li>
            {list.items.map((row) => <li key={row.id}><button className="adm-picklist__option" type="button" aria-label={row.code + ' · ' + (row.name ?? row.title)} aria-pressed={row.id === value} onClick={() => choose(row.id)}>
              <span className="adm-picklist__name">{row.name ?? row.title}<small>{row.code}</small></span>{row.id === value ? <Check aria-hidden="true" size={16} /> : null}
            </button></li>)}
          </ul>
          {list.status === 'loading' ? <AdminLoading /> : null}
          {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
          {list.status !== 'loading' && list.status !== 'error' && list.items.length === 0 ? <p className="adm-picklist__none">Không có {noun} phù hợp.</p> : null}
          <ContentListFooter list={list} noun={noun} />
        </div>
      </div> : null}
    </div>
    {selected.status === 'error' ? <AdminError message={selected.error!} onRetry={selected.reload} /> : null}
  </div>
}
