import { act, render, screen } from '@/test/render'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SectionRunnerProps } from '@/features/learning-path/placement/PlacementExamShell'
import { MockExamPage } from './MockExamPage'

const api = vi.hoisted(() => ({ getMockAttempt: vi.fn(), getMockAttemptResponses: vi.fn(), loadMockExamState: vi.fn() }))
const learning = vi.hoisted(() => ({ startAttemptSection: vi.fn(), completeAttemptSection: vi.fn(), saveAttemptResponse: vi.fn() }))
vi.mock('./mockExamApi', () => api)
vi.mock('@/features/learning-path/api', () => ({ learningApi: learning, toApiError: (reason: unknown) => reason }))
vi.mock('@/features/study-time/StudyActivityTracker', () => ({ StudyActivityTracker: () => null }))

// The runners are covered by their own tests; here they only show what the page hands them.
const runner = vi.hoisted(() => ({ latest: null as SectionRunnerProps | null }))
vi.mock('@/features/learning-path/placement/ObjectiveSectionRunner', () => ({
  ObjectiveSectionRunner: (props: SectionRunnerProps) => {
    runner.latest = props
    return <p>{props.group.skill} {props.timeUp ? 'time up' : 'running'}</p>
  },
}))
vi.mock('@/features/learning-path/placement/WritingSectionRunner', () => ({
  WritingSectionRunner: (props: SectionRunnerProps) => { runner.latest = props; return <p>WRITING {props.timeUp ? 'time up' : 'running'}</p> },
}))
vi.mock('@/features/learning-path/placement/SpeakingSectionRunner', () => ({
  SpeakingSectionRunner: (props: SectionRunnerProps) => { runner.latest = props; return <p>SPEAKING {props.timeUp ? 'time up' : 'running'}</p> },
}))

const SERVER_NOW = '2026-12-01T09:00:00Z'

interface FakeSection {
  id: string; sortOrder: number; partNo: number
  snapshot: { skill: string; title: string; instructions: null }
  items: { id: string; sortOrder: number; question: { number: number; prompt: string } }[]
  startedAt: string | null; completedAt: string | null; deadlineAt: string | null
}

function section(id: string, skill: string, sortOrder: number, extra: Partial<FakeSection> = {}): FakeSection {
  return {
    id, sortOrder, partNo: 1,
    snapshot: { skill, title: skill, instructions: null },
    items: [{ id: `${id}-item`, sortOrder: 0, question: { number: 1, prompt: 'Q' } }],
    startedAt: null, completedAt: null, deadlineAt: null, ...extra,
  }
}

function state(sections: FakeSection[], serverNow = SERVER_NOW) {
  return { sections, serverNow: Date.parse(serverNow), receivedAt: Date.now() }
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/mock-exams/attempts/a1']}>
      <Routes>
        <Route element={<MockExamPage />} path="/mock-exams/attempts/:attemptId" />
        <Route element={<p>Trang kết quả</p>} path="/mock-exams/attempts/:attemptId/result" />
        <Route element={<p>Danh sách đề</p>} path="/mock-exams" />
      </Routes>
    </MemoryRouter>,
  )
}

describe('MockExamPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    runner.latest = null
    api.getMockAttemptResponses.mockResolvedValue([])
    learning.startAttemptSection.mockResolvedValue(undefined)
    learning.completeAttemptSection.mockResolvedValue(undefined)
  })
  afterEach(() => { vi.useRealTimers() })

  it('opens the first skill that is not handed in, with the countdown of that skill', async () => {
    api.getMockAttempt.mockResolvedValue({ id: 'a1', status: 'IN_PROGRESS' })
    api.loadMockExamState.mockResolvedValue(state([
      section('s-l', 'LISTENING', 0, { completedAt: '2026-12-01T08:30:00Z' }),
      section('s-r', 'READING', 1, { deadlineAt: '2026-12-01T10:00:00Z' }),
    ]))
    renderPage()

    expect(await screen.findByText('READING running')).toBeInTheDocument()
    expect(runner.latest?.timeUp).toBe(false)
  })

  it('warns when ten minutes are left', async () => {
    api.getMockAttempt.mockResolvedValue({ id: 'a1', status: 'IN_PROGRESS' })
    api.loadMockExamState.mockResolvedValue(state([section('s-r', 'READING', 0, { deadlineAt: '2026-12-01T09:09:30Z' })]))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Còn 10 phút')
  })

  it('tells the runner time is up once the server deadline passes, and keeps re-reading the exam', async () => {
    api.getMockAttempt.mockResolvedValue({ id: 'a1', status: 'IN_PROGRESS' })
    api.loadMockExamState.mockResolvedValue(state([section('s-w', 'WRITING', 0, { deadlineAt: '2026-12-01T09:00:03Z' })]))
    // Timers are faked before the page opens so its one-second tick is the fake one; real time still flows for loading.
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderPage()
    expect(await screen.findByText('WRITING running')).toBeInTheDocument()

    await act(async () => { await vi.advanceTimersByTimeAsync(4_000) })
    expect(screen.getByText('WRITING time up')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Hết giờ phần Writing')

    const reads = api.loadMockExamState.mock.calls.length
    await act(async () => { await vi.advanceTimersByTimeAsync(2_100) })
    expect(api.loadMockExamState.mock.calls.length).toBeGreaterThan(reads)
  })

  it('hands in the skill on screen and moves on to the result once every skill is done', async () => {
    api.getMockAttempt.mockResolvedValue({ id: 'a1', status: 'IN_PROGRESS' })
    const open = section('s-r', 'READING', 0, { deadlineAt: '2026-12-01T10:00:00Z' })
    api.loadMockExamState
      .mockResolvedValueOnce(state([open]))
      .mockResolvedValue(state([{ ...open, completedAt: '2026-12-01T09:01:00Z' }]))
    renderPage()
    await screen.findByText('READING running')

    await act(async () => { await runner.latest?.onComplete() })

    expect(learning.startAttemptSection).toHaveBeenCalledWith('a1', 's-r')
    expect(learning.completeAttemptSection).toHaveBeenCalledWith('a1', 's-r')
    expect(await screen.findByText('Trang kết quả')).toBeInTheDocument()
  })

  it('sends a finished exam to its result and a cancelled one back to the list', async () => {
    api.loadMockExamState.mockResolvedValue(state([section('s-r', 'READING', 0)]))
    api.getMockAttempt.mockResolvedValue({ id: 'a1', status: 'COMPLETED' })
    const first = renderPage()
    expect(await screen.findByText('Trang kết quả')).toBeInTheDocument()
    first.unmount()

    api.getMockAttempt.mockResolvedValue({ id: 'a1', status: 'CANCELLED' })
    renderPage()
    expect(await screen.findByText('Danh sách đề')).toBeInTheDocument()
  })
})
