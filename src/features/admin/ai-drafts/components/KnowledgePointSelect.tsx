import { useEffect, useRef, useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { AdminModal } from '../../components/AdminLayer'
import { plainText } from '../lib/plainText'
import './ErrorCodeSelect.css'

interface PointOption { id: string; code?: string; name: string }

/** Chooses the knowledge point a question tests, from the points the draft offers, in a popup with a search. */
export function KnowledgePointSelect({ value, points, description, disabled, onChange }: {
  value: string | null
  points: readonly PointOption[]
  /** Says which question the point is for. */
  description: string
  disabled?: boolean
  onChange: (knowledgePointId: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const shown = value ? points.find((point) => point.id === value)?.name ?? 'Điểm kiến thức không còn dùng' : 'Không gắn'
  return <>
    <button aria-haspopup="dialog" aria-label={`Điểm kiến thức: ${shown}`} className={`adm-codepick${value ? '' : ' is-empty'}`}
      disabled={disabled} onClick={() => setOpen(true)} type="button">
      <span>{shown}</span>
      <ChevronRight aria-hidden="true" size={16} />
    </button>
    {open ? <AdminModal onClose={() => setOpen(false)} stacked top title="Chọn điểm kiến thức" description={description}>
      {(close) => <KnowledgePointList onPick={(id) => { close(); if (id !== value) onChange(id) }} points={points} value={value} />}
    </AdminModal> : null}
  </>
}

function KnowledgePointList({ value, points, onPick }: {
  value: string | null; points: readonly PointOption[]; onPick: (id: string | null) => void
}) {
  const [search, setSearch] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // After the popup has taken the focus from the layer under it: the search is ready to type in, the current point in view.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      input.current?.focus()
      list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: 'center' })
    })
    return () => window.clearTimeout(timer)
  }, [])
  const wanted = plainText(search.trim())
  const found = points.filter((point) => plainText(`${point.code ?? ''} ${point.name}`).includes(wanted))

  const row = (id: string | null, name: string, code?: string) => <li key={id ?? 'none'}>
    <button aria-pressed={value === id} className="adm-codelist__item" onClick={() => onPick(id)} type="button">
      <span className="adm-codelist__name">{name}</span>
      {code ? <code>{code}</code> : null}
      {value === id ? <Check aria-hidden="true" size={16} /> : null}
    </button>
  </li>

  return <div className="adm-codelist">
    <input aria-label="Tìm điểm kiến thức" className="adm-input" onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tên hoặc mã" ref={input} value={search} />
    <div className="adm-codelist__scroll" ref={list}>
      <ul>
        {row(null, 'Không gắn')}
        {found.map((point) => row(point.id, point.name, point.code))}
      </ul>
      {found.length === 0 ? <p className="adm-muted">Không có điểm kiến thức nào khớp.</p> : null}
    </div>
  </div>
}
