import { useState } from 'react'
import { useCursorList } from '../../lib/useCursorList'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { adminVocabularyApi } from '../adminVocabularyApi'
import { useToast } from '@/components/toast/toastContext'
import type { VocabularyCatalogItem } from '@/features/vocabulary/api/notebookApi'

/**
 * Words of one set. Adding and removing go through single-meaning endpoints, so a list that failed to load
 * or is only partly loaded can never overwrite the members of the set.
 */
export function VocabularySetWords({ setId, onMembershipChanged }: { setId: string; onMembershipChanged?: () => void }) {
  const [q, setQ] = useState('')
  const [saving, setSaving] = useState(false)
  const [addQuery, setAddQuery] = useState('')
  const [candidates, setCandidates] = useState<VocabularyCatalogItem[]>([])
  const [searching, setSearching] = useState(false)
  const { toast } = useToast()
  const key = `set-words:${setId}:${q}`
  const words = useCursorList(key, (cursor, signal) => adminVocabularyApi.words(setId, q, cursor, signal))
  const memberIds = new Set(words.items.flatMap((item) => item.senses.map((sense) => sense.id)))

  async function findCandidates() {
    if (!addQuery.trim()) return
    setSearching(true)
    try {
      const page = await adminVocabularyApi.items({ q: addQuery.trim(), status: 'ACTIVE' }, null)
      setCandidates(page.content)
    } catch (cause) {
      toast({ title: 'Không tìm được từ để thêm.', description: cause instanceof Error ? cause.message : 'Vui lòng thử lại.', tone: 'error' })
    } finally {
      setSearching(false)
    }
  }

  async function changeMembership(senseId: string, add: boolean) {
    setSaving(true)
    try {
      await (add ? adminVocabularyApi.addSetItem(setId, senseId) : adminVocabularyApi.removeSetItem(setId, senseId))
      toast({ title: add ? 'Đã thêm nghĩa vào bộ.' : 'Đã xóa nghĩa khỏi bộ.', tone: 'success' })
      words.refresh()
      onMembershipChanged?.()
    } catch (cause) {
      toast({ title: add ? 'Chưa thêm được vào bộ.' : 'Chưa xóa được khỏi bộ.', description: cause instanceof Error ? cause.message : 'Vui lòng thử lại.', tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const lower = Math.min(index, index + direction)
    const first = words.items[lower]
    const second = words.items[lower + 1]
    if (!first || !second) return
    setSaving(true)
    try {
      await adminVocabularyApi.reorderVisible(setId, [...second.senses, ...first.senses].map((sense) => sense.id))
      toast({ title: 'Đã lưu thứ tự từ vựng.', tone: 'success' })
      words.refresh()
    } catch (cause) {
      toast({ title: 'Chưa lưu được thứ tự.', description: cause instanceof Error ? cause.message : 'Vui lòng thử lại.', tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  return <>
    <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.5rem' }}>
      <input className="adm-input" aria-label="Tìm từ để thêm vào bộ" placeholder="Tìm từ để thêm vào bộ" value={addQuery} onChange={(event) => setAddQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void findCandidates() }} disabled={saving} />
      <button className="adm-btn" type="button" onClick={() => void findCandidates()} disabled={saving || searching}>{searching ? 'Đang tìm…' : 'Tìm từ'}</button>
    </div>
    {candidates.flatMap((item) => item.senses.map((sense) => <div key={sense.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', padding: '0.35rem 0' }}>
      <span><strong>{item.lemma}</strong> <span className="adm-muted">{sense.vietnameseMeaning || sense.englishDefinition}</span></span>
      <button className="adm-btn" type="button" aria-label={`Thêm ${item.lemma} vào bộ`} disabled={saving || memberIds.has(sense.id)} onClick={() => void changeMembership(sense.id, true)}>{memberIds.has(sense.id) ? 'Đã có' : '+ Thêm'}</button>
    </div>))}
    <input className="adm-input" aria-label="Tìm từ trong bộ" placeholder="Tìm từ hoặc nghĩa" value={q} onChange={(event) => setQ(event.target.value)} disabled={saving} />
    <p className="adm-muted">Dùng nút lên / xuống để đổi vị trí giữa các từ đang hiển thị. Thay đổi được lưu ngay.</p>
    <InfiniteCount items={words.items.length} total={words.total} noun="từ" />
    {words.status === 'loading' ? <AdminLoading label="Đang tải từ trong bộ…" /> : null}
    {words.status === 'error' ? <AdminError message={words.error ?? 'Không tải được từ trong bộ.'} onRetry={words.reload} /> : null}
    <div style={{ overflowY: 'auto', minHeight: 0 }}>
      {words.items.map((item, index) => <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', padding: '0.75rem', borderBottom: '1px solid #e2e8f0' }}>
        <div><strong>{item.lemma}</strong>{item.senses.map((sense) => <div key={sense.id} className="adm-muted" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          {sense.vietnameseMeaning || sense.englishDefinition}
          <button className="adm-btn" type="button" aria-label={`Xóa ${item.lemma} (${sense.vietnameseMeaning || sense.englishDefinition || ''}) khỏi bộ`} disabled={saving} onClick={() => void changeMembership(sense.id, false)}>×</button>
        </div>)}</div>
        <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
          <button className="adm-btn" type="button" aria-label={`Đưa ${item.lemma} lên`} disabled={saving || index === 0} onClick={() => void move(index, -1)}>↑</button>
          <button className="adm-btn" type="button" aria-label={`Đưa ${item.lemma} xuống`} disabled={saving || index === words.items.length - 1} onClick={() => void move(index, 1)}>↓</button>
        </div>
      </div>)}
      {words.status === 'success' && words.items.length === 0 ? <p>Không tìm thấy từ trong bộ.</p> : null}
      <InfiniteSentinel hasMore={words.hasMore && !saving} loadingMore={words.loadingMore} moreError={words.moreError} itemCount={words.items.length} onReachEnd={words.loadMore} onRetry={words.retryMore} resetKey={key} noun="từ" />
    </div>
  </>
}
