import { useEffect, useEffectEvent, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { SiteNavbar } from '@/components/SiteNavbar'
import { AiWaitPanel } from '@/components/loading/AiWaitPanel'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/features/learning-path/api/apiError'
import { LearnTrail } from '@/features/learning-path/components/LearnTrail'
import { ApiErrorState, LoadingState } from '@/features/learning-path/components/PageState'
import { useApiResource } from '@/features/learning-path/lib/useApiResource'
import { titleLabel, titleTopic } from '@/features/learning-path/placement/placementGroups'
import { SKILL_META } from '@/features/learning-path/placement/placementSkills'
import { NotGradedReport, ObjectiveReport, SpeakingReport, WritingReport } from '@/features/learning-path/placement/ReportSkillPanels'
import type { PlacementResult, PlacementSkill } from '~types/learningPath'
import { getMockAttempt, getMockResult } from './mockExamApi'
import { MockExaminerPanel } from './MockExaminerPanel'
import '@/features/learning-path/learning-path.css'
import '@/features/learning-path/placement/placement.css'
import './mock-exam.css'

const SKILL_ORDER: PlacementSkill[] = ['LISTENING', 'READING', 'WRITING', 'SPEAKING']
/** The result appears once Writing and Speaking are graded; Speaking alone may take up to ten minutes. */
const POLL_MS = 3_000
const POLL_TRIES = 220

type Phase = { kind: 'waiting' } | { kind: 'ready'; result: PlacementResult } | { kind: 'slow' } | { kind: 'failed'; message: string }

const sleep = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms) })

/** The mock exam's report: a band per skill and overall, and the detail of every skill. */
export function MockExamResultPage() {
  const { attemptId = '' } = useParams()
  return (
    <div className="lp-root">
      <SiteNavbar />
      <main className="mock-page pl-page">
        <LearnTrail items={[{ label: 'Thi thử IELTS', to: '/mock-exams' }, { label: 'Kết quả' }]} />
        {attemptId ? <Result attemptId={attemptId} /> : <Navigate replace to="/mock-exams" />}
      </main>
    </div>
  )
}

function Result({ attemptId }: { attemptId: string }) {
  // A learner who opens the result of an exam still running goes back to it.
  const attempt = useApiResource(`mock-result-attempt:${attemptId}`, () => getMockAttempt(attemptId))
  if (attempt.status === 'loading') return <LoadingState label="Đang mở kết quả…" />
  if (attempt.status === 'error' && attempt.error) return <ApiErrorState error={attempt.error} onRetry={attempt.reload} />
  if (!attempt.data) return null
  if (attempt.data.status === 'IN_PROGRESS') return <Navigate replace to={`/mock-exams/attempts/${attemptId}`} />
  if (attempt.data.status === 'CANCELLED' || attempt.data.status === 'EXPIRED') return <Navigate replace to="/mock-exams" />
  return <Grading attemptId={attemptId} />
}

function Grading({ attemptId }: { attemptId: string }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'waiting' })
  const [round, setRound] = useState(0)
  const [refreshError, setRefreshError] = useState('')
  const showReady = useEffectEvent((result: PlacementResult) => setPhase({ kind: 'ready', result }))
  const showFailure = useEffectEvent((message: string) => {
    if (phase.kind === 'ready') setRefreshError(message)
    else setPhase({ kind: 'failed', message })
  })
  const showSlow = useEffectEvent(() => {
    if (phase.kind === 'ready') setRefreshError('Việc cập nhật đang lâu hơn bình thường. Hãy thử lại sau ít phút.')
    else setPhase({ kind: 'slow' })
  })

  useEffect(() => {
    let live = true
    void (async () => {
      for (let tries = 0; tries < POLL_TRIES && live; tries += 1) {
        try {
          const result = await getMockResult(attemptId)
          if (live) showReady(result)
          return
        } catch (reason) {
          const failure = toApiError(reason)
          // Not found means the grading has not finished; anything else is a real failure.
          if (failure.code !== 'NOT_FOUND') {
            if (live) showFailure(failure.message)
            return
          }
        }
        await sleep(POLL_MS)
      }
      if (live) showSlow()
    })()
    return () => { live = false }
  }, [attemptId, round])

  if (phase.kind === 'ready') {
    return (
      <>
        {refreshError ? (
          <div role="alert">
            <p>Chưa cập nhật được điểm mới: {refreshError}</p>
            <Button onClick={() => { setRefreshError(''); setRound((value) => value + 1) }} type="button" variant="outline">Thử cập nhật lại</Button>
          </div>
        ) : null}
        <Report result={phase.result} />
        <MockExaminerPanel attemptId={attemptId} onResultChanged={() => { setRefreshError(''); setRound((value) => value + 1) }} />
      </>
    )
  }
  if (phase.kind === 'waiting') {
    return (
      <AiWaitPanel
        hint="Listening và Reading đã chấm. Writing và Speaking đang được chấm tự động, kết quả sẽ tự hiện khi xong; bạn có thể đóng trang và quay lại sau."
        note={waitNote}
        title="Đang chấm bài thi thử"
      />
    )
  }
  return (
    <section className="mock-status" aria-live="polite">
      <h1>{phase.kind === 'failed' ? 'Chưa lấy được kết quả' : 'Kết quả đang được chấm'}</h1>
      <p>{phase.kind === 'failed' ? phase.message : 'Việc chấm đang lâu hơn bình thường. Bài của bạn đã được nộp, hãy kiểm tra lại sau ít phút.'}</p>
      <Button onClick={() => { setPhase({ kind: 'waiting' }); setRound((value) => value + 1) }} type="button">Kiểm tra lại</Button>
    </section>
  )
}

