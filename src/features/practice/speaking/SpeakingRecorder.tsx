import { useEffect, useState, type ReactNode } from 'react'
import { LoaderCircle, Mic, Play, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AudioVisualizer } from '../components/AudioVisualizer'
import { useAudioRecorder } from '../hooks/useAudioRecorder'
import { formatDuration } from '../lib/time'
import type { SavedRecording } from './speakingSession'

/** A recording without a countdown can be stopped only after this long, so a stray tap does not leave an empty answer. */
export const MIN_ANSWER_SECONDS = 3

/** Seconds counted down (3-2-1) between pressing the microphone and the recording starting. */
const START_COUNTDOWN_SECONDS = 3
/** The clock turns red when this few seconds of the answer are left. */
const LOW_TIME_SECONDS = 10

/**
 * The recorder of one question; a new question mounts a new recorder, so a recording never carries over. Without
 * `answerSeconds` a question has no time limit: the clock counts up, and only the part's own time (`locked` once it is
 * over) can end an answer. With it, pressing the microphone counts 3-2-1, then the clock runs down from `answerSeconds`;
 * at zero the recording stops by itself and the learner is told to move on.
 * `onStart` runs when the microphone is pressed, so the examiner's voice can be silenced and not recorded. A recording made
 * earlier for the question (`saved`) is shown ready to play, and each new one goes to `onSaved`.
 */
