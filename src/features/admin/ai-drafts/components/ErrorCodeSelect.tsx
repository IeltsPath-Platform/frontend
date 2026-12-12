import { useEffect, useRef, useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { AdminModal } from '../../components/AdminLayer'
import { ERROR_CATEGORY_LABEL } from '../../error-types/lib/errorTypeLabels'
import { ERROR_CATEGORIES, type ErrorCategory, type ErrorType } from '../../error-types/types'
import { plainText } from '../lib/plainText'
import './ErrorCodeSelect.css'

/** Chooses what a learner got wrong by picking this option, from the codes in use, in a popup grouped as the error-code page. */
export function ErrorCodeSelect({ label, value, types, onChange }: {
  label: string; value: string; types: readonly ErrorType[]; onChange: (code: string) => void
}) {
  const [open, setOpen] = useState(false)
  // A code that is no longer in use is still shown by its code, so saving the question does not silently drop it.
  const picked = types.find((type) => type.code === value)
  const shown = picked?.name ?? (value || 'Không gắn')
  return <div className="adm-field">
    <span>{label}</span>
    <button aria-haspopup="dialog" aria-label={`${label}: ${value ? shown : 'Không gắn'}`} className={`adm-codepick${value ? '' : ' is-empty'}`}
      onClick={() => setOpen(true)} title={value ? `${value} · ${shown}` : undefined} type="button">
      <span>{value ? shown : 'Gắn mã lỗi'}</span>
      <ChevronRight aria-hidden="true" size={16} />
    </button>
    {open ? <AdminModal onClose={() => setOpen(false)} stacked top title="Chọn mã lỗi" description={label}>
      {(close) => <ErrorCodeList onPick={(code) => { onChange(code); close() }} types={types} value={value} />}
    </AdminModal> : null}
  </div>
}

function ErrorCodeList({ value, types, onPick }: { value: string; types: readonly ErrorType[]; onPick: (code: string) => void }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<ErrorCategory | ''>('')
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // After the popup has taken the focus from the layer under it: the search is ready to type in, the current code in view.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      input.current?.focus()
      list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: 'center' })
    })
    return () => window.clearTimeout(timer)
  }, [])
  const present = ERROR_CATEGORIES.filter((item) => types.some((type) => type.category === item))
  const wanted = plainText(search.trim())
  const groups = present.filter((item) => !category || item === category)
    .map((item) => ({ item, codes: types.filter((type) => type.category === item && plainText(`${type.code} ${type.name}`).includes(wanted)) }))
    .filter((group) => group.codes.length > 0)

  const row = (code: string, name: string) => <li key={code || 'none'}>
    <button aria-pressed={value === code} className="adm-codelist__item" onClick={() => onPick(code)} type="button">
      <span className="adm-codelist__name">{name}</span>
      {code ? <code>{code}</code> : null}
      {value === code ? <Check aria-hidden="true" size={16} /> : null}
    </button>
  </li>

  return <div className="adm-codelist">
    <input aria-label="Tìm mã lỗi" className="adm-input" onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tên hoặc mã" ref={input} value={search} />
    <div aria-label="Lọc nhóm lỗi" className="adm-codelist__chips" role="group">
      {(['', ...present] as const).map((item) => <button aria-pressed={category === item} key={item || 'all'} onClick={() => setCategory(item)} type="button">
        {item ? ERROR_CATEGORY_LABEL[item] : 'Tất cả'}
      </button>)}
    </div>
    <div className="adm-codelist__scroll" ref={list}>
      <ul>{row('', 'Không gắn')}</ul>
      {groups.map((group) => <section aria-label={ERROR_CATEGORY_LABEL[group.item]} key={group.item}>
        <h4>{ERROR_CATEGORY_LABEL[group.item]}</h4>
        <ul>{group.codes.map((type) => row(type.code, type.name))}</ul>
      </section>)}
      {groups.length === 0 ? <p className="adm-muted">Không có mã lỗi nào khớp.</p> : null}
    </div>
  </div>
}
