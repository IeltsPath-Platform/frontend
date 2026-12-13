import { StudyActivityTracker } from '@/features/study-time/StudyActivityTracker'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, CloudOff, Infinity as InfinityIcon, Loader2, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { countWords } from '@/features/practice/writing/writingText'
import type { AttemptItemResponse, Question } from '~types/learningPath'
import { learningApi, toApiError } from '../api'
import { AudioBlock } from '../components/blocks/AudioBlock'
import { PassageBlock } from '../components/blocks/PassageBlock'
import { QuestionField } from '../components/blocks/QuestionField'
import { UnsupportedBlock } from '../components/blocks/UnsupportedBlock'
import { LearnTrail } from '../components/LearnTrail'
import { topicPagePath } from '../lib/routes'
import { ApiErrorState, PageSkeleton } from '../components/PageState'
import { parseAttemptStructure, type TestItem, type TestSection } from '../lib/attemptSnapshot'
import { reportApiError } from '../lib/reviewGate'
import { useApiResource } from '../lib/useApiResource'
import { useAttemptAnswers, type SaveState } from '../lib/useAttemptAnswers'
import { StatusArt } from '@/components/StatusArt'

const ESSAY_AUTOSAVE_PAUSE_MS = 3_000

/** The snapshot carries no question type: an open question of a Writing section is written as an essay, as in the placement test. */
const isEssay = (section: TestSection, question: Question) =>
  section.snapshot?.skill?.toUpperCase() === 'WRITING' && !question.options?.length

/** Short FNV-1a hash of the essay text: an essay edited after a failed hand-in is sent again instead of reusing the old text. */
function textHash(text: string) {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16)
}

