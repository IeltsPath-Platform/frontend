import { useState } from 'react'
import { AdminModal } from '../../components/AdminLayer'
import { AdminError } from '../../components/AdminState'
import { ContentListFooter } from '../../course-drafts/components/ContentListFooter'
import { useContentList } from '../../course-drafts/lib/useContentList'
import type { TopicOption } from '../../lessons/types'
import { topicSchema } from '../types'
import { reorderTopics } from '../api/courseApi'
import { swappedGroup, topicError } from '../lib/topicHelpers'

export function TopicReorderDialog({ topic, sibling, onClose, onSaved }: { topic: TopicOption; sibling: TopicOption; onClose: () => void; onSaved: () => void }) {
  const list = useContentList('topics', topicSchema, { parentId: topic.parentTopicId ?? 'root' }, { size: 50 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function save() {
    if (list.status !== 'success' || list.hasMore || busy) return
    setBusy(true)
    try { await reorderTopics(topic.parentTopicId ?? null, swappedGroup(list.items, topic, sibling)); onSaved(); onClose() }
    catch (reason) { setError(topicError(reason)); list.reload() }
    finally { setBusy(false) }
  }
  return <AdminModal title="Đổi thứ tự chủ đề" onClose={onClose}>
    <p role="status">Cần tải đủ nhóm chủ đề cùng cấp trước khi đổi thứ tự.</p>
    <ul>{list.items.map((row) => <li key={row.id}>{row.code} · {row.name}</li>)}</ul>
    {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
    {error ? <AdminError message={error} onRetry={() => void save()} /> : null}
    <ContentListFooter list={list} noun="chủ đề" />
    <div className="adm-form-footer"><button className="adm-btn" onClick={onClose}>Đóng</button><button className="adm-btn adm-btn--primary" disabled={busy || list.status !== 'success' || list.hasMore} onClick={() => void save()}>Lưu</button></div>
  </AdminModal>
}
