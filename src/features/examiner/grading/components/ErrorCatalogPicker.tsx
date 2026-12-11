import { useEffect, useId, useState } from 'react'
import { AdminError, AdminLoading } from '@/features/admin/components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '@/features/admin/components/InfiniteSentinel'
import { ERROR_CATEGORIES, type ErrorType } from '@/features/admin/error-types/types'
import { ERROR_CATEGORY_LABEL } from '@/features/admin/error-types/lib/errorTypeLabels'
import { useCursorList } from '@/features/admin/lib/useCursorList'
import { searchActiveErrorTypes } from '../api/examinerGradingApi'

const WRITING_CATEGORIES = ['GRAMMAR', 'VOCABULARY', 'COHERENCE', 'TASK', 'SPELLING_NUMBER'] as const
const errorId = (row: ErrorType) => row.code

/** Selection belongs to the form; searching or loading another page never clears it. */
export function ErrorCatalogPicker({ skill, selected, multiple = false, onChoose }: {
  skill: 'WRITING' | 'SPEAKING'
  selected: readonly string[]
  multiple?: boolean
  onChoose: (type: ErrorType) => void
}) {
  const [query, setQuery] = useState('')
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const groupId = useId()
  useEffect(() => {
    const timer = window.setTimeout(() => setQ(query.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [query])
  const key = JSON.stringify(['examiner-error-picker', skill, q, category])
  const list = useCursorList(key, (cursor, signal) => searchActiveErrorTypes(skill, { q, category }, cursor, signal), { getId: errorId })
  const categories = skill === 'WRITING' ? WRITING_CATEGORIES : ERROR_CATEGORIES

  return <div className="eg-error-catalog">
    <div className="adm-eg-row">
      <label className="adm-field">
        <span>Tìm mã hoặc tên lỗi</span>
        <input className="adm-input" maxLength={100} onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); setQ(query.trim()) } }} value={query} />
      </label>
      <label className="adm-field">
        <span>Nhóm lỗi</span>
        <select className="adm-select" onChange={(event) => setCategory(event.target.value)} value={category}>
          <option value="">Tất cả nhóm</option>
          {categories.map((value) => <option key={value} value={value}>{ERROR_CATEGORY_LABEL[value]}</option>)}
        </select>
      </label>
    </div>
    {list.status === 'loading' ? <AdminLoading /> : null}
    {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
    <div className="eg-error-catalog__results" role="group" aria-label="Các mã lỗi phù hợp">
      {list.items.map((type) => <label className="eg-errors__item" key={type.code} title={type.fixHint}>
        <input type={multiple ? 'checkbox' : 'radio'} name={groupId} checked={selected.includes(type.code)} onChange={() => onChoose(type)} />
        <span>{type.name} · <small>{type.code}</small></span>
      </label>)}
      {list.status === 'success' ? <>
        {list.items.length === 0 ? <p className="adm-muted">Không có mã lỗi phù hợp.</p> : null}
        <InfiniteCount items={list.items.length} total={list.total} noun="mã lỗi" />
        <InfiniteSentinel hasMore={list.hasMore} itemCount={list.items.length} loadingMore={list.loadingMore}
          moreError={list.moreError} noun="mã lỗi" onReachEnd={list.loadMore} onRetry={list.retryMore} resetKey={key} />
      </> : null}
    </div>
  </div>
}