export function SpeakingRecorder({ saved, onSaved, onStart, locked = false, answerSeconds, timeUpNext = 'hãy bấm “Câu sau” để tiếp tục.', meta }: {
  /** A note on the question (its length, say), shown in the card's top line beside the state. */
  meta?: ReactNode
  /** What the learner is told to do next when the time of the answer ran out. */
  timeUpNext?: string
  saved?: SavedRecording | null
  onSaved?: (recording: SavedRecording) => void
  onStart?: () => void
  /** The part's time is over: a recording in progress is stopped and no new one can start. */
  locked?: boolean
  /** How long the learner may speak on this question; omitted when the question has no limit. */
  answerSeconds?: number
}) {
  const [recordingId] = useState(() => crypto.randomUUID())
  const recorder = useAudioRecorder({ saved, onSaved })
  const [countdown, setCountdown] = useState<number | null>(null)
  const isCounting = countdown !== null && !locked
  const isRecording = recorder.status === 'recording'
  const isBusy = recorder.status === 'requesting' || recorder.status === 'processing'
  const { stopRecording, startRecording } = recorder
  const limited = answerSeconds !== undefined
  // The 3-2-1 before recording already guards against a stray tap, so a limited answer can be stopped at once.
  const waitSeconds = isRecording && !locked && !limited ? Math.max(0, MIN_ANSWER_SECONDS - recorder.elapsedSeconds) : 0
  // From the moment the microphone is asked for, so the clock reads the full time instead of 00:00 and then jumping.
  const isLive = isRecording || recorder.status === 'requesting'
  const remaining = limited ? Math.max(0, answerSeconds - recorder.elapsedSeconds) : 0
  const timeUp = limited && recorder.status === 'recorded' && recorder.elapsedSeconds >= answerSeconds

  useEffect(() => {
    if (locked && isRecording) void stopRecording()
  }, [locked, isRecording, stopRecording])

  // A part whose time ran out during the countdown never starts the recording.
  useEffect(() => {
    if (countdown === null || locked) return
    const tick = window.setTimeout(() => {
      if (countdown > 1) {
        setCountdown(countdown - 1)
      } else {
        setCountdown(null)
        void startRecording()
      }
    }, 1000)
    return () => window.clearTimeout(tick)
  }, [countdown, locked, startRecording])

  useEffect(() => {
    if (limited && isRecording && remaining === 0) void stopRecording()
  }, [limited, isRecording, remaining, stopRecording])

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('study-recording', { detail: { id: recordingId, active: isRecording } }))
    return () => { window.dispatchEvent(new CustomEvent('study-recording', { detail: { id: recordingId, active: false } })) }
  }, [recordingId, isRecording])

  const heading = isCounting ? 'Get ready' : isRecording ? 'Microphone is live' : recorder.status === 'recorded' ? 'Your recording is ready' : 'Ready when you are'
  const state = isCounting ? 'Chuẩn bị' : isRecording ? 'Đang ghi' : isBusy ? 'Đang xử lý' : recorder.status === 'recorded' ? 'Đã ghi xong' : 'Sẵn sàng'
  const hint = isCounting ? 'Sắp bắt đầu ghi âm…'
    : recorder.status === 'requesting' ? 'Đang xin quyền dùng micro…'
      : recorder.status === 'processing' ? 'Đang lưu bản ghi…'
        : isRecording ? 'Bấm nút để dừng khi trả lời xong'
          : locked ? 'Đã hết thời gian của phần này'
            : recorder.status === 'recorded' ? 'Nghe lại, hoặc bấm nút để ghi lại'
              : 'Bấm vào micro để bắt đầu ghi âm'
  const orbLabel = isRecording ? 'Stop' : recorder.status === 'recorded' ? 'Record again' : 'Start Recording'
  const clock = isCounting ? String(countdown) : limited && isLive ? formatDuration(remaining) : formatDuration(recorder.elapsedSeconds)
  const clockLabel = isCounting ? 'Chuẩn bị ghi âm' : limited && isLive ? 'Thời gian còn lại' : 'Speaking time'
  const timerClass = `sr-timer${isCounting ? ' is-counting' : ''}${limited && isRecording && remaining <= LOW_TIME_SECONDS ? ' is-low' : ''}`

  return (
    <section className={`sr-card${isRecording ? ' is-recording' : ''}`} aria-labelledby="recording-heading">
      <div className="sr-top">
        <p className="sr-eyebrow">RECORDING STUDIO</p>
        {meta}
        <span className="sr-state">{state}</span>
      </div>

      <AudioVisualizer levels={recorder.levels} isActive={isRecording} />

      <div className={timerClass} role="timer" aria-label={`${clockLabel} ${clock}`}>
        <strong className="sr-time">{clock}</strong>
        <span className="sr-time-label">{clockLabel}</span>
      </div>

      {timeUp && (
        <p className="sr-timeup" role="alert">
          Đã hết {answerSeconds} giây cho câu này. Bản ghi của bạn được giữ lại, {timeUpNext}
        </p>
      )}

      <div className="sr-control">
        {waitSeconds > 0 && (
          <p className="sr-wait" role="status">Vui lòng đợi <strong>{waitSeconds}</strong> giây để hoàn thành</p>
        )}
        <button
          type="button"
          className="sr-orb"
          aria-label={orbLabel}
          disabled={isBusy || isCounting || waitSeconds > 0 || (locked && !isRecording)}
          onClick={() => {
            if (isRecording) {
              void stopRecording()
              return
            }
            onStart?.()
            if (limited) setCountdown(START_COUNTDOWN_SECONDS)
            else void startRecording()
          }}
        >
          {isBusy ? <LoaderCircle className="animate-spin" aria-hidden="true" size={30} /> : isRecording ? <Square aria-hidden="true" size={26} fill="currentColor" /> : <Mic aria-hidden="true" size={32} />}
        </button>
        <h2 id="recording-heading" className="sr-heading">{heading}</h2>
        <p className="sr-hint">{hint}</p>
      </div>

      {/* Choosing here, not in the browser settings, is what lets a learner leave a virtual or muted microphone. */}
      {recorder.inputs.length > 1 && (
        <label className={`sr-mic${recorder.silent ? ' is-warn' : ''}`}>
          <span>Micro</span>
          <select
            aria-label="Micro"
            disabled={isRecording || isBusy}
            onChange={(event) => recorder.selectInput(event.target.value)}
            value={recorder.inputId}
          >
            {recorder.inputs.map((input) => <option key={input.id} value={input.id} title={input.detail}>{input.label}</option>)}
          </select>
        </label>
      )}

      {/* While it plays the same button stops it, so playback can never leave the learner without a way out. */}
      <Button type="button" variant="outline" className="sr-playback" disabled={!recorder.recordingUrl} onClick={() => { if (recorder.isPlayingBack) recorder.stopPlayback(); else void recorder.playRecording() }}>
        {recorder.isPlayingBack ? <Square aria-hidden="true" fill="currentColor" /> : <Play aria-hidden="true" />}
        {recorder.isPlayingBack ? 'Dừng phát' : 'Playback'}
      </Button>

      {recorder.silent && (
        <p role="alert" className="sr-error">
          Không thu được tiếng nói trong bản ghi này nên nghe lại sẽ im lặng.
          {recorder.inputName ? ` Micro trình duyệt đang dùng: ${recorder.inputName}.` : ''}
          {recorder.inputs.length > 1 ? ' Hãy chọn micro khác ở ô “Micro” phía trên' : ' Hãy kiểm tra micro'}
          {' '}(và bỏ tắt tiếng micro đó trong Cài đặt âm thanh của máy), rồi bấm ghi lại.
        </p>
      )}
      {recorder.errorMessage && <p role="alert" className="sr-error">{recorder.errorMessage}</p>}
      <p className="sr-note">Bản ghi chỉ ở trong trình duyệt hiện tại và chưa được gửi cho Examiner.</p>
    </section>
  )
}
