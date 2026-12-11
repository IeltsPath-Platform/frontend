import { useState, type FormEvent } from 'react'
import { useToast } from '@/components/toast/toastContext'
import { AdminModal } from '../../components/AdminLayer'
import { useAdminErrorToast } from '../../lib/useAdminError'
import { updateBlock } from '../api/lessonApi'
import { lessonErrorText } from '../lib/lessonErrors'
import type { LessonBlock, LessonEditor } from '../types'
import { LessonPointChecks } from './LessonPointChecks'

/** Changes which knowledge points a passage or recording already in the lesson is meant for; its content stays as it is. */
export function LessonSourcePointsModal({ lesson, block, onClose, onSaved }: { lesson: LessonEditor; block: LessonBlock; onClose: () => void; onSaved: () => void }) {
  // A point taken out of the lesson since is dropped here: the server only accepts points of the lesson.
  const [points, setPoints] = useState(() => block.knowledgePointIds.filter((id) => lesson.knowledgePointIds.includes(id)))
  const [busy, setBusy] = useState(false)
  const fail = useAdminErrorToast()
  const { toast } = useToast()

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !block.assetId) return
    setBusy(true)
    try {
      await updateBlock(lesson.id, block.id, { blockType: 'ASSET', assetId: block.assetId, knowledgePointIds: points })
      toast({ title: 'Thành công', description: 'Đã lưu điểm kiến thức của nguồn.', tone: 'success' })
      onSaved()
    } catch (reason) { fail(lessonErrorText(reason)) }
    finally { setBusy(false) }
  }

  return <AdminModal onClose={onClose} stacked top title="Gắn điểm kiến thức">
    {() => <form className="adm-form" noValidate onSubmit={(event) => void submit(event)}>
      <LessonPointChecks disabled={busy} lesson={lesson} onChange={setPoints} value={points} />
      <div className="adm-form-footer">
        <button className="adm-btn" disabled={busy} onClick={onClose} type="button">Đóng</button>
        <button className="adm-btn adm-btn--primary" disabled={busy} type="submit">{busy ? 'Đang lưu…' : 'Lưu'}</button>
      </div>
    </form>}
  </AdminModal>
}
