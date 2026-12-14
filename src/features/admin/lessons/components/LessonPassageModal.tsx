import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import { useToast } from '@/components/toast/toastContext'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import { AdminField } from '../../components/AdminField'
import { AdminModal } from '../../components/AdminLayer'
import { useAdminErrorToast } from '../../lib/useAdminError'
import { addLessonPassage } from '../api/lessonApi'
import { lessonErrorText } from '../lib/lessonErrors'
import type { LessonEditor } from '../types'
import { LessonPointChecks } from './LessonPointChecks'

const MAX_PASSAGE_CHARS = 50_000
const schema = z.object({
  text: z.string().refine((value) => value.trim() !== '', 'Nhập nội dung bài đọc.')
    .refine((value) => value.length <= MAX_PASSAGE_CHARS, 'Bài đọc không được dài quá 50.000 ký tự.'),
})

/** Adds a passage to the end of the lesson from pasted text; the passage is then a source of questions. */
export function LessonPassageModal({ lesson, onClose, onSaved }: { lesson: LessonEditor; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState('')
  const [points, setPoints] = useState<string[]>(lesson.knowledgePointIds.length === 1 ? lesson.knowledgePointIds : [])
  const [busy, setBusy] = useState(false)
  const form = useFormErrors(schema, { text })
  const fail = useAdminErrorToast()
  const { toast } = useToast()

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !form.validate()) return
    setBusy(true)
    try {
      await addLessonPassage(lesson.id, { text, knowledgePointIds: points })
      toast({ title: 'Thành công', description: 'Đã thêm bài đọc vào bài học.', tone: 'success' })
      onSaved()
    } catch (reason) { fail(lessonErrorText(reason)) }
    finally { setBusy(false) }
  }

  return <AdminModal onClose={onClose} size="wide" stacked top title="Thêm bài đọc">
    {() => <form className="adm-form" noValidate onSubmit={(event) => void submit(event)}>
      <AdminField label="Bài đọc" {...form.field('text')}>
        <textarea className="adm-textarea" rows={14} value={text} onChange={(event) => setText(event.target.value)} />
      </AdminField>
      <LessonPointChecks disabled={busy} lesson={lesson} onChange={setPoints} value={points} />
      <div className="adm-form-footer">
        <button className="adm-btn" disabled={busy} onClick={onClose} type="button">Đóng</button>
        <button className="adm-btn adm-btn--primary" disabled={busy} type="submit">{busy ? 'Đang lưu…' : 'Thêm bài đọc'}</button>
      </div>
    </form>}
  </AdminModal>
}
