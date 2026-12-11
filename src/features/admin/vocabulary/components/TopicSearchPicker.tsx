import { useState } from 'react'
import { useCursorList } from '../../lib/useCursorList'
import { useAdminResource } from '../../lib/useAdminResource'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { AdminError } from '../../components/AdminState'
import { adminVocabularyApi } from '../adminVocabularyApi'

export function TopicSearchPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [q, setQ] = useState('')
  const topics = useCursorList(`topic-picker:${q}`, (cursor, signal) => adminVocabularyApi.topics({ q }, cursor, signal))
  const selected = useAdminResource(`selected-topic:${value}`, (signal) => value ? adminVocabularyApi.topicsByIds([value], signal) : Promise.resolve([]))
  const chosen = topics.items.find((row) => row.id === value) ?? selected.data?.[0]
  return <details className="adm-field"><summary>Chủ đề: {chosen?.nameVi || chosen?.name || (value ? 'Đang tải…' : 'Chưa chọn')}</summary><input className="adm-input" aria-label="Tìm chủ đề từ vựng" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Mã hoặc tên chủ đề" />
    {topics.status === 'error' ? <AdminError message={topics.error ?? 'Không tải được chủ đề.'} onRetry={topics.reload} /> : null}
    <button className="adm-btn" type="button" onClick={() => onChange('')}>Bỏ chọn chủ đề</button>
    {topics.status === 'loading' ? <p role="status">Đang tải chủ đề…</p> : null}
    {selected.status === 'error' ? <AdminError message={selected.error ?? 'Không tải được chủ đề đã chọn.'} onRetry={selected.reload} /> : null}
    <div style={{ maxHeight: 240, overflowY: 'auto' }} role="group" aria-label="Chọn chủ đề từ vựng">
    {topics.items.map((row) => <button className="adm-btn" key={row.id} type="button" style={{ display: 'block', minHeight: 40, width: '100%' }} aria-pressed={row.id === value} onClick={() => onChange(row.id)}>{row.nameVi || row.name}</button>)}
    <InfiniteCount items={topics.items.length} total={topics.total} noun="chủ đề" /><InfiniteSentinel hasMore={topics.hasMore} loadingMore={topics.loadingMore} moreError={topics.moreError} itemCount={topics.items.length} onReachEnd={topics.loadMore} onRetry={topics.retryMore} resetKey={q} noun="chủ đề" />
    </div>
  </details>
}
