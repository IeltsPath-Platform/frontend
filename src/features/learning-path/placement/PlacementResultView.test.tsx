import { act, render, screen, waitFor } from '@/test/render'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PlacementResultView } from './PlacementResultView'

const api = vi.hoisted(() => ({ getPlacementResult: vi.fn(), getPlacementOptions: vi.fn(), listCourses: vi.fn(), getActiveLearningGoal: vi.fn() }))
vi.mock('../api', () => ({ learningApi: api }))
vi.mock('./testGradesApi', () => ({ getTestGrades: () => Promise.resolve({ speaking: null, writing: [] }) }))
vi.mock('@/features/auth/authSession', () => ({ useAuthSession: () => ({ userName: 'Learner' }) }))

const baseResult = {
  attemptId: 'attempt-1', overallBand: 3, completedAt: '2026-11-18T00:00:00Z', pool: 'BAND_0_3', ceiling: 3,
  reachedCeiling: true, partial: true, skills: [{ skill: 'LISTENING', band: 3 }, { skill: 'READING', band: 3 }, { skill: 'WRITING', band: 3 }], sections: [],
}
const options = { pools: [{ pool: 'BAND_0_3', examCount: 2 }, { pool: 'BAND_3_5', examCount: 2 }, { pool: 'BAND_5_9', examCount: 1 }], limitPer24h: 3, retakesLeft: 2, nextRetakeAt: null, hasPlacement: true, currentBand: 3, openAssignment: null }

function show(onRetake = vi.fn()) {
  render(<MemoryRouter><PlacementResultView attemptId="attempt-1" onRetake={onRetake} /></MemoryRouter>)
  return onRetake
}

