import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import { useToast } from '@/components/toast/toastContext'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import { AdminField } from '../../components/AdminField'
import { AdminModal } from '../../components/AdminLayer'
import { useAdminErrorToast } from '../../lib/useAdminError'
import { uploadAudio } from '../../packages/api/packageApi'
import { AUDIO_CONTENT_TYPES, AUDIO_MAX_BYTES } from '../../packages/types'
import { addLessonAudio } from '../api/lessonApi'
import { readAudioSeconds } from '../lib/audioDuration'
import { lessonErrorText } from '../lib/lessonErrors'
import type { LessonEditor } from '../types'
import { LessonPointChecks } from './LessonPointChecks'

const MAX_TRANSCRIPT_CHARS = 50_000
const MAX_SECONDS = 7200
const schema = z.object({
  file: z.string().min(1, 'Chọn tệp âm thanh.'),
  transcript: z.string().refine((value) => value.trim() !== '', 'Nhập transcript của đoạn nghe.')
    .refine((value) => value.length <= MAX_TRANSCRIPT_CHARS, 'Transcript không được dài quá 50.000 ký tự.'),
})

function problemOf(file: File): string | undefined {
  if (file.size === 0) return 'Tệp đang rỗng. Chọn tệp khác.'
  if (file.size > AUDIO_MAX_BYTES) return 'Tệp lớn hơn 25 MB. Chọn tệp nhỏ hơn.'
  if (!(AUDIO_CONTENT_TYPES as readonly string[]).includes(file.type)) return 'Tệp này không dùng được. Chọn tệp mp3, wav hoặc ogg.'
  return undefined
}

/** Adds a recording with its transcript to the end of the lesson; the transcript is then a source of questions. */
export function LessonAudioModal({ lesson, onClose, onSaved }: { lesson: LessonEditor; onClose: () => void; onSaved: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [fileProblem, setFileProblem] = useState<string | undefined>()
  // The key of the chosen file once it is stored, so saving again after an error does not upload it twice.
  const [stored, setStored] = useState<string | null>(null)
  const [transcript, setTranscript] = useState('')
  const [points, setPoints] = useState<string[]>(lesson.knowledgePointIds.length === 1 ? lesson.knowledgePointIds : [])
  const [busy, setBusy] = useState(false)
  const form = useFormErrors(schema, { file: file?.name ?? '', transcript })
  const fail = useAdminErrorToast()
  const { toast } = useToast()

  function choose(chosen: File | null) {
    setFile(chosen)
    setStored(null)
    setFileProblem(chosen ? problemOf(chosen) : undefined)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !form.validate() || !file || fileProblem) return
    setBusy(true)
    try {
      const seconds = await readAudioSeconds(file)
      if (seconds === null) { setFileProblem('Không phát được tệp này. Chọn tệp khác.'); return }
      if (seconds > MAX_SECONDS) { setFileProblem('Đoạn nghe không được dài quá 2 giờ.'); return }
      const mediaReference = stored ?? (await uploadAudio(file)).mediaReference
      setStored(mediaReference)
      await addLessonAudio(lesson.id, { mediaReference, durationSeconds: seconds, transcript, knowledgePointIds: points })
      toast({ title: 'Thành công', description: 'Đã thêm đoạn nghe vào bài học.', tone: 'success' })
      onSaved()
    } catch (reason) { fail(lessonErrorText(reason)) }
    finally { setBusy(false) }
  }

  return <AdminModal onClose={onClose} size="wide" stacked top title="Thêm đoạn nghe">
    {() => <form className="adm-form" noValidate onSubmit={(event) => void submit(event)}>
      <AdminField label="Tệp âm thanh" {...form.field('file')} error={fileProblem ?? form.field('file').error}>
        <input accept=".mp3,.wav,.ogg" className="adm-input" disabled={busy} type="file" onChange={(event) => choose(event.target.files?.[0] ?? null)} />
      </AdminField>
      <AdminField label="Transcript" {...form.field('transcript')}>
        <textarea className="adm-textarea" rows={12} value={transcript} onChange={(event) => setTranscript(event.target.value)} />
      </AdminField>
      <LessonPointChecks disabled={busy} lesson={lesson} onChange={setPoints} value={points} />
      <div className="adm-form-footer">
        <button className="adm-btn" disabled={busy} onClick={onClose} type="button">Đóng</button>
        <button className="adm-btn adm-btn--primary" disabled={busy} type="submit">{busy ? 'Đang lưu…' : 'Thêm đoạn nghe'}</button>
      </div>
    </form>}
  </AdminModal>
}
