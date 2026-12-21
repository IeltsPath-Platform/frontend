import { act, render, screen, waitFor } from '@/test/render'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PlacementResultView } from './PlacementResultView'

const api = vi.hoisted(() => ({ getPlacementResult: vi.fn(), getPlacementOptions: vi.fn(), listCourses: vi.fn(), getActiveLearningGoal: vi.fn() }))
vi.mock('../api', () => ({ learningApi: api }))
const grades = vi.hoisted(() => vi.fn())
vi.mock('./testGradesApi', () => ({ getTestGrades: grades }))
vi.mock('@/features/practice/speaking/SpeakingSubmissionResultPage', () => ({
  SpeakingResultDetail: ({ view }: { view: { summary: string } }) => <p>Speaking detail: {view.summary}</p>,
}))
vi.mock('@/features/ai-result-report/ReportAiResult', () => ({
  ReportAiResult: () => <button>Report this result</button>,
}))
vi.mock('@/features/practice/writing/WritingResultPage', () => ({
  WritingResultDetail: ({ submission, reportSubject, gradedAt }: { submission: { essayText?: string }; reportSubject?: { subjectType: string; subjectId: string }; gradedAt?: string | null }) => (
    <>
      <p>Detail of {submission.essayText}</p>
      {reportSubject ? <p data-graded-at={gradedAt ?? undefined}>Reports {reportSubject.subjectType} {reportSubject.subjectId}</p> : null}
    </>
  ),
}))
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
  it('shows speaking detail and its report control when summary formatting differs', async () => {
    api.getPlacementResult.mockResolvedValue({
      ...baseResult, skills: [{ skill: 'SPEAKING', band: 6 }],
      sections: [{ skill: 'SPEAKING', questions: [], essays: [] }],
      speakingFeedback: { gradedBy: 'AI', summary: 'Nói rõ hơn. SPK_FLUENCY', criteria: [] },
    })
    grades.mockResolvedValue({ writing: [], speaking: { status: 'GRADED', result: { overallBand: 6, summary: 'Nói rõ hơn. SPK_FLUENCY' } } })
    show()
    expect(await screen.findByText(/^Speaking detail:/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Report this result' })).toBeInTheDocument()
  })

  it('tells the learner to check the microphone when the recordings are silent', async () => {
    api.getPlacementResult.mockResolvedValue({ ...baseResult, sections: [{ skill: 'SPEAKING', questions: [], essays: [] }] })
    grades.mockResolvedValue({ writing: [], speaking: { status: 'FAILED', result: null, failureCode: 'NO_SPEECH' } })
    show()
    expect(await screen.findByText(/Không nghe thấy giọng nói trong bản ghi của bạn, hãy kiểm tra micro/)).toBeInTheDocument()
  })

  it('uses the writing source even when the summaries differ', async () => {
    api.getPlacementResult.mockResolvedValue({
      ...baseResult, skills: [{ skill: 'WRITING', band: 6 }],
      sections: [{ skill: 'WRITING', questions: [], essays: [{ task: 'TASK_2', band: 6, submitted: true,
        gradedBy: 'AI', feedback: { summary: 'Tóm tắt trên báo cáo.', criteria: [], focus: [] } }] }],
    })
    grades.mockResolvedValue({ speaking: null, writing: [{ attemptItemId: 'item-1', submission: {
      task: 'TASK_2', overallBand: 6, essayText: 'the complete essay', summary: 'Tóm tắt trong chi tiết.',
    } }] })
    show()
    expect(await screen.findByText('Detail of the complete essay')).toBeInTheDocument()
    expect(screen.getByText('Reports ASSESSMENT_ESSAY item-1')).toBeInTheDocument()
  })

  it.each(['EXAMINER', null, 'pending'] as const)('hides late automatic details for source %s', async (source) => {
    let complete!: (value: unknown) => void
    grades.mockImplementation(() => new Promise((resolve) => { complete = resolve }))
    api.getPlacementResult.mockResolvedValue({
      ...baseResult, skills: [{ skill: 'WRITING', band: 6 }, { skill: 'SPEAKING', band: 6 }],
      pendingExaminerSkills: source === 'pending' ? ['WRITING', 'SPEAKING'] : [],
      sections: [{ skill: 'WRITING', questions: [], essays: [{ task: 'TASK_2', band: 6, submitted: true,
        gradedBy: source === 'pending' ? 'AI' : source, feedback: { summary: 'Nhận xét.', criteria: [], focus: [] } }] }],
      speakingFeedback: { gradedBy: source === 'pending' ? 'AI' : source, summary: 'Nhận xét.', criteria: [] },
    })
    show()
    await waitFor(() => expect(grades).toHaveBeenCalled())
    await act(async () => complete({
      speaking: { status: 'GRADED', result: { summary: 'Nhận xét.', overallBand: 6 } },
      writing: [{ attemptItemId: 'item-1', submission: { task: 'TASK_2', overallBand: 6,
        essayText: 'late result', summary: 'Nhận xét.' } }],
    }))
    expect(screen.queryByText('Detail of late result')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Speaking detail:/)).not.toBeInTheDocument()
    expect(screen.queryByText(/^Reports /)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Report this result' })).not.toBeInTheDocument()
  })

  it('keeps examiner feedback when a late automatic result has the same band', async () => {
    api.getPlacementResult.mockResolvedValue({
      ...baseResult, partial: false, skills: [{ skill: 'WRITING', band: 6 }],
      sections: [{ skill: 'WRITING', title: 'Writing', questions: [], essays: [
        { task: 'TASK_2', band: 6, submitted: true, gradedBy: 'EXAMINER', feedback: { summary: 'Nhận xét được giáo viên chốt.', criteria: [], focus: [] } },
      ] }],
    })
    grades.mockResolvedValue({ speaking: null, writing: [{ attemptItemId: 'item-1', submission: { task: 'TASK_2', overallBand: 6, essayText: 'late automatic detail', summary: 'Nhận xét tự động đến trễ.' } }] })
    show()
    expect(await screen.findByText('Nhận xét được giáo viên chốt.')).toBeInTheDocument()
    await waitFor(() => expect(grades).toHaveBeenCalled())
    expect(screen.queryByText('Detail of late automatic detail')).not.toBeInTheDocument()
  })

  it('keeps graded tasks visible while Writing and Speaking wait for an examiner', async () => {
    api.getPlacementResult.mockResolvedValue({
      ...baseResult, skills: [{ skill: 'READING', band: 3 }], pendingExaminerSkills: ['WRITING', 'SPEAKING'],
      sections: [{ skill: 'WRITING', title: 'Writing', questions: [], essays: [
        { task: 'TASK_1', band: 6, submitted: true, feedback: { summary: 'Nhận xét giáo viên cho task đã chấm.', criteria: [{ code: 'TA', band: 6, comment: 'Rõ số liệu.' }], focus: [] } },
        { task: 'TASK_2', band: null, submitted: true, feedback: null },
      ] }, { skill: 'SPEAKING', title: 'Speaking', questions: [], essays: [] }],
    })
    show()
    expect(await screen.findByText(/Phần Writing, Speaking đang chờ giáo viên chấm/)).toBeInTheDocument()
    expect(screen.getByText('Nhận xét giáo viên cho task đã chấm.')).toBeInTheDocument()
    expect(screen.getByText('Rõ số liệu.')).toBeInTheDocument()
    expect(screen.getByText('Bài viết đang chờ giáo viên chấm.')).toBeInTheDocument()
    expect(screen.queryByText(/Một phần bài thi chưa thể chấm tự động/)).not.toBeInTheDocument()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    grades.mockResolvedValue({ speaking: null, writing: [] })
    api.getPlacementResult.mockResolvedValue(baseResult)
    api.getPlacementOptions.mockResolvedValue(options)
    api.listCourses.mockResolvedValue([])
    api.getActiveLearningGoal.mockResolvedValue(null)
  })

  it('shows partial grading, missing skill, replacement note, and remaining retakes', async () => {
    const onRetake = show()
    expect(await screen.findByText(/Kết quả bài làm này cập nhật band hiện tại của bạn/i)).toBeInTheDocument()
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

  it('does not suggest a higher pool when the result reached the ceiling of the pool', async () => {
    api.getPlacementResult.mockResolvedValue({ ...baseResult, pool: 'BAND_3_5', ceiling: 5, reachedCeiling: true })
    await show()
    expect(await screen.findByRole('heading', { name: 'Báo cáo kết quả bài test' })).toBeInTheDocument()
    expect(screen.queryByText(/Bạn đạt mức tối đa của kho/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Chọn kho cao hơn/ })).not.toBeInTheDocument()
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

  it('lets the learner report a Writing essay Learning graded, by its attempt item, and none Learning did not grade', async () => {
    api.getPlacementResult.mockResolvedValue({
      ...baseResult,
      partial: false,
      skills: [{ skill: 'WRITING', band: 6 }],
      sections: [{ skill: 'WRITING', title: 'Writing', questions: [], essays: [{ task: 'TASK_2', band: 6, submitted: true, feedback: null }] }],
    })
    grades.mockResolvedValue({
      speaking: null,
      writing: [{ attemptItemId: 'item-7', submission: { task: 'TASK_2', overallBand: 6, status: 'GRADED', essayText: 'Graded by Learning.' } }],
    })
    const { unmount } = render(<MemoryRouter><PlacementResultView attemptId="attempt-1" onRetake={vi.fn()} /></MemoryRouter>)

    // The test's completion date is the one the screen has for the grade.
    expect(await screen.findByText('Reports ASSESSMENT_ESSAY item-7')).toHaveAttribute('data-graded-at', '2026-11-18T00:00:00Z')
    unmount()

    // A grade from Learning that is not the one the band came from is not shown, so nothing is offered to report.
    grades.mockResolvedValue({
      speaking: null,
      writing: [{ attemptItemId: 'item-7', submission: { task: 'TASK_2', overallBand: 5, status: 'GRADED', essayText: 'A late grade.' } }],
    })
    render(<MemoryRouter><PlacementResultView attemptId="attempt-1" onRetake={vi.fn()} /></MemoryRouter>)
    await screen.findByText(/Bài viết đã có band nhưng chưa có nhận xét chi tiết/)
    expect(screen.queryByText(/^Reports /)).not.toBeInTheDocument()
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
