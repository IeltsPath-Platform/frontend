import { Headphones, Lightbulb } from 'lucide-react'
import { formatDuration } from '../lib/time'
import { NoteTrack } from './NoteTrack'
import { categoryLabel, formatAt } from './speakingNotes'
import type { SpeakingDetail, SpeakingNote } from './speakingNotes'
import { getModelAnswerUrl, getSpeakingRecordingUrl } from './speakingPracticeApi'
import type { SpeakingSubmission } from './speakingPracticeApi'
import { useSignedAudio } from './useSignedAudio'
import './note-track.css'
import './speaking-examiner-result.css'

/**
 * One answer of the learner: the question, a player (asked for when they press "Nghe lại"), the teacher's notes pinned to moments of
 * the recording (a dot each on the line under the player, and a list; pressing one plays from there), the teacher's comment on this
 * question and the teacher's own recording of a better way to say it.
 */
function ModelAnswer({ fetchUrl }: { fetchUrl: () => Promise<string> }) {
  const { bindAudio, url, loading, error, load, fail } = useSignedAudio(fetchUrl)
  return (
    <div className="sx-model">
      <span><Lightbulb aria-hidden="true" size={15} />Bạn có thể nói thế này</span>
      {url ? (
        <audio aria-label="Giáo viên nói mẫu" autoPlay controls onError={fail} ref={bindAudio} src={url} />
      ) : (
        <button className="sx-btn" disabled={loading} onClick={() => void load()} type="button">
          <Headphones aria-hidden="true" size={16} />{loading ? 'Đang tải…' : 'Nghe giáo viên nói mẫu'}
        </button>
      )}
      {error ? <p className="sx-answer__error" role="alert">{error}</p> : null}
    </div>
  )
}

/**
 * One recorded answer beside the teacher's notes on it. Where the audio comes from is the caller's: a practice submission or a
 * test the learner took. `fetchModelAnswerUrl` is given only when the teacher recorded a model answer for this question.
 */
export function RecordingAnswer({ label, question, durationMs, notes, comment, fetchRecordingUrl, fetchModelAnswerUrl }: {
  label: string
  question: string | null | undefined
  durationMs: number | null | undefined
  notes: readonly SpeakingNote[]
  comment: string | null | undefined
  fetchRecordingUrl: () => Promise<string>
  fetchModelAnswerUrl?: () => Promise<string>
}) {
  const { bindAudio, url, loading, error, load, seek, onReady, fail } = useSignedAudio(fetchRecordingUrl)
  const sorted = [...notes].sort((a, b) => a.atMs - b.atMs)

  return (
    <li className="sx-answer">
      <div className="sx-answer__text">
        <span className="sx-answer__tag">{label}</span>
        <p>{question || 'Câu hỏi của bài nói'}</p>
      </div>
      <div className="sx-answer__play">
        {url ? (
          <audio aria-label={`Bản ghi ${label}`} autoPlay controls onError={fail} onLoadedMetadata={onReady} ref={bindAudio} src={url} />
        ) : (
          <button className="sx-btn" disabled={loading} onClick={() => void load()} type="button">
            <Headphones aria-hidden="true" size={16} />{loading ? 'Đang tải…' : 'Nghe lại'}
            {durationMs ? <small>{formatDuration(durationMs / 1000)}</small> : null}
          </button>
        )}
        {error ? <p className="sx-answer__error" role="alert">{error}</p> : null}
      </div>

      {sorted.length > 0 ? (
        <div className="sx-answer__notes">
          <NoteTrack durationMs={durationMs ?? 0} notes={sorted} onSeek={seek} />
          <ul className="sx-notes">
            {sorted.map((note, index) => (
              <li key={`${note.atMs}-${index}`}>
                <button className="sx-notes__at" onClick={() => seek(note.atMs)} title="Nghe lại đoạn này" type="button">{formatAt(note.atMs)}</button>
                <span className={`nt-tag nt-tag--${note.category.toLowerCase()}`}>{categoryLabel(note.category)}</span>
                <p>{note.note}{note.suggestion ? <> <b>→ {note.suggestion}</b></> : null}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {comment ? <p className="sx-answer__comment"><b>Nhận xét:</b> {comment}</p> : null}
      {fetchModelAnswerUrl ? <ModelAnswer fetchUrl={fetchModelAnswerUrl} /> : null}
    </li>
  )
}

/** The learner's own recordings of the answers they sent, to listen again next to the teacher's notes on them. */
export function MyRecordings({ submission, detail, hint }: { submission: SpeakingSubmission; detail?: SpeakingDetail | null; hint?: string }) {
  const stored = submission.recordings.map((recording, index) => ({ recording, index })).filter((item) => item.recording.uploaded)
  if (stored.length === 0) return null
  return (
    <section className="sx-card" aria-label="Bài nói của bạn">
      <h3>Bài nói của bạn</h3>
      <p className="sx-note">
        {hint ?? (detail?.notes?.length
          ? 'Các chấm màu trên thanh bản ghi là chỗ giáo viên góp ý: bấm vào để nghe lại đúng đoạn đó.'
          : 'Nghe lại từng câu để đối chiếu với nhận xét của giáo viên. Bản ghi được lưu trong thời gian có hạn.')}
      </p>
      <ol className="sx-answers">
        {stored.map(({ recording, index }) => {
          const question = detail?.questions?.find((item) => item.recordingIndex === index)
          return (
            <RecordingAnswer
              comment={question?.comment}
              durationMs={recording.durationMs}
              fetchModelAnswerUrl={question?.modelAnswerAudio ? async () => (await getModelAnswerUrl(submission.id, index)).url : undefined}
              fetchRecordingUrl={async () => (await getSpeakingRecordingUrl(submission.id, recording.questionVersionId)).url}
              key={recording.questionVersionId}
              label={`Part ${recording.partNo} · Câu ${recording.questionNo}`}
              notes={(detail?.notes ?? []).filter((note) => note.recordingIndex === index)}
              question={recording.question} />
          )
        })}
      </ol>
    </section>
  )
}
