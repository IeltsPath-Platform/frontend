import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ArrowRight, Check, Mic, RotateCcw, SkipForward, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { learningApi, toApiError } from '../api'
import { reportApiError } from '../lib/reviewGate'
import { PlacementExamShell, type SectionRunnerProps } from './PlacementExamShell'
import { partLabel } from './placementGroups'
import type { TestSection } from '../lib/attemptSnapshot'
import { questionItems, readSpokenSeconds, spokenAnswer } from './placementSkills'
import { uploadSpeakingRecording } from './speakingRecordingApi'
import { shortHash } from './shortHash'
import { readSpeakingUploads, rememberSpeakingTake, rememberSpeakingUpload } from './speakingTakes'
import { useMicRecorder } from './useMicRecorder'

const MIC_TEST_SECONDS = 20
const COUNTDOWN_MS = 3000
const PREPARE_SECONDS = 60
/** Used only when the server sends no length for a question: a long turn (the part with preparation) or any other. */
const LONG_TURN_SECONDS = 120
const ANSWER_SECONDS = 60
const ENDING_SECONDS = 10

type Phase =
  | { kind: 'guide' }
  | { kind: 'mic' }
  /** The opening screen of a part, {@code index} being the first question to ask in it. */
  | { kind: 'part'; index: number }
  | { kind: 'prepare'; index: number }
  | { kind: 'question'; index: number; stage: 'countdown' | 'recording' }
  | { kind: 'review' }

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`

/** Part 2 of the test is the long turn: the speaker gets time to prepare, as the exam's own instructions promise. */
const needsPreparation = (section: TestSection) =>
  section.snapshot?.partNo === 2 || /to prepare/i.test(section.snapshot?.instructions ?? '')

/**
 * Speaking: guidance, a microphone check, then the parts one by one. Each part opens on its own screen, the long turn
 * gives a minute to prepare, and every question records on its own for at most as long as the exam allows. The learner
 * listens back to every take before handing the section in.
 */
export function SpeakingSectionRunner(props: SectionRunnerProps) {
  const { attemptId, group, answers, setAnswer, saveAnswer, onOpenPart, onExit, onComplete, completedSectionIds } = props
  // The parts are taken as one run of questions; each item remembers which part it belongs to.
  const parts = group.sections.map((section, index) => ({ section, label: partLabel(section, index), items: questionItems(section) }))
  const items = parts.flatMap((part) => part.items)
  const partOf = (itemId: string) => parts.find((part) => part.items.some((item) => item.id === itemId)) ?? parts[0]
  const isLocked = (itemId: string) => completedSectionIds?.has(partOf(itemId).section.id) ?? false
  const recorder = useMicRecorder()
  const [phase, setPhase] = useState<Phase>({ kind: 'guide' })
  const [prepareLeft, setPrepareLeft] = useState(PREPARE_SECONDS)
  const answerLimit = (item: (typeof items)[number]) =>
    item.answerSeconds ?? (needsPreparation(partOf(item.id).section) ? LONG_TURN_SECONDS : ANSWER_SECONDS)
  const [error, setError] = useState<string | null>(null)
  const [finishing, setFinishing] = useState(false)
  // Playback URLs and blobs stay in memory for this visit so failed uploads can be retried without another recording.
  const [takes, setTakes] = useState<Record<string, string>>({})
  const takeUrls = useRef<string[]>([])
  // Takes are kept on the server as soon as they are recorded; their references survive a reload of the page.
  const [storedUploads] = useState(() => readSpeakingUploads(attemptId))
  const recordings = useRef<Record<string, Blob>>({})
  const uploadedReferences = useRef<Record<string, string>>({ ...storedUploads })
  const uploads = useRef<Record<string, Promise<string>>>({})
  // Lengths whose save failed; they are saved again before the section is handed in.
  const unsavedLengths = useRef<Record<string, string>>({})

  useEffect(() => () => { takeUrls.current.forEach((url) => URL.revokeObjectURL(url)) }, [])

  // A part's clock starts when its first question comes up, preparation included.
  const openPart = useEffectEvent(onOpenPart)
  const activeItemId = phase.kind === 'question' || phase.kind === 'prepare' ? items[phase.index]?.id : undefined
  const activeSectionId = activeItemId ? partOf(activeItemId).section.id : undefined
  useEffect(() => {
    if (activeSectionId) openPart(activeSectionId)
  }, [activeSectionId])

  function keepTake(itemId: string, recording: Blob) {
    const url = URL.createObjectURL(recording)
    takeUrls.current.push(url)
    recordings.current[itemId] = recording
    delete uploadedReferences.current[itemId]
    rememberSpeakingUpload(attemptId, itemId, null)
    // Each take is sent as soon as it is recorded, so a reload does not lose it, and when the time of a mock exam runs
    // out only the submissions are left to send, which fits the short grace the server allows.
    // A failed upload is retried when the section is handed in.
    const upload = uploadSpeakingRecording(recording).then((uploaded) => uploaded.mediaReference)
    uploads.current[itemId] = upload
    upload.then((reference) => {
      if (uploads.current[itemId] !== upload) return
      uploadedReferences.current[itemId] = reference
      rememberSpeakingUpload(attemptId, itemId, reference)
    }).catch(() => undefined)
    setTakes((previous) => ({ ...previous, [itemId]: url }))
  }
  // Recorded lengths live in the answer map, so a resumed section knows which questions are done.
  const isRecorded = (itemId: string) => readSpokenSeconds(answers[itemId]) > 0
  const openIndex = items.findIndex((item) => !isLocked(item.id) && !isRecorded(item.id))
  const firstOpen = openIndex >= 0 ? openIndex : Math.max(0, items.findIndex((item) => !isLocked(item.id)))

  /** Asks one question, after its preparation time when it has one. */
  function ask(index: number) {
    const item = items[index]
    if (item && needsPreparation(partOf(item.id).section)) {
      setPrepareLeft(PREPARE_SECONDS)
      setPhase({ kind: 'prepare', index })
      return
    }
    setPhase({ kind: 'question', index, stage: 'countdown' })
  }

  /** After a question: the next one of the same part, the opening of the next part, or the review. */
  function moveOn(index: number) {
    const next = items.find((item, position) => position > index && !isLocked(item.id))
    const nextIndex = next ? items.indexOf(next) : -1
    if (!next) setPhase({ kind: 'review' })
    else if (partOf(next.id) !== partOf(items[index]!.id)) setPhase({ kind: 'part', index: nextIndex })
    else setPhase({ kind: 'question', index: nextIndex, stage: 'countdown' })
  }

  /** Each recording's length is saved as the item's response, so a resumed section knows what was recorded. */
  async function record(itemId: string, length: number): Promise<boolean> {
    const value = spokenAnswer(length)
    setAnswer(itemId, value)
    const saved = await saveAnswer(itemId, value)
    if (saved) delete unsavedLengths.current[itemId]
    else unsavedLengths.current[itemId] = value
    if (!saved) setError('Chưa lưu được bản ghi. Kiểm tra kết nối rồi ghi lại câu này.')
    return saved
  }

  /**
   * Sends a submission for every recorded question and hands the section in. Skipping is best effort: a take that cannot
   * be saved or sent is left out so the section can always be handed in, e.g. when the microphone is not usable.
   */
  async function finish(skipping = false) {
    setFinishing(true)
    setError(null)
    // Takes still on their way up finish first; any that failed are uploaded again below.
    await Promise.allSettled(Object.values(uploads.current))
    // A length that could not be saved while recording is saved again, as the other skills do before handing in.
    const pending = Object.entries(unsavedLengths.current).filter(([itemId]) => !isLocked(itemId))
    const lengthsSaved = await Promise.all(pending.map(async ([itemId, value]) => {
      const saved = await saveAnswer(itemId, value)
      if (saved) delete unsavedLengths.current[itemId]
      return saved
    }))
    if (!skipping && lengthsSaved.includes(false)) {
      setError('Chưa lưu được bản ghi. Kiểm tra kết nối rồi nộp lại.')
      setFinishing(false)
      return
    }
    try {
      for (const item of items) {
        // A take that is gone from this device (blob lost after a reload) counts as unanswered; what exists is sent.
        if (!isRecorded(item.id) || isLocked(item.id)) continue
        try {
          let mediaReference = uploadedReferences.current[item.id]
          if (!mediaReference) {
            const recording = recordings.current[item.id]
            if (!recording) continue
            mediaReference = (await uploadSpeakingRecording(recording)).mediaReference
            uploadedReferences.current[item.id] = mediaReference
            rememberSpeakingUpload(attemptId, item.id, mediaReference)
          }
          const submission = await learningApi.submitLearnerSubmission({
            attemptItemId: item.id,
            promptSnapshot: JSON.stringify({ stem: item.question?.prompt ?? '' }),
            skill: 'SPEAKING',
            audioReference: mediaReference,
            // Each take has its own key, so a take recorded again after a partial hand-in is not mistaken for the old one.
            submissionKey: `placement-speaking-${attemptId}-${item.id}-${shortHash(mediaReference)}`,
          })
          rememberSpeakingTake(attemptId, item.id, submission.id)
        } catch (reason) {
          if (!skipping) throw reason
        }
      }
      await onComplete()
    } catch (reason) {
      const apiError = toApiError(reason)
      reportApiError(apiError)
      setError(`${apiError.message.replace(/[.!?]?$/, '.')} Hãy nộp lại.`)
      setFinishing(false)
    }
  }

  // The time of a mock exam skill ran out: send the takes recorded so far and hand in, without the review step.
  const handInOnTimeUp = useEffectEvent(() => { if (!finishing) void finish() })
  useEffect(() => {
    if (!props.timeUp) return
    const timer = window.setTimeout(handInOnTimeUp, 0)
    return () => window.clearTimeout(timer)
  }, [props.timeUp])

  // Each question starts recording by itself once its countdown ends.
  useEffect(() => {
    if (phase.kind !== 'question' || phase.stage !== 'countdown') return
    const item = items[phase.index]
    if (!item) return
    const timer = window.setTimeout(() => {
      void recorder.start(answerLimit(item), (length, recording) => {
        keepTake(item.id, recording)
        void record(item.id, length)
        // The last answer leads to the review, not straight to the hand-in.
        moveOn(phase.index)
      }).then((started) => {
        if (started) setPhase({ kind: 'question', index: phase.index, stage: 'recording' })
      })
    }, COUNTDOWN_MS)
    return () => window.clearTimeout(timer)
    // The recorder and handlers are stable enough per phase; re-running on them would restart the countdown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  // The preparation time runs down on its own, then the answer starts.
  useEffect(() => {
    if (phase.kind !== 'prepare') return
    const started = Date.now()
    const timer = window.setInterval(() => {
      const left = PREPARE_SECONDS - Math.floor((Date.now() - started) / 1000)
      if (left <= 0) setPhase({ kind: 'question', index: phase.index, stage: 'countdown' })
      else setPrepareLeft(left)
    }, 250)
    return () => window.clearInterval(timer)
  }, [phase])

  const current = phase.kind === 'question' || phase.kind === 'prepare' ? items[phase.index] : undefined
  const opening = phase.kind === 'part' ? items[phase.index] : undefined
  const shownPart = partOf((current ?? opening ?? items[firstOpen])?.id ?? '')
  const nextInOtherPart = phase.kind === 'question' && items[phase.index + 1]
    ? partOf(items[phase.index + 1]!.id) !== shownPart
    : false

  const footer = (
    <>
      <nav className="pl-qnav" aria-label="Tiến độ phần Speaking">
        <span className="pl-qnav__chip" data-answered={phase.kind !== 'guide'}>Mở đầu</span>
        {parts.map((part) => (
          <div className="pl-qnav__part" key={part.section.id}>
            <span className="pl-qnav__label">{part.label}</span>
            <div className="pl-qnav__numbers">
              {part.items.map((item) => (
                <span aria-current={current?.id === item.id ? 'true' : undefined} className="pl-qnav__num"
                  data-answered={isRecorded(item.id)} key={item.id}>
                  {item.question?.number}
                </span>
              ))}
            </div>
          </div>
        ))}
      </nav>
      {recorder.state === 'unavailable' ? (
        <div className="pl-exam__actions">
          <Button className="pl-btn pl-btn--accent" disabled={finishing} onClick={() => void finish(true)} type="button">
            <SkipForward aria-hidden="true" />
            Bỏ qua phần Speaking
          </Button>
        </div>
      ) : null}
      {finishing ? <p className="pl-exam__notice" role="status">Đang nộp phần Speaking…</p> : null}
      {error ? (
        <div className="pl-exam__actions">
          <p className="pl-exam__notice lp-error" role="alert">{error}</p>
        </div>
      ) : null}
    </>
  )

  return (
    <PlacementExamShell footer={footer} group={group} instructions={shownPart.section.snapshot?.instructions} partLabel={shownPart.label}
      onExit={() => { recorder.reset(); onExit() }}>
      <div className="pl-speaking">
        {recorder.state === 'unavailable' ? (
          <p className="pl-speaking__warn" role="alert">
            Không dùng được micro trên thiết bị này hoặc bạn chưa cho phép truy cập. Hãy cấp quyền micro cho trang rồi mở lại phần này, hoặc bỏ qua phần Speaking.
          </p>
        ) : null}

        {phase.kind === 'guide' ? (
          <section className="pl-speaking__card" aria-labelledby="pl-speaking-guide">
            <h2 id="pl-speaking-guide">Hướng dẫn chung</h2>
            <p>Để việc làm bài diễn ra thuận lợi, bạn hãy chú ý những điểm sau:</p>
            <ul className="pl-speaking__tips">
              <li><strong>Kiểm tra loa/tai nghe và micro đã kết nối.</strong> Bạn sẽ được nói thử trước khi vào câu hỏi.</li>
              <li><strong>Làm bài ở nơi yên tĩnh.</strong> Nói gần micro để bản ghi rõ ràng.</li>
              <li><strong>Mỗi câu có thời gian nói tối đa riêng.</strong> Ghi âm tự bắt đầu sau khi hiện câu hỏi và tự dừng khi hết giờ; nói xong sớm hãy bấm dừng. Part 2 có 1 phút chuẩn bị.</li>
            </ul>
            <p className="lp-hint">Nếu hệ thống không chấm tự động được, giáo viên IELTSPath sẽ nghe bản ghi của bạn để chấm.</p>
            <Button className="pl-btn pl-btn--accent" onClick={() => setPhase({ kind: 'mic' })} type="button">Tiếp tục<ArrowRight aria-hidden="true" /></Button>
          </section>
        ) : null}

        {phase.kind === 'mic' ? (
          <section className="pl-speaking__card" aria-labelledby="pl-speaking-mic">
            <h2 id="pl-speaking-mic">Kiểm tra micro</h2>
            <ul className="pl-speaking__tips">
              <li>Bạn có {MIC_TEST_SECONDS} giây để nói thử.</li>
              <li>Trình duyệt sẽ hỏi quyền dùng micro; hãy bấm cho phép.</li>
              <li>Nghe lại bản ghi để chắc chắn giọng của bạn rõ ràng.</li>
            </ul>
            {recorder.state === 'recording' ? (
              <div className="pl-speaking__rec" role="status">
                <span className="pl-rec-dot" aria-hidden="true" />Đang ghi {clock(recorder.seconds)} / {clock(MIC_TEST_SECONDS)}
                <Button className="pl-btn" onClick={recorder.stop} type="button" variant="outline"><Square aria-hidden="true" />Dừng</Button>
              </div>
            ) : null}
            {recorder.state === 'recorded' && recorder.audioUrl ? (
              <audio className="pl-speaking__playback" controls src={recorder.audioUrl}>Trình duyệt không phát được bản ghi.</audio>
            ) : null}
            <div className="pl-speaking__actions">
              {recorder.state === 'recorded' ? (
                <>
                  <Button className="pl-btn" onClick={() => { recorder.reset(); void recorder.start(MIC_TEST_SECONDS) }} type="button" variant="outline">
                    <RotateCcw aria-hidden="true" />Thử lại
                  </Button>
                  <Button className="pl-btn pl-btn--accent" onClick={() => { recorder.reset(); setPhase({ kind: 'part', index: firstOpen }) }} type="button">
                    Bắt đầu phần thi<ArrowRight aria-hidden="true" />
                  </Button>
                </>
              ) : recorder.state !== 'recording' ? (
                <Button className="pl-btn pl-btn--accent" disabled={recorder.state === 'unavailable'} onClick={() => void recorder.start(MIC_TEST_SECONDS)} type="button">
                  <Mic aria-hidden="true" />Kiểm tra micro
                </Button>
              ) : null}
              {recorder.state !== 'recording' ? (
                <button className="pl-link" onClick={() => { recorder.reset(); setPhase({ kind: 'part', index: firstOpen }) }} type="button">
                  <SkipForward aria-hidden="true" size={16} />Bỏ qua
                </button>
              ) : null}
            </div>
          </section>
        ) : null}

        {phase.kind === 'review' ? (
          <section className="pl-speaking__card" aria-labelledby="pl-speaking-review">
            <h2 id="pl-speaking-review">Nghe lại bài nói của bạn</h2>
            <p>Hãy nghe lại các câu trả lời trước khi nộp. Sau khi nộp, phần Speaking không mở lại được.</p>
            <ol className="pl-speaking__takes">
              {items.map((item, index) => (
                <li className="pl-speaking__take" key={item.id}>
                  <p className="pl-speaking__take-prompt">Câu {item.question?.number ?? index + 1}. {item.question?.prompt}</p>
                  {takes[item.id] ? (
                    <audio className="pl-speaking__playback" controls src={takes[item.id]}>Trình duyệt không phát được bản ghi.</audio>
                  ) : (
                    <p className="lp-hint">
                      {!isRecorded(item.id) ? 'Bạn chưa ghi âm câu này.'
                        : storedUploads[item.id] ? 'Bản ghi đã lưu, không phát lại được ở đây nhưng vẫn được nộp.'
                          : 'Bản ghi của lần làm trước không còn trên thiết bị nên sẽ không được nộp.'}
                    </p>
                  )}
                </li>
              ))}
            </ol>
            <Button className="pl-btn pl-btn--accent" disabled={finishing} onClick={() => void finish()} type="button">
              <Check aria-hidden="true" />Nộp phần Speaking
            </Button>
          </section>
        ) : null}

        {phase.kind === 'part' && opening ? (
          <section className="pl-speaking__card" aria-labelledby="pl-speaking-part">
            <h2 id="pl-speaking-part">{shownPart.label}</h2>
            {shownPart.section.snapshot?.instructions ? <p>{shownPart.section.snapshot.instructions}</p> : null}
            <p className="lp-hint">
              {shownPart.items.length} câu · mỗi câu nói tối đa {clock(answerLimit(opening))}
              {needsPreparation(shownPart.section) ? ' · có 1 phút chuẩn bị' : ''}
            </p>
            <Button className="pl-btn pl-btn--accent" onClick={() => ask(phase.index)} type="button">Bắt đầu<ArrowRight aria-hidden="true" /></Button>
          </section>
        ) : null}

        {phase.kind === 'prepare' && current ? (
          <section className="pl-speaking__stage" aria-labelledby="pl-speaking-prepare">
            <p className="pl-speaking__count">{shownPart.label} · Chuẩn bị</p>
            <h2 className="pl-speaking__question" id="pl-speaking-prepare">{current.question?.prompt}</h2>
            <div className="pl-speaking__rec" role="timer">Còn {clock(prepareLeft)} để chuẩn bị</div>
            <Button className="pl-btn pl-btn--accent" onClick={() => setPhase({ kind: 'question', index: phase.index, stage: 'countdown' })} type="button">
              Tôi sẵn sàng, bắt đầu nói<ArrowRight aria-hidden="true" />
            </Button>
          </section>
        ) : null}

        {phase.kind === 'question' && current ? (
          <section className="pl-speaking__stage" aria-live="polite" aria-labelledby="pl-speaking-question">
            <p className="pl-speaking__count">{shownPart.label} · Câu {phase.index + 1}/{items.length}</p>
            <h2 className="pl-speaking__question" id="pl-speaking-question">{current.question?.prompt}</h2>
            {phase.stage === 'countdown' ? (
              <div className="pl-speaking__countdown">
                <p>Ghi âm sẽ bắt đầu sau câu hỏi</p>
                <span className="pl-countdown-bar" key={phase.index} style={{ animationDuration: `${COUNTDOWN_MS}ms` }} />
              </div>
            ) : recorder.state !== 'recording' ? (
              <p className="pl-speaking__count" role="status">Đã ghi xong câu này.</p>
            ) : (
              <div className="pl-speaking__rec" data-ending={answerLimit(current) - recorder.seconds <= ENDING_SECONDS} role="status">
                <span className="pl-rec-dot" aria-hidden="true" />Đang ghi âm {clock(recorder.seconds)} / {clock(answerLimit(current))}
                <Button className="pl-btn pl-btn--accent" onClick={recorder.stop} type="button">
                  {phase.index + 1 < items.length ? <ArrowRight aria-hidden="true" /> : <Check aria-hidden="true" />}
                  {phase.index + 1 >= items.length ? 'Dừng & hoàn thành' : nextInOtherPart ? 'Dừng & sang phần tiếp' : 'Dừng & sang câu tiếp'}
                </Button>
              </div>
            )}
          </section>
        ) : null}
      </div>
    </PlacementExamShell>
  )
}
