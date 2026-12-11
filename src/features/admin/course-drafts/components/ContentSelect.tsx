import { useId, useState, type HTMLAttributes } from 'react'
import { z } from 'zod'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { useContentList, useContentSearchText } from '../lib/useContentList'
import type { ContentFilters } from '../api/contentSearchApi'
import { ContentListFooter } from './ContentListFooter'

const optionSchema = z.object({ id: z.string(), code: z.string(), name: z.string().optional(), title: z.string().optional() })
export function ContentSelect({ resource, label, value, onChange, filters = {}, disabled, emptyLabel = 'Tất cả', ...control }: {
  resource: string; label: string; value: string; onChange: (id: string) => void; filters?: ContentFilters; disabled?: boolean; emptyLabel?: string
} & Pick<HTMLAttributes<HTMLElement>, 'id' | 'aria-invalid' | 'aria-required' | 'aria-describedby' | 'onBlur'>) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const choicesId = useId()
  const q = useContentSearchText(text)
  const list = useContentList(resource, optionSchema, { ...filters, q }, { enabled: open && !disabled })
  const selected = useContentList(resource, optionSchema, { ids: value }, { enabled: !!value && !disabled, size: 1 })
  const current = selected.items[0] ?? list.items.find((row) => row.id === value)
  const choose = (id: string) => { onChange(id); setOpen(false); setText('') }
  return <div className="adm-field"><span>{label}</span>
    <button {...control} aria-label={label} aria-expanded={open} aria-controls={choicesId} className="adm-select" type="button" onClick={() => setOpen(!open)} disabled={disabled}>
      {current ? current.code + ' · ' + (current.name ?? current.title) : value ? selected.status === 'loading' ? 'Đang tải lựa chọn…' : 'Lựa chọn không còn khả dụng' : emptyLabel}
    </button>
    {selected.status === 'error' ? <AdminError message={selected.error!} onRetry={selected.reload} /> : null}
    {open ? <div id={choicesId} role="group" aria-label={label}>
      <input autoFocus className="adm-input" type="search" aria-label={'Tìm ' + label.toLocaleLowerCase('vi')} value={text} onChange={(event) => setText(event.target.value)} disabled={disabled} onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false) } }} />
      <div style={{ maxHeight: '18rem', overflowY: 'auto' }}>
        <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          <li><button className="adm-btn" type="button" style={{ width: '100%', textAlign: 'left' }} aria-pressed={!value} onClick={() => choose('')}>{emptyLabel}</button></li>
          {list.items.map((row) => <li key={row.id}><button className="adm-btn" type="button" style={{ width: '100%', minHeight: 40, textAlign: 'left' }} aria-pressed={row.id === value} onClick={() => choose(row.id)}>{row.code} · {row.name ?? row.title}</button></li>)}
        </ul>
        {list.status === 'loading' ? <AdminLoading /> : null}
        {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
        <ContentListFooter list={list} noun={label.toLocaleLowerCase('vi')} />
      </div>
    </div> : null}
  </div>
}
