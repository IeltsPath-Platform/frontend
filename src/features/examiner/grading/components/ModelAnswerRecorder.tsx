import { useCallback, useEffect, useRef, useState } from 'react'
import { Headphones, Mic, RotateCcw, Square, Trash2 } from 'lucide-react'
import { adminErrorMessage } from '@/features/admin/lib/adminErrors'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import { useAudioRecorder } from '@/features/practice/hooks/useAudioRecorder'
import { MAX_MODEL_ANSWER_SECONDS, formatAt } from '@/features/practice/speaking/speakingNotes'
import { useSignedAudio } from '@/features/practice/speaking/useSignedAudio'
import { getModelAnswerUrl, uploadModelAnswer } from '../api/examinerGradingApi'

const clock = (seconds: number) => formatAt(seconds * 1000)

/**
 * The examiner's "a better way to say it" for one question, spoken instead of typed. A take is stored the moment it stops (so a
 * saved draft keeps it) and its key goes into the review; the learner then listens to the examiner rather than reads. A take
 * stops by itself at one minute. After a reload the take is played from a signed address, since the browser no longer has it.
 */
export function ModelAnswerRecorder({ jobId, value, onChange }: {
  jobId: string
  /** The key of the stored take, or empty when none was recorded. */
  value: string
  onChange: (key: string) => void
}) {
  const [uploading, setUploading] = useState(false)
  const notify = useAdminErrorToast()
  /** The key of the take made on this page: it plays from the browser's own copy, with no round trip. */
  const [madeHere, setMadeHere] = useState('')
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const send = useCallback(async (take: Blob, silent: boolean) => {
    if (silent) { notify('Không nghe thấy tiếng trong bản thu. Hãy kiểm tra micro rồi thu lại.'); return }
    setUploading(true)
    try {
      const key = await uploadModelAnswer(jobId, take)
      if (!alive.current) return
      setMadeHere(key)
      onChange(key)
    } catch (reason) {
      if (alive.current) notify(adminErrorMessage(reason))
    } finally {
      if (alive.current) setUploading(false)
    }
  }, [jobId, onChange, notify])

  const recorder = useAudioRecorder({ onSaved: (saved) => { void send(saved.blob, saved.silent) } })
  const { status, elapsedSeconds, stopRecording, startRecording, recordingUrl, errorMessage } = recorder
  useEffect(() => {
    if (status === 'recording' && elapsedSeconds >= MAX_MODEL_ANSWER_SECONDS) stopRecording()
  }, [status, elapsedSeconds, stopRecording])

  const fetchUrl = useCallback(async () => (await getModelAnswerUrl(jobId, value)).url, [jobId, value])
  const { bindAudio, url: signedUrl, loading: signedLoading, error: signedError, load: loadSigned, fail: failSigned } = useSignedAudio(fetchUrl)

  // The microphone and the signed address fail on their own, so each failure is announced once it arrives.
  useEffect(() => { if (status === 'error' && errorMessage) notify(errorMessage) }, [status, errorMessage, notify])
  useEffect(() => { if (signedError) notify(signedError) }, [signedError, notify])

  const recording = status === 'recording'
  const busy = status === 'requesting' || status === 'processing' || uploading
  const local = value !== '' && value === madeHere && recordingUrl !== null

  return (
    <div className="eg-model" role="group" aria-label="Giọng mẫu của giám khảo">
      {value ? (
        <div className="eg-model__player">
          {local ? (
            <audio aria-label="Giọng mẫu đã thu" controls src={recordingUrl ?? undefined} />
          ) : signedUrl ? (
            <audio aria-label="Giọng mẫu đã thu" autoPlay controls onError={failSigned} ref={bindAudio} src={signedUrl} />
          ) : (
            <button className="adm-btn" disabled={signedLoading} onClick={() => void loadSigned()} type="button">
              <Headphones aria-hidden="true" size={16} />{signedLoading ? 'Đang tải…' : 'Nghe giọng mẫu'}
            </button>
          )}
        </div>
      ) : null}

      <div className="adm-eg-actions">
        {recording ? (
          <button className="adm-btn adm-btn--destructive" onClick={stopRecording} type="button">
            <Square aria-hidden="true" size={14} />Dừng · {clock(elapsedSeconds)} / {clock(MAX_MODEL_ANSWER_SECONDS)}
          </button>
        ) : (
          <button className="adm-btn adm-btn--primary" disabled={busy} onClick={() => void startRecording()} type="button">
            {value ? <RotateCcw aria-hidden="true" size={16} /> : <Mic aria-hidden="true" size={16} />}
            {uploading ? 'Đang tải lên…' : status === 'requesting' ? 'Đang mở micro…' : value ? 'Thu lại' : 'Thu giọng mẫu'}
          </button>
        )}
        {value && !recording ? (
          <button className="adm-btn" disabled={busy} onClick={() => { setMadeHere(''); onChange('') }} type="button">
            <Trash2 aria-hidden="true" size={16} />Xóa bản thu
          </button>
        ) : null}
      </div>
      {!value && !recording ? <p className="adm-muted">Nói câu trả lời tốt hơn cho câu này, tối đa 1 phút. Học viên sẽ nghe lại bản thu của bạn.</p> : null}
    </div>
  )
}
