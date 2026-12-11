import { useState } from 'react'
import { useCursorList } from '../../lib/useCursorList'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { adminVocabularyApi } from '../adminVocabularyApi'
import { useToast } from '@/components/toast/toastContext'

export function VocabularySetWords({ setId }: { setId: string }) {
  const [q, setQ] = useState('')
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()
  const key = `set-words:${setId}:${q}`
  const words = useCursorList(key, (cursor, signal) => adminVocabularyApi.words(setId, q, cursor, signal))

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
    <input className="adm-input" aria-label="Tìm từ trong bộ" placeholder="Tìm từ hoặc nghĩa" value={q} onChange={(event) => setQ(event.target.value)} disabled={saving} />
    <p className="adm-muted">Dùng nút lên / xuống để đổi vị trí giữa các từ đang hiển thị. Thay đổi được lưu ngay.</p>
    <InfiniteCount items={words.items.length} total={words.total} noun="từ" />
    {words.status === 'loading' ? <AdminLoading label="Đang tải từ trong bộ…" /> : null}
    {words.status === 'error' ? <AdminError message={words.error ?? 'Không tải được từ trong bộ.'} onRetry={words.reload} /> : null}
    <div style={{ overflowY: 'auto', minHeight: 0 }}>
      {words.items.map((item, index) => <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', padding: '0.75rem', borderBottom: '1px solid #e2e8f0' }}>
        <div><strong>{item.lemma}</strong><div className="adm-muted">{item.senses.map((sense) => sense.vietnameseMeaning || sense.englishDefinition).filter(Boolean).join('; ')}</div></div>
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
