import { act, render, screen } from '@/test/render'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { MockExamResultPage } from './MockExamResultPage'

const api = vi.hoisted(() => ({ getMockAttempt: vi.fn(), getMockResult: vi.fn() }))
vi.mock('./mockExamApi', () => api)
vi.mock('@/components/SiteNavbar', () => ({ SiteNavbar: () => null }))
vi.mock('./MockExaminerPanel', () => ({
  MockExaminerPanel: ({ onResultChanged }: { onResultChanged: () => void }) => (
    <button onClick={onResultChanged} type="button">Giám khảo đã chấm xong</button>
  ),
}))
vi.mock('@/features/learning-path/placement/ReportSkillPanels', () => ({
  ObjectiveReport: ({ skill }: { skill: string }) => <p>{skill} report</p>,
  WritingReport: () => <p>WRITING report</p>,
  SpeakingReport: () => <p>SPEAKING report</p>,
  NotGradedReport: ({ skill }: { skill: string }) => <p>{skill} not graded</p>,
}))

const result = (overrides: Record<string, unknown> = {}) => ({
  completedAt: '2026-12-01T10:30:00Z',
  overallBand: 6.5,
  partial: false,
  skills: [
    { skill: 'LISTENING', band: 7 }, { skill: 'READING', band: 6.5 },
    { skill: 'WRITING', band: 6 }, { skill: 'SPEAKING', band: 6.5 },
  ],
  sections: [],
  speakingFeedback: null,
  ...overrides,
})

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/mock-exams/attempts/a1/result']}>
      <Routes>
        <Route element={<MockExamResultPage />} path="/mock-exams/attempts/:attemptId/result" />
        <Route element={<p>Đang ở bài thi</p>} path="/mock-exams/attempts/:attemptId" />
      </Routes>
    </MemoryRouter>,
  )
}