function waitNote(seconds: number): string {
  if (seconds >= 120) return 'Vẫn đang chấm · bản ghi Speaking có thể cần thêm thời gian · bạn không cần gửi lại'
  if (seconds >= 30) return 'Bài viết và bản ghi Speaking đang được xử lý'
  return 'Kết quả sẽ tự hiện khi chấm xong'
}

function Report({ result }: { result: PlacementResult }) {
  const bySkill = new Map(result.skills.map((entry) => [entry.skill, entry.band]))
  const pending = result.pendingExaminerSkills ?? []
  const refundable = result.refundable ?? result.partial
  return (
    <article className="mock-result" aria-labelledby="mock-result-title">
      <header>
        <h1 id="mock-result-title">Kết quả thi thử IELTS</h1>
        <p className="mock-page__lead">{result.completedAt ? new Date(result.completedAt).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</p>
      </header>

      <ul className="mock-bands" aria-label="Band từng kỹ năng">
        <li className="mock-bands__overall"><span>Overall</span><strong>{result.overallBand !== null ? result.overallBand.toFixed(1) : '–'}</strong></li>
        {SKILL_ORDER.map((skill) => (
          <li key={skill}><span>{SKILL_META[skill].label}</span><strong>{bySkill.has(skill) ? bySkill.get(skill)!.toFixed(1) : 'Chưa chấm'}</strong></li>
        ))}
      </ul>
      {refundable ? (
        <p className="mock-refund" role="status">
          Một phần bài chưa chấm được nên chưa có band tổng. Nếu bạn đã trả điểm cho lượt này, điểm sẽ được hoàn lại và lượt thi không tính vào giới hạn 24 giờ.
        </p>
      ) : null}
      {pending.length > 0 ? (
        <p className="mock-refund" role="status">
          Phần {pending.map((skill) => SKILL_META[skill].label).join(', ')} đang chờ giáo viên chấm nên chưa có band tổng.{' '}
          {refundable ? 'Band sẽ cập nhật khi chấm xong.' : 'Điểm đã trả không được hoàn; band sẽ cập nhật khi chấm xong.'}
        </p>
      ) : null}

      <div className="pl-report__panels">
        {SKILL_ORDER.map((skill) => {
          const sections = result.sections.filter((section) => section.skill === skill)
          const pendingExaminer = pending.includes(skill)
          if (!bySkill.has(skill) && !(skill === 'WRITING' && sections.some((section) => section.essays.length > 0))) {
            return <NotGradedReport key={skill} pendingExaminer={pendingExaminer} skill={skill} />
          }
          const band = bySkill.get(skill) ?? null
          if (skill === 'LISTENING' || skill === 'READING') {
            const parts = sections.map((section, index) => ({
              name: titleTopic(section.title) || titleLabel(section.title, index),
              questions: section.questions,
            }))
            return <ObjectiveReport band={band} key={skill} parts={parts} skill={skill} />
          }
          if (skill === 'WRITING') {
            const tasks = sections.flatMap((section) => section.essays).map((essay, index) => ({
              title: essay.task === 'TASK_1' ? 'Task 1' : essay.task === 'TASK_2' ? 'Task 2' : `Task ${index + 1}`,
              essay,
              gradedAt: result.completedAt,
            }))
            return <WritingReport band={band} key={skill} partial={result.partial} pendingExaminer={pendingExaminer} tasks={tasks} />
          }
          return <SpeakingReport attemptId={result.attemptId} resultKind="mock-result" band={band} feedback={result.speakingFeedback ?? null} gradedAt={result.completedAt} key={skill} />
        })}
      </div>

      <p><Button asChild type="button" variant="outline"><Link to="/mock-exams">Về danh sách đề thi thử</Link></Button></p>
    </article>
  )
}