export function TopicTestPage() {
  const { attemptId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const topicId = searchParams.get('topic')
  const courseId = searchParams.get('course')
  // A practice-test milestone of a course: same test screen, but not the course's final test.
  const practice = searchParams.get('practice') === '1'
  // A test can be left and opened again: it starts from the answers the server already holds.
  const resource = useApiResource(`attempt:${attemptId}`, async () => {
    const [structure, responses] = await Promise.all([
      learningApi.getAttemptStructure(attemptId),
      learningApi.listAttemptResponses(attemptId),
    ])
    return { sections: parseAttemptStructure(structure), responses }
  })

  if (resource.status === 'loading') return <PageSkeleton label="Đang tải đề…" variant="article" />
  if (resource.status === 'error' && resource.error) return <ApiErrorState error={resource.error} onRetry={resource.reload} />
  if (!resource.data) return null
  return (
    <TestRunner
      attemptId={attemptId}
      courseId={courseId}
      key={attemptId}
      practice={practice}
      responses={resource.data.responses}
      sections={resource.data.sections}
      topicId={topicId}
    />
  )
}

function TestRunner({
  attemptId,
  sections,
  responses,
  topicId,
  courseId,
  practice,
}: {
  attemptId: string
  sections: TestSection[]
  responses: AttemptItemResponse[]
  topicId: string | null
  courseId: string | null
  practice: boolean
}) {
  const navigate = useNavigate()
  const [active, setActive] = useState(0)
  const { answers, saveStates, saveAnswer, setAnswer, isMounted } = useAttemptAnswers(attemptId, responses)
  const [submitting, setSubmitting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false)

  const answerable = sections.flatMap((section) => section.items).filter((item) => item.question !== null)
  const essays = sections.flatMap((candidate) =>
    candidate.items.filter((item) => item.question !== null && isEssay(candidate, item.question)))
  const answeredCount = answerable.filter((item) => (answers[item.id] ?? '').trim()).length
  const unanswered = answerable.length - answeredCount
  const section = sections[active]
  const backPath = topicId
    ? topicPagePath(topicId)
    : courseId
      ? `/learn/courses/${courseId}`
      : '/learn'
  const resultQuery = topicId
    ? `?topic=${topicId}`
    : courseId
      ? `?course=${courseId}${practice ? '&practice=1' : ''}`
      : ''

  /** A test submitted from another tab or device takes no more answers: its result is shown instead. */
  async function leaveIfSubmitted() {
    try {
      const attempt = await learningApi.getAttempt(attemptId)
      if (attempt.status !== 'SUBMITTED' || !isMounted()) return false
      navigate(`/learn/tests/${attemptId}/result${resultQuery}`, { replace: true })
      return true
    } catch {
      return false
    }
  }

  const checkSubmitted = useEffectEvent(() => { if (document.visibilityState === 'visible') void leaveIfSubmitted() })

  useEffect(() => {
    checkSubmitted()
    const onReturn = () => checkSubmitted()
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('focus', onReturn)
    return () => {
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('focus', onReturn)
    }
  }, [])

  function changeAnswer(item: TestItem, value: string) {
    setAnswer(item.id, value)
    setConfirming(false)
    if (item.question?.options) void saveAnswer(item.id, value)
  }

  async function submit() {
    if (inFlight.current) return
    if (unanswered > 0 && !confirming) {
      setConfirming(true)
      return
    }
    inFlight.current = true
    setSubmitting(true)
    setError(null)
    const fail = (message: string) => {
      if (!isMounted()) return
      setError(message)
      inFlight.current = false
      setSubmitting(false)
    }
    const saved = await Promise.all(answerable.map((item) => saveAnswer(item.id, answers[item.id] ?? '')))
    if (saved.includes(false)) {
      if (await leaveIfSubmitted()) return
      fail('Chưa lưu được một số câu trả lời. Kiểm tra các câu có cảnh báo rồi nộp lại.')
      return
    }
    let essaysSent = false
    try {
      // The AI grades only an essay handed in as a Writing submission; a saved answer alone counts as a blank essay.
      for (const item of essays) {
        const text = (answers[item.id] ?? '').trim()
        if (!text) continue
        essaysSent = true
        await learningApi.submitLearnerSubmission({
          attemptItemId: item.id,
          promptSnapshot: JSON.stringify({ stem: item.question?.prompt ?? '' }),
          skill: 'WRITING',
          textPayload: text,
          submissionKey: `topic-writing-${attemptId}-${item.id}-${textHash(text)}`,
        })
      }
      await learningApi.submitAttempt(attemptId)
      const essayFlag = essaysSent ? `${resultQuery ? '&' : '?'}essay=1` : ''
      navigate(`/learn/tests/${attemptId}/result${resultQuery}${essayFlag}`, { replace: true })
    } catch (reason) {
      const apiError = toApiError(reason)
      if (await leaveIfSubmitted()) return
      reportApiError(apiError)
      fail(`${apiError.message} Hãy thử nộp lại.`)
    }
  }

  if (sections.length === 0 || !section) return <StatusArt compact kind="empty" title="Đề này chưa có câu hỏi." />

  const audio = section.snapshot?.audio
  const passage = section.snapshot?.passage
  const hasPassage = Boolean(passage && (passage.paragraphs.length > 0 || passage.title))
  // A grammar or writing section has nothing to read or listen to: the questions then take the whole width.
  const hasMaterial = Boolean(audio) || hasPassage

  return (
    <article className="lp-page lp-test-page" aria-labelledby="lp-test-title">
      <StudyActivityTracker sourceType="ASSESSMENT" sourceId={attemptId} />
      <LearnTrail
        items={[
          { label: 'Khóa học', to: '/learn' },
          ...(topicId || courseId ? [{ label: courseId ? 'Lộ trình khóa học' : 'Chặng học', to: backPath }] : []),
          { label: practice ? 'Đề luyện theo mốc' : courseId ? 'Thi cuối khóa' : 'Bài kiểm tra chặng' },
        ]}
      />
      <header className="lp-test-head">
        <div>
          <p className="lp-eyebrow">{practice ? 'Đề luyện theo mốc' : courseId ? 'Thi cuối khóa' : 'Bài kiểm tra cuối'}</p>
          <h1 id="lp-test-title">Làm từng phần, câu trả lời được lưu ngay</h1>
        </div>
        <p className="lp-test-head__meta"><InfinityIcon aria-hidden="true" size={18} />Không giới hạn thời gian</p>
      </header>

      <nav className="lp-sections" aria-label="Các phần của đề">
        {sections.map((candidate, index) => {
          const items = candidate.items.filter((item) => item.question !== null)
          const done = items.filter((item) => (answers[item.id] ?? '').trim()).length
          return (
            <button aria-current={index === active ? 'step' : undefined} className="lp-sections__tab" key={candidate.id} onClick={() => setActive(index)} type="button">
              <span>Phần {index + 1}</span>
              <small>{done}/{items.length} câu</small>
            </button>
          )
        })}
      </nav>

      <section className={`lp-split lp-split--test${hasMaterial ? '' : ' lp-split--solo'}`} aria-label={`Phần ${active + 1}`} key={section.id}>
        {hasMaterial ? (
          <div className="lp-split__passage">
            {audio ? <AudioBlock audio={audio} title={section.snapshot?.title ?? ''} /> : null}
            {passage && hasPassage ? <PassageBlock passage={passage} /> : null}
          </div>
        ) : null}
        <div className="lp-split__work">
          <div className="lp-exercise">
            <header className="lp-exercise__head">
              <div>
                <p className="lp-eyebrow">Phần {active + 1}/{sections.length}</p>
                <h2>{section.snapshot?.title ?? 'Câu hỏi'}</h2>
              </div>
            </header>
            {section.snapshot?.instructions ? <p className="lp-exercise__instructions">{section.snapshot.instructions}</p> : null}
            <ol className="lp-questions">
              {section.items.map((item) => (
                <li key={item.id}>
                  {item.question ? (
                    <>
                      {isEssay(section, item.question) ? (
                        <EssayField
                          disabled={submitting}
                          onChange={(value) => changeAnswer(item, value)}
                          onSave={() => void saveAnswer(item.id, answers[item.id] ?? '')}
                          question={item.question}
                          value={answers[item.id] ?? ''}
                        />
                      ) : (
                        <QuestionField
                          disabled={submitting}
                          onBlur={() => void saveAnswer(item.id, answers[item.id] ?? '')}
                          onChange={(value) => changeAnswer(item, value)}
                          question={item.question}
                          value={answers[item.id] ?? ''}
                        />
                      )}
                      <SaveIndicator state={saveStates[item.id]} />
                    </>
                  ) : (
                    <UnsupportedBlock block={{ id: item.id, sortOrder: item.sortOrder, type: 'QUESTION' }} />
                  )}
                </li>
              ))}
            </ol>
            <div className="lp-exercise__actions">
              {active > 0 ? <Button className="lp-btn" onClick={() => setActive(active - 1)} type="button" variant="outline"><ArrowLeft aria-hidden="true" />Phần trước</Button> : null}
              {active < sections.length - 1 ? <Button className="lp-btn" onClick={() => setActive(active + 1)} type="button" variant="outline">Phần tiếp<ArrowRight aria-hidden="true" /></Button> : null}
            </div>
          </div>
        </div>
      </section>

      <footer className="lp-test-bar">
        <p aria-live="polite"><strong>{answeredCount}/{answerable.length}</strong> câu đã trả lời</p>
        {confirming ? <p className="lp-hint" role="status">Còn {unanswered} câu bỏ trống, các câu đó sẽ tính sai. Bấm lần nữa để nộp.</p> : null}
        {error ? <p className="lp-error" role="alert">{error}</p> : null}
        <Button className="lp-btn lp-btn--accent lp-btn--cta" disabled={submitting} onClick={submit} type="button">
          {submitting ? <Loader2 aria-hidden="true" className="lp-spin" /> : <Send aria-hidden="true" />}
          {submitting ? 'Đang nộp…' : confirming ? 'Vẫn nộp bài' : 'Nộp bài'}
        </Button>
      </footer>
    </article>
  )
}

/** An essay of a test: saved when the learner leaves the box or pauses, graded after the test is submitted. */
function EssayField({ question, value, onChange, onSave, disabled }: {
  question: Question
  value: string
  onChange: (value: string) => void
  onSave: () => void
  disabled: boolean
}) {
  const promptId = `${question.id}-prompt`
  const save = useEffectEvent(onSave)

  useEffect(() => {
    if (disabled) return
    const timer = window.setTimeout(() => save(), ESSAY_AUTOSAVE_PAUSE_MS)
    return () => window.clearTimeout(timer)
  }, [value, disabled])

  return (
    <div className="lp-question">
      <p className="lp-question__prompt" id={promptId}>
        <span aria-label={`Câu ${question.number}`} className="lp-question__num">{question.number}</span>
        <span>{question.prompt}</span>
      </p>
      {question.images?.map((image) => <img alt={image.altText ?? 'Hình của đề bài'} className="lp-test-essay__image" key={image.url} src={image.url} />)}
      <Textarea
        aria-labelledby={promptId}
        className="lp-test-essay__input text-base md:text-base"
        disabled={disabled}
        onBlur={onSave}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Viết bài của bạn ở đây"
        rows={12}
        value={value}
      />
      <p aria-live="polite" className="lp-test-essay__count">Số từ: {countWords(value)}</p>
    </div>
  )
}

function SaveIndicator({ state }: { state: SaveState | undefined }) {
  if (!state) return null
  if (state === 'saving') return <p className="lp-save">Đang lưu…</p>
  if (state === 'error') return <p className="lp-save lp-save--error"><CloudOff aria-hidden="true" size={14} />Chưa lưu được, sẽ thử lại khi nộp</p>
  return <p className="lp-save lp-save--ok"><Check aria-hidden="true" size={14} />Đã lưu</p>
}