describe('MockExamResultPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    api.getMockAttempt.mockResolvedValue({ id: 'a1', status: 'COMPLETED' })
  })
  afterEach(() => { vi.useRealTimers() })

  it('keeps the report when refreshing examiner bands fails and lets the learner retry', async () => {
    api.getMockResult.mockResolvedValueOnce(result())
      .mockRejectedValueOnce(new HttpError(503, 'Máy chủ đang bận.'))
      .mockResolvedValue(result({ overallBand: 7 }))
    renderPage()
    expect(await screen.findByText('6.5', { selector: '.mock-bands__overall strong' })).toBeInTheDocument()

    await act(async () => { screen.getByRole('button', { name: 'Giám khảo đã chấm xong' }).click() })

    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa cập nhật được điểm mới')
    expect(screen.getByText('6.5', { selector: '.mock-bands__overall strong' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Giám khảo đã chấm xong' })).toBeInTheDocument()
    await act(async () => { screen.getByRole('button', { name: 'Thử cập nhật lại' }).click() })
    expect(await screen.findByText('7.0', { selector: '.mock-bands__overall strong' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('refreshes skill and overall bands when the examiner finishes, keeping the report visible', async () => {
    api.getMockResult.mockResolvedValueOnce(result()).mockResolvedValue(result({
      overallBand: 7,
      skills: [
        { skill: 'LISTENING', band: 7 }, { skill: 'READING', band: 6.5 },
        { skill: 'WRITING', band: 8 }, { skill: 'SPEAKING', band: 6.5 },
      ],
    }))
    renderPage()
    expect(await screen.findByText('6.5', { selector: '.mock-bands__overall strong' })).toBeInTheDocument()

    await act(async () => { screen.getByRole('button', { name: 'Giám khảo đã chấm xong' }).click() })

    expect(await screen.findByText('7.0', { selector: '.mock-bands__overall strong' })).toBeInTheDocument()
    expect(screen.getByText('8.0', { selector: '.mock-bands strong' })).toBeInTheDocument()
    expect(screen.queryByText('Đang chấm bài thi thử')).not.toBeInTheDocument()
    expect(api.getMockResult).toHaveBeenCalledTimes(2)
  })

  it('waits while grading is not finished, then shows the overall band and every skill', async () => {
    api.getMockResult.mockRejectedValueOnce(new HttpError(404, 'Chưa có kết quả.')).mockResolvedValue(result())
    renderPage()

    expect(await screen.findByText('Đang chấm bài thi thử')).toBeInTheDocument()
    await act(async () => { await vi.advanceTimersByTimeAsync(3_100) })

    expect(await screen.findByRole('heading', { name: 'Kết quả thi thử IELTS' })).toBeInTheDocument()
    expect(screen.getByText('6.5', { selector: '.mock-bands__overall strong' })).toBeInTheDocument()
    expect(screen.getByText('LISTENING report')).toBeInTheDocument()
    expect(screen.getByText('SPEAKING report')).toBeInTheDocument()
  })

  it('tells a partly graded exam apart: no overall band, the missing skill marked, a refund note', async () => {
    api.getMockResult.mockResolvedValue(result({
      overallBand: null, partial: true, refundable: true,
      skills: [{ skill: 'LISTENING', band: 7 }, { skill: 'READING', band: 6.5 }, { skill: 'WRITING', band: 6 }],
    }))
    renderPage()

    expect(await screen.findByText('SPEAKING not graded')).toBeInTheDocument()
    expect(screen.getByText('Chưa chấm')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('điểm sẽ được hoàn lại')
  })

  it('shows a failure that is not "not graded yet" and lets the learner check again', async () => {
    api.getMockResult.mockRejectedValueOnce(new HttpError(500, 'Máy chủ lỗi.')).mockResolvedValue(result())
    renderPage()

    expect(await screen.findByText('Chưa lấy được kết quả')).toBeInTheDocument()
    await act(async () => { screen.getByRole('button', { name: 'Kiểm tra lại' }).click() })

    expect(await screen.findByRole('heading', { name: 'Kết quả thi thử IELTS' })).toBeInTheDocument()
  })

  it('keeps the refund notice for an older server during the frontend-first rollout', async () => {
    api.getMockResult.mockResolvedValue(result({
      overallBand: null, partial: true,
      skills: [{ skill: 'LISTENING', band: 7 }, { skill: 'READING', band: 6.5 }, { skill: 'WRITING', band: 6 }],
    }))
    renderPage()
    expect(await screen.findByText(/điểm sẽ được hoàn lại/)).toBeInTheDocument()
  })

  it('keeps a recoverable exam paid and shows the writing report while waiting for an examiner', async () => {
    api.getMockResult.mockResolvedValue(result({
      overallBand: null, partial: true, refundable: false, pendingExaminerSkills: ['WRITING'],
      skills: [{ skill: 'LISTENING', band: 7 }, { skill: 'READING', band: 6.5 }, { skill: 'SPEAKING', band: 6 }],
      sections: [{ skill: 'WRITING', title: 'Writing', essays: [{ attemptItemId: 'w1', task: 'TASK_1' }] }],
    }))
    renderPage()
    expect(await screen.findByText(/Phần Writing đang chờ giáo viên chấm/)).toBeInTheDocument()
    expect(screen.getByText(/Điểm đã trả không được hoàn/)).toBeInTheDocument()
    expect(screen.queryByText(/điểm sẽ được hoàn lại/)).not.toBeInTheDocument()
    expect(screen.getByText('WRITING report')).toBeInTheDocument()
  })

  it('explains the refund for a lost recording even when writing is waiting for an examiner', async () => {
    api.getMockResult.mockResolvedValue(result({
      overallBand: null, partial: true, refundable: true, pendingExaminerSkills: ['WRITING'],
      skills: [{ skill: 'LISTENING', band: 7 }, { skill: 'READING', band: 6.5 }],
    }))
    renderPage()
    expect(await screen.findByText(/Phần Writing đang chờ giáo viên chấm/)).toBeInTheDocument()
    expect(screen.getByText(/điểm sẽ được hoàn lại/)).toBeInTheDocument()
    expect(screen.queryByText(/Điểm đã trả không được hoàn/)).not.toBeInTheDocument()
  })

  it('sends a learner whose exam is still running back to it', async () => {
    api.getMockAttempt.mockResolvedValue({ id: 'a1', status: 'IN_PROGRESS' })
    renderPage()

    expect(await screen.findByText('Đang ở bài thi')).toBeInTheDocument()
    expect(api.getMockResult).not.toHaveBeenCalled()
  })
})
