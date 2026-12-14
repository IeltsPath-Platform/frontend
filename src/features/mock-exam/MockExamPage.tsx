import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { learningApi } from '@/features/learning-path/api'
import { ApiErrorState, LoadingState } from '@/features/learning-path/components/PageState'
import { useApiResource } from '@/features/learning-path/lib/useApiResource'
import { useAttemptAnswers } from '@/features/learning-path/lib/useAttemptAnswers'
import { ExamClockContext } from '@/features/learning-path/placement/examClock'
import { ObjectiveSectionRunner } from '@/features/learning-path/placement/ObjectiveSectionRunner'
import type { SectionRunnerProps } from '@/features/learning-path/placement/PlacementExamShell'
import { groupSections, type TestGroup } from '@/features/learning-path/placement/placementGroups'
import { SKILL_META } from '@/features/learning-path/placement/placementSkills'
import { SpeakingSectionRunner } from '@/features/learning-path/placement/SpeakingSectionRunner'
import { WritingSectionRunner } from '@/features/learning-path/placement/WritingSectionRunner'
import { StudyActivityTracker } from '@/features/study-time/StudyActivityTracker'
import type { AttemptItemResponse } from '~types/learningPath'
import { ExamNotice } from './ExamNotice'
import { useCountdown, warningFor, warningText } from './mockClock'
import { getMockAttempt, getMockAttemptResponses, loadMockExamState, type MockExamState } from './mockExamApi'
import '@/features/learning-path/learning-path.css'
import '@/features/learning-path/placement/placement.css'
import './mock-exam.css'

/** The page re-reads the exam this often so its clock keeps following the server's. */
const RESYNC_MS = 60_000
/** Once the time is up the server locks the skill within seconds; the page asks again this often until it has. */
const TIME_UP_POLL_MS = 2_000

/** When the skill locks: the earliest deadline among its parts. */
function skillDeadline(group: TestGroup): number | null {
  const deadlines = group.sections.flatMap((section) => (section.deadlineAt ? [Date.parse(section.deadlineAt)] : []))
    .filter(Number.isFinite)
  return deadlines.length ? Math.min(...deadlines) : null
}

/** The mock exam of one attempt: the skills in order, each against its own server clock, then the result. */
export function MockExamPage() {
  const { attemptId = '' } = useParams()
  const resource = useApiResource(`mock-exam:${attemptId}`, async () => {
    const [attempt, state, responses] = await Promise.all([
      getMockAttempt(attemptId), loadMockExamState(attemptId), getMockAttemptResponses(attemptId),
    ])
    return { attempt, state, responses }
  })

  if (!attemptId) return <Navigate replace to="/mock-exams" />
  if (resource.status === 'loading') return <LoadingState label="Đang tải bài thi thử…" />
  if (resource.status === 'error' && resource.error) return <ApiErrorState error={resource.error} onRetry={resource.reload} />
  if (!resource.data) return null
  const { attempt, state, responses } = resource.data
  if (attempt.status === 'CANCELLED' || attempt.status === 'EXPIRED') return <Navigate replace to="/mock-exams" />
  if (attempt.status !== 'IN_PROGRESS') return <Navigate replace to={`/mock-exams/attempts/${attemptId}/result`} />
  return <MockExamRunner attemptId={attemptId} initial={state} key={attemptId} responses={responses} />
}

function MockExamRunner({ attemptId, initial, responses }: { attemptId: string; initial: MockExamState; responses: AttemptItemResponse[] }) {
  const navigate = useNavigate()
  const [state, setState] = useState(initial)
  const { answers, saveStates, saveAnswer, setAnswer } = useAttemptAnswers(attemptId, responses)
  const groups = useMemo(() => groupSections(state.sections), [state.sections])
  // The skill being taken is the first one not yet handed in or locked.
  const active = groups.find((group) => group.sections.some((section) => !section.completedAt)) ?? null
  const deadline = active ? skillDeadline(active) : null
  const remaining = useCountdown(deadline, state.serverNow, state.receivedAt)
  const warning = remaining === null ? null : warningFor(remaining)
  const timeUp = remaining !== null && remaining <= 0
  const reading = useRef(false)

  const refresh = useCallback(async () => {
    if (reading.current) return
    reading.current = true
    try {
      setState(await loadMockExamState(attemptId))
    } catch {
      // A failed read changes nothing: the clock keeps running from the last one and the next read tries again.
    } finally {
      reading.current = false
    }
  }, [attemptId])

  useEffect(() => {
    const read = () => { if (!document.hidden) void refresh() }
    const timer = window.setInterval(read, timeUp ? TIME_UP_POLL_MS : RESYNC_MS)
    document.addEventListener('visibilitychange', read)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [refresh, timeUp])

  // Every skill is handed in or locked: the exam is over and the result page waits for the grading.
  const finished = active === null
  useEffect(() => {
    if (finished) void navigate(`/mock-exams/attempts/${attemptId}/result`, { replace: true })
  }, [finished, attemptId, navigate])

  /** Hands in the skill on screen. The server finishes all of its parts at once and opens the next skill's clock. */
  async function completeSkill() {
    const open = active?.sections.find((section) => !section.completedAt)
    if (!open) return
    // The part may not have been opened yet; handing it in needs its clock to have started.
    await learningApi.startAttemptSection(attemptId, open.id).catch(() => undefined)
    await learningApi.completeAttemptSection(attemptId, open.id)
    await refresh()
  }

  if (!active) return <LoadingState label="Đang nộp bài thi…" />

  const runnerProps: SectionRunnerProps = {
    attemptId,
    group: active,
    answers,
    saveStates,
    setAnswer,
    saveAnswer,
    onOpenPart: (sectionId) => { void learningApi.startAttemptSection(attemptId, sectionId).catch(() => undefined) },
    // A mock exam has no way out of a skill: the clock keeps running wherever the learner goes.
    onExit: () => undefined,
    onComplete: completeSkill,
    timeUp,
  }
  const label = SKILL_META[active.skill].label
  const message = timeUp ? `Hết giờ phần ${label}. Bài làm đang được nộp.` : warningText(warning)

  return (
    <ExamClockContext.Provider value={remaining === null ? null : { title: 'Thi thử IELTS', remainingSeconds: remaining }}>
      <StudyActivityTracker sourceId={attemptId} sourceType="ASSESSMENT" />
      {message ? <ExamNotice key={timeUp ? 'over' : warning ?? 'none'} message={message} persistent={timeUp} urgent={timeUp || warning === 'five'} /> : null}
      {/* The exam room takes its colours from these two roots, as on the placement page; without them its buttons have none. */}
      <div className="lp-root pl-page">
        {active.skill === 'WRITING' ? <WritingSectionRunner key={active.id} {...runnerProps} /> : null}
        {active.skill === 'SPEAKING' ? <SpeakingSectionRunner key={active.id} {...runnerProps} /> : null}
        {active.skill !== 'WRITING' && active.skill !== 'SPEAKING' ? <ObjectiveSectionRunner key={active.id} {...runnerProps} /> : null}
      </div>
    </ExamClockContext.Provider>
  )
}
