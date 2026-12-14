import { useContentList, useContentSearchText } from '../../course-drafts/lib/useContentList'
import { ContentListFooter } from '../../course-drafts/components/ContentListFooter'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { knowledgePointSchema } from '../types'
import { useState } from 'react'
import type { KnowledgePoint } from '../types'

/** The points that must be learned before this one: a list to search and tick, with how many are ticked. */
export function PrerequisitePicker({ selected, onChange, excludeId, candidates }: {
  candidates: readonly KnowledgePoint[]
  excludeId?: string
  selected: readonly string[]
  onChange: (ids: string[]) => void
}) {
  const [query, setQuery] = useState('')
  const [pickedRows, setPickedRows] = useState<Record<string, KnowledgePoint>>({})
  const q = useContentSearchText(query)
  const list = useContentList('knowledge-points', knowledgePointSchema, { q, excludeId, includeInactive: true })
  const shown = list.items
  const labels = new Map([...candidates, ...Object.values(pickedRows), ...shown].map((point) => [point.id, point]))
  function remove(id: string) {
    setPickedRows((previous) => { const next = { ...previous }; delete next[id]; return next })
    onChange(selected.filter((item) => item !== id))
  }
  function toggle(point: KnowledgePoint, on: boolean) {
    if (!on) { remove(point.id); return }
    const retained = new Set(selected)
    setPickedRows((previous) => ({ ...Object.fromEntries(Object.entries(previous).filter(([id]) => retained.has(id))), [point.id]: point }))
    onChange([...new Set([...selected, point.id])])
  }

  return <fieldset className="kg-prereq">
    <legend>Cần học trước<span className="adm-badge kg-prereq__count">{selected.length}</span></legend>
    {selected.length > 0 ? <ul className="kg-prereq__list" aria-label="Tiên quyết đã chọn">{selected.map((id) => {
      const point = labels.get(id)
      return <li key={id}><span>{point ? point.code + ' · ' + point.name : id}</span><button type="button" className="adm-btn adm-btn--small" onClick={() => remove(id)}>Bỏ chọn</button></li>
    })}</ul> : null}
    <input aria-label="Tìm điểm kiến thức tiên quyết" className="adm-input" onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo mã hoặc tên" type="search" value={query} />
    <ul className="kg-prereq__list">
      {list.status === 'loading' ? <li><AdminLoading label="Đang tải điểm kiến thức…" /></li> : null}
      {shown.length === 0 && list.status === 'success' ? <li className="adm-muted kg-prereq__empty">Không có điểm nào khớp.</li> : shown.map((point) => <li key={point.id}>
        <label className="adm-check">
          <input checked={selected.includes(point.id)} onChange={(event) => toggle(point, event.target.checked)} type="checkbox" />
          <span><code>{point.code}</code> {point.name}</span>
        </label>
      </li>)}
      <li><ContentListFooter list={list} noun="điểm kiến thức" /></li>
    </ul>
    {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
  </fieldset>
}