describe('PlacementResultView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getPlacementResult.mockResolvedValue(baseResult)
    api.getPlacementOptions.mockResolvedValue(options)
    api.listCourses.mockResolvedValue([])
    api.getActiveLearningGoal.mockResolvedValue(null)
  })

  it('shows the pool ceiling, partial grading, missing skill, replacement note, and remaining retakes', async () => {
    const onRetake = show()
    expect(await screen.findByText(/Bạn đạt mức tối đa của kho Band 0–3/i)).toBeInTheDocument()
    expect(screen.getByText(/Kết quả bài làm này cập nhật band hiện tại của bạn/i)).toBeInTheDocument()
    expect(screen.getByText(/Một phần bài thi chưa thể chấm/i)).toBeInTheDocument()
    expect(screen.getByText('Chưa chấm')).toBeInTheDocument()
    const retakeButton = await screen.findByRole('button', { name: /Làm lại bài test đầu vào.*còn 2 lượt/i })
    retakeButton.click()
    expect(onRetake).toHaveBeenCalledTimes(1)
  })

  it('says the placement result is a reference for choosing a course, not an IELTS result', async () => {
    show()
    expect(await screen.findByText('Kết quả kiểm tra đầu vào chỉ mang tính tham khảo.')).toBeInTheDocument()
    expect(screen.getByText(/không thay thế kết quả thi IELTS thật/)).toBeInTheDocument()
  })

  it('marks a skill band at the ceiling of the exam with a plus and explains it', async () => {
    api.getPlacementResult.mockResolvedValue({
      ...baseResult,
      skills: [{ skill: 'LISTENING', band: 3, atCeiling: true }, { skill: 'READING', band: 1.5, atCeiling: false }],
    })
    show()
    expect(await screen.findByText('3.0+')).toBeInTheDocument()
    expect(screen.getByText('1.5')).toBeInTheDocument()
    expect(screen.getByText(/Dấu \+ nghĩa là bạn đạt mức cao nhất bài test này đo được \(3\.0\)/)).toBeInTheDocument()
  })

  it('shows no plus and no note when no skill is at the ceiling', async () => {
    show()
    expect(await screen.findByRole('heading', { name: 'Báo cáo kết quả bài test' })).toBeInTheDocument()
    expect(screen.queryByText(/\+$/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Dấu \+ nghĩa là/)).not.toBeInTheDocument()
  })

  it('suggests an easier pool when the overall band is below where the chosen pool starts', async () => {
    api.getPlacementResult.mockResolvedValue({ ...baseResult, pool: 'BAND_3_5', ceiling: 5, reachedCeiling: false, overallBand: 2 })
    const onRetake = show()
    expect(await screen.findByText(/Kết quả của bạn thấp hơn mức kho Band 3–5/)).toBeInTheDocument()
    expect(screen.getByText(/Làm kho Band 0–3 để có kết quả sát hơn/)).toBeInTheDocument()
    screen.getByRole('button', { name: /Chọn kho thấp hơn/ }).click()
    expect(onRetake).toHaveBeenCalledTimes(1)
  })

  it('suggests no easier pool on the easiest pool or when the band is inside the pool', async () => {
    api.getPlacementResult.mockResolvedValue({ ...baseResult, pool: 'BAND_3_5', ceiling: 5, reachedCeiling: false, overallBand: 3 })
    show()
    expect(await screen.findByRole('heading', { name: 'Báo cáo kết quả bài test' })).toBeInTheDocument()
    expect(screen.queryByText(/Chọn kho thấp hơn/)).not.toBeInTheDocument()
  })

  it('does not suggest a higher pool for the highest pool', async () => {
    api.getPlacementResult.mockResolvedValue({ ...baseResult, pool: 'BAND_5_9', ceiling: 9, reachedCeiling: false })
    await show()
    expect(await screen.findByRole('heading', { name: 'Báo cáo kết quả bài test' })).toBeInTheDocument()
    expect(screen.queryByText(/Bạn đạt mức tối đa của kho/)).not.toBeInTheDocument()
  })

  it('renders the Speaking grade and feedback returned by the placement result API', async () => {
    api.getPlacementResult.mockResolvedValue({
      ...baseResult,
      skills: [...baseResult.skills, { skill: 'SPEAKING', band: 6.5 }],
      sections: [{ skill: 'SPEAKING', title: 'Speaking', questions: [], essays: [] }],
      speakingFeedback: {
        summary: 'Bạn duy trì câu trả lời rõ ràng.',
        criteria: [{ code: 'FC', band: 7, comment: 'Mạch nói khá tự nhiên.' }],
      },
    })

    await show()

    expect(await screen.findByText('Bạn duy trì câu trả lời rõ ràng.')).toBeInTheDocument()
    expect(screen.getByText('Mạch nói khá tự nhiên.')).toBeInTheDocument()
    expect(screen.getAllByText('6.5').length).toBeGreaterThan(0)
    expect(screen.queryByText(/Hệ thống chưa chấm bản ghi Speaking/)).not.toBeInTheDocument()
  })

  it('waits for Learning to report the new band before loading recommended courses', async () => {
    let applyBand!: (value: typeof options) => void
    api.getPlacementOptions.mockResolvedValueOnce({ ...options, currentBand: 4.5 }).mockImplementationOnce(() => new Promise((resolve) => { applyBand = resolve }))
    show()
    await waitFor(() => expect(api.getPlacementOptions).toHaveBeenCalledTimes(2), { timeout: 4000 })
    expect(api.listCourses).not.toHaveBeenCalled()
    await act(async () => applyBand(options))
    await screen.findByRole('heading', { name: 'Báo cáo kết quả bài test' })
    expect(api.listCourses).toHaveBeenCalledTimes(1)
  })

  it('renders the report while the course pathway waits for Learning to apply the band', async () => {
    api.getPlacementOptions.mockImplementation(() => new Promise(() => {}))
    show()
    await waitFor(() => expect(document.querySelector('.pl-report')).toBeInTheDocument())
    expect(document.querySelector('.pl-report__courses-waiting')).toBeInTheDocument()
    expect(document.querySelector('.pl-report__block[aria-labelledby="pl-report-courses"]')).toBeInTheDocument()
    expect(api.listCourses).not.toHaveBeenCalled()
  })
})
