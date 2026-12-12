import { act, render, screen } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MockExaminerPanel } from './MockExaminerPanel'

const api = vi.hoisted(() => ({ getMockExaminer: vi.fn(), askMockExaminer: vi.fn(), cancelMockExaminer: vi.fn() }))
vi.mock('./mockExamApi', () => api)
vi.mock('@/features/practice/writing/ExaminerPickDialog', () => ({
  ExaminerPickDialog: ({ credits, consent, onSend }: { credits: number; consent?: { label: string }; onSend: (id: string) => void }) => (
    <div>
      {consent ? <p>{consent.label}</p> : null}
      <button onClick={() => onSend('examiner-1')} type="button">Gửi · {credits} lượt</button>
    </div>
  ),
}))

const option = (overrides: Record<string, unknown> = {}) => ({
  skill: 'WRITING', status: 'NONE', credits: 2, blocked: null, cancellable: false, reviews: [], ...overrides,
})
const overview = (skills: unknown[], premium = true) => ({ premium, requestableUntil: '2026-12-14T10:00:00Z', skills })

describe('MockExaminerPanel', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => vi.useRealTimers())

  it('keeps checking a cancelled request until its credit has been returned', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    api.getMockExaminer
      .mockResolvedValueOnce(overview([option({ status: 'CANCELLED', refundPending: true })]))
      .mockResolvedValue(overview([option({ status: 'CANCELLED', refundPending: false })]))
    render(<MockExaminerPanel attemptId="a1" />)

    expect(await screen.findByText(/Yêu cầu đã hủy và đang được xử lý/)).toBeInTheDocument()
    expect(screen.queryByText(/Điểm chấm tự động được giữ\./)).not.toBeInTheDocument()
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000) })

    expect(await screen.findByText(/Yêu cầu đã hủy\. Điểm chấm tự động được giữ\./)).toBeInTheDocument()
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(api.getMockExaminer).toHaveBeenCalledTimes(2)
  })

  it('refreshes a pending review and notifies the report once when grading finishes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const onResultChanged = vi.fn()
    api.getMockExaminer
      .mockResolvedValueOnce(overview([option({ status: 'PENDING' })]))
      .mockResolvedValue(overview([option({ status: 'DONE', reviews: [
        { jobId: 'j1', task: 'TASK_1', status: 'COMPLETED', band: 7, feedback: null, examinerId: 'e', overdue: false },
      ] })]))
    render(<MockExaminerPanel attemptId="a1" onResultChanged={onResultChanged} />)

    expect(await screen.findByText('Đang chờ giáo viên chấm.')).toBeInTheDocument()
    expect(onResultChanged).not.toHaveBeenCalled()
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000) })

    expect(await screen.findByText('Task 1: 7.0')).toBeInTheDocument()
    expect(onResultChanged).toHaveBeenCalledTimes(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(api.getMockExaminer).toHaveBeenCalledTimes(2)
  })

  it('sends the skill to the chosen examiner and reads the state again', async () => {
    api.getMockExaminer
      .mockResolvedValueOnce(overview([option()]))
      .mockResolvedValue(overview([option({ status: 'PENDING' })]))
    api.askMockExaminer.mockResolvedValue(overview([]))
    render(<MockExaminerPanel attemptId="a1" />)

    await userEvent.click(await screen.findByRole('button', { name: 'Nhờ giáo viên chấm Writing' }))
    await userEvent.click(screen.getByRole('button', { name: 'Gửi · 2 lượt' }))

    expect(api.askMockExaminer).toHaveBeenCalledWith('a1', 'WRITING', 'examiner-1')
    expect(await screen.findByText('Đang chờ giáo viên chấm.')).toBeInTheDocument()
  })

  it('says why a skill cannot be asked for and keeps the button from a Free learner', async () => {
    api.getMockExaminer.mockResolvedValue(overview([
      option({ blocked: 'TOO_SHORT' }), option({ skill: 'SPEAKING', credits: 1 }),
    ], false))
    render(<MockExaminerPanel attemptId="a1" />)

    expect(await screen.findByText('Chưa nhờ được: bài viết quá ngắn.')).toBeInTheDocument()
    expect(screen.getByText('Nhờ giáo viên chấm chỉ dành cho tài khoản Premium.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Nhờ giáo viên chấm/ })).not.toBeInTheDocument()
  })

  it('shows what the examiner gave each essay', async () => {
    const onResultChanged = vi.fn()
    api.getMockExaminer.mockResolvedValue(overview([option({
      status: 'DONE',
      reviews: [{ jobId: 'j1', task: 'TASK_1', status: 'COMPLETED', band: 7, feedback: 'Bố cục rõ.', examinerId: 'e', overdue: false }],
    })]))
    render(<MockExaminerPanel attemptId="a1" onResultChanged={onResultChanged} />)

    expect(await screen.findByText('Task 1: 7.0')).toBeInTheDocument()
    expect(screen.getByText(/Bố cục rõ\./)).toBeInTheDocument()
    expect(onResultChanged).toHaveBeenCalledTimes(1)
  })

  it('asks for consent before an examiner hears the recordings', async () => {
    api.getMockExaminer.mockResolvedValue(overview([option({ skill: 'SPEAKING', credits: 1 })]))
    render(<MockExaminerPanel attemptId="a1" />)

    await userEvent.click(await screen.findByRole('button', { name: 'Nhờ giáo viên chấm Speaking' }))

    expect(screen.getByText('Tôi đồng ý để giáo viên nghe các bản ghi âm của tôi.')).toBeInTheDocument()
  })

  it('shows the free system review without paid controls or late examiner actions', async () => {
    api.getMockExaminer.mockResolvedValue(overview([option({
      status: 'PENDING', systemSent: true, credits: 0, cancellable: false,
      reviews: [{ jobId: 'j1', task: 'TASK_1', status: 'PENDING', band: null, feedback: null, examinerId: null, overdue: true }],
    })], false))
    render(<MockExaminerPanel attemptId="a1" />)
    expect(await screen.findByText('Hệ thống đã gửi phần này cho giáo viên, bạn không mất lượt chấm.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Nhờ giáo viên|Hủy|Đổi giáo viên/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Giáo viên đang trễ/)).not.toBeInTheDocument()
  })
})
