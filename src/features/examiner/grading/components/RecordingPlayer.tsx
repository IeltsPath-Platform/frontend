import { useCallback, useEffect, useState } from 'react'
import { Headphones, Plus, RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import { adminErrorMessage } from '@/features/admin/lib/adminErrors'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import { NoteTrack } from '@/features/practice/speaking/NoteTrack'
import {
  NOTE_CATEGORIES, NOTE_LIMITS, categoryLabel, formatAt, type NoteCategory, type SpeakingNote,
} from '@/features/practice/speaking/speakingNotes'
import { useSignedAudio } from '@/features/practice/speaking/useSignedAudio'
import '@/features/practice/speaking/note-track.css'
import { getRecordingUrl } from '../api/examinerGradingApi'
import { ModelAnswerRecorder } from './ModelAnswerRecorder'
import type { SpeakingRecording } from '../types'

const seconds = (durationMs: number) => {
  const total = Math.round(durationMs / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** How far the buttons beside the player move it, to catch a word again without dragging the bar. */
const SKIP_SECONDS = 5

interface Question { comment: string; modelAnswerAudio: string }

/**
 * One answer of the learner, with everything the examiner can say about it: play it, pin a note to the moment the player is at
 * (a category, what is wrong, how to say it), write a short comment for the question and record a better way to say it. The address
 * of the audio is short-lived, so it is asked for when the examiner presses "Nghe".
 */
export function RecordingPlayer({ jobId, recording, notes, question, onAddNote, onRemoveNote, onQuestion }: {
  jobId: string
  recording: SpeakingRecording
  /** The notes of this recording only. */
  notes: readonly SpeakingNote[]
  question: Question
  onAddNote: (note: SpeakingNote) => void
  onRemoveNote: (note: SpeakingNote) => void
  onQuestion: (patch: Partial<Question>) => void
}) {
  const fetchUrl = useCallback(async () => (await getRecordingUrl(jobId, recording.index)).url, [jobId, recording.index])
  const { bindAudio, url, loading, error: audioError, load, seek, skip, onReady, fail, nowMs, pause } = useSignedAudio(fetchUrl)
  const [draft, setDraft] = useState<{ atMs: number; category: NoteCategory; note: string; suggestion: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const notify = useAdminErrorToast()
  // The recording is fetched from a short-lived address that can fail on its own, so the failure is announced once it arrives.
  useEffect(() => { if (audioError) notify(audioError) }, [audioError, notify])

  const startNote = useCallback(() => {
    pause()
    setDraft({ atMs: nowMs(), category: 'PRONUNCIATION', note: '', suggestion: '' })
    setError(null)
  }, [nowMs, pause])

  function addNote() {
    if (!draft) return
    if (draft.note.trim() === '') { setError('Hãy viết ghi chú: lỗi nào, ở chỗ nào.'); return }
    if (notes.length >= NOTE_LIMITS.notes) { setError('Mỗi bài có tối đa 60 ghi chú.'); return }
    try {
      onAddNote({
        recordingIndex: recording.index, atMs: draft.atMs, category: draft.category, note: draft.note.trim(),
        ...(draft.suggestion.trim() ? { suggestion: draft.suggestion.trim() } : {}),
      })
      setDraft(null)
    } catch (reason) {
      setError(adminErrorMessage(reason))
    }
  }

  const sorted = [...notes].sort((a, b) => a.atMs - b.atMs)
  return (
    <li className="eg-recording">
      <div className="eg-recording__head">
        <span className="adm-badge adm-badge--muted">Part {recording.partNo} · Câu {recording.questionNo}</span>
        <span className="adm-muted">{seconds(recording.durationMs)}</span>
      </div>
      <p className="adm-eg-text">{recording.question}</p>

      {url ? (
        <div className="eg-recording__player">
          <audio
            aria-label={`Bản ghi Part ${recording.partNo}, câu ${recording.questionNo}`}
            autoPlay
            controls
            onError={fail}
            onLoadedMetadata={onReady}
            ref={bindAudio}
            src={url} />
          <button aria-label={`Lùi ${SKIP_SECONDS} giây`} className="adm-btn eg-skip" onClick={() => skip(-SKIP_SECONDS * 1000)} type="button">
            <RotateCcw aria-hidden="true" size={16} />{SKIP_SECONDS}s
          </button>
          <button aria-label={`Tiến ${SKIP_SECONDS} giây`} className="adm-btn eg-skip" onClick={() => skip(SKIP_SECONDS * 1000)} type="button">
            <RotateCw aria-hidden="true" size={16} />{SKIP_SECONDS}s
          </button>
        </div>
      ) : (
        <button className="adm-btn ex-action" disabled={loading} onClick={() => void load()} type="button">
          <Headphones aria-hidden="true" size={16} />{loading ? 'Đang tải…' : 'Nghe bản ghi'}
        </button>
      )}

      <NoteTrack durationMs={recording.durationMs} notes={sorted} onSeek={seek} />

      {draft ? (
        <div className="eg-note-form" role="group" aria-label="Ghi chú mới">
          <p className="eg-note-form__at">Ghi chú tại <strong>{formatAt(draft.atMs)}</strong></p>
          <div className="eg-note-form__cats" role="group" aria-label="Loại ghi chú">
            {NOTE_CATEGORIES.map((item) => (
              <button
                aria-pressed={draft.category === item.key}
                className="eg-chip"
                key={item.key}
                onClick={() => setDraft({ ...draft, category: item.key })}
                type="button">{item.label}</button>
            ))}
          </div>
          <textarea
            aria-label="Lỗi hoặc điểm cần lưu ý"
            className="adm-textarea"
            maxLength={NOTE_LIMITS.note}
            onChange={(event) => setDraft({ ...draft, note: event.target.value })}
            placeholder="Chỗ này có gì cần lưu ý? Ví dụ: âm cuối /d/ bị nuốt."
            rows={2}
            value={draft.note} />
          <input
            aria-label="Gợi ý sửa"
            className="adm-input"
            maxLength={NOTE_LIMITS.suggestion}
            onChange={(event) => setDraft({ ...draft, suggestion: event.target.value })}
            placeholder="Gợi ý sửa (không bắt buộc): nên nói thế nào?"
            value={draft.suggestion} />
          {error ? <p className="adm-alert adm-alert--error" role="alert">{error}</p> : null}
          <div className="adm-eg-actions">
            <button className="adm-btn adm-btn--primary ex-action" onClick={addNote} type="button">Thêm ghi chú</button>
            <button className="adm-btn ex-action" onClick={() => { setDraft(null); setError(null) }} type="button">Hủy</button>
          </div>
        </div>
      ) : (
        <button className="adm-btn ex-action eg-note-add" disabled={!url} onClick={startNote} title={url ? undefined : 'Bấm Nghe bản ghi trước'} type="button">
          <Plus aria-hidden="true" size={16} />Ghi chú tại mốc hiện tại
        </button>
      )}

      {sorted.length > 0 ? (
        <ul className="eg-notes">
          {sorted.map((note, index) => (
            <li key={`${note.atMs}-${index}`}>
              <button className="eg-notes__at" onClick={() => seek(note.atMs)} title="Nghe lại đoạn này" type="button">{formatAt(note.atMs)}</button>
              <span className={`nt-tag nt-tag--${note.category.toLowerCase()}`}>{categoryLabel(note.category)}</span>
              <span className="eg-notes__text">{note.note}{note.suggestion ? <> → <strong>{note.suggestion}</strong></> : null}</span>
              <button aria-label={`Xóa ghi chú lúc ${formatAt(note.atMs)}`} className="adm-btn adm-btn--small" onClick={() => onRemoveNote(note)} type="button">
                <Trash2 aria-hidden="true" size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <label className="eg-field">
        <span>Nhận xét câu này</span>
        <textarea
          className="adm-textarea"
          maxLength={NOTE_LIMITS.comment}
          onChange={(event) => onQuestion({ comment: event.target.value })}
          placeholder="Câu này trả lời tốt ở đâu, thiếu ở đâu?"
          rows={2}
          value={question.comment} />
      </label>
      <div className="eg-field">
        <span>Bạn có thể nói thế này</span>
        <ModelAnswerRecorder jobId={jobId} onChange={(key) => onQuestion({ modelAnswerAudio: key })} value={question.modelAnswerAudio} />
      </div>
    </li>
  )
}
