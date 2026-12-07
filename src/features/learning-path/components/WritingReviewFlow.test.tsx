import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EssayGrade, PracticeAttemptView, PracticeEssay, ReviewDetail, ReviewSubmissionResult } from '~types/learningPath'
import { ApiError } from '../api/apiError'
import { WritingReviewFlow } from './WritingReviewFlow'

const api = vi.hoisted(() => ({ submitPracticeEssay: vi.fn(), submitReview: vi.fn(), getWritingSubmission: vi.fn() }))

vi.mock('../api', async () => ({
  ...await import('../api/apiError'),
  learningApi: api,
}))
vi.mock('./useLessonGrading', () => ({
  useLessonGrading: () => ({
    terms: null,
    access: { balance: 30, subscription: null },
    cost: 3,
    premium: false,
    refresh: async () => ({ balance: 30, subscription: null }),
  }),
}))
vi.mock('./resources/LessonSummary', () => ({
  LessonSummary: ({ markdown }: { markdown: string | null }) => <div>{markdown}</div>,
}))
vi.mock('@/features/ai-result-report/ReportAiResult', () => ({ ReportAiResult: () => null }))

const ANSWER = 'There is many trees'
const LISTS = 'Kết quả theo từng mục kiểm tra'

const essay: PracticeEssay = {
  id: 'q-short', number: 1, prompt: 'Rewrite with "There are": The city has many trees.', task: null, minWords: 3, maxWords: 8,
  passBand: null, short: true, format: 'REWRITE',
  checklist: [{ code: 'C1', criterion: 'Dùng đúng cấu trúc There are' }, { code: 'C2', criterion: 'Giữ nguyên nghĩa câu gốc' }],
  images: [{ mediaUrl: 'https://img.test/chart.png', altText: 'Biểu đồ cột' }],
  sampleAnswer: 'There are many trees in the city.', latest: null,
}

const attempt: PracticeAttemptView = {
  attemptId: 'attempt-1', packageId: 'package-1', packageVersionId: 'version-1', passage: null, audio: null, questions: [], essays: [essay],
}

const practiceReview: ReviewDetail = {
  reviewId: 'review-1', topicId: '', status: 'PENDING', stage: 'PRACTICE',
  knowledgePoint: { code: 'KP', title: 'Ôn kiến thức' }, sourceLessonTitle: 'Bài học trước', theory: [],
  set: { setId: 'set-1', packageCode: 'package-', attemptNumber: 1, maxAttempts: 2, passage: { title: '', paragraphs: [] }, audio: null, questions: [] },
  failedSets: 0, maxFailedSets: 2, theoryReason: null, resumeLessonId: 'lesson-1', blocking: true, triggerKind: 'WRITING_CRITERION',
  writing: { attempt, failedSentence: null },
}

const reminderReview: ReviewDetail = {
  ...practiceReview, stage: 'THEORY', set: null, theory: ['Dùng There are với danh từ số nhiều.'],
  writing: { attempt: null, failedSentence: { excerpt: 'There is many trees', reason: 'Sai hòa hợp chủ vị.', fix: 'There are many trees' } },
}

const grade = (passed: boolean, submissionId = 'sub-1'): EssayGrade => ({
  submissionId, status: 'GRADED', wordCount: 4, overallBand: null, passed, criteria: [], corrections: [], studyPoints: [],
  summary: null, pointsCharged: 3, sampleAnswer: null, countsForMastery: true, rewrite: null,
  checklist: [
    { code: 'C1', criterion: null, judgment: passed ? 'PASS' : 'FAIL', excerpt: 'There is many trees', reason: 'Sai hòa hợp chủ vị.', fix: null, knowledgePointId: 'kp-1' },
    { code: 'C2', criterion: null, judgment: 'PASS', excerpt: null, reason: null, fix: null, knowledgePointId: 'kp-2' },
  ],
})

const decision = (overrides: Partial<ReviewSubmissionResult>): ReviewSubmissionResult => ({
  status: 'PENDING', stage: 'THEORY', passed: false, correctCount: 0, totalCount: 0, percent: 0, failedSets: 1, results: [],
  resumeLessonId: 'lesson-1', topicId: '', gamification: null, blocking: true, setPassed: false, ...overrides,
})

function renderFlow(review: ReviewDetail) {
  const props = {
    onConfirmTheory: vi.fn(), confirming: false, confirmError: null, onAdvance: vi.fn(), advancing: false, advanceError: null,
    onReload: vi.fn(), resumeTo: '/learn/lessons/lesson-1',
  }
  render(
    <MemoryRouter>
      <WritingReviewFlow review={review} {...props} />
    </MemoryRouter>,
  )
  return props
}

function write(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Câu trả lời của bạn' }), { target: { value: text } })
}

/** Writes the short answer and sends it to the AI through the cost dialog. */
async function gradeAnswer(label = 'Chấm bằng AI · 3 điểm', button = 'Nộp bài') {
  write(ANSWER)
  await userEvent.click(screen.getByRole('button', { name: button }))
  await userEvent.click(await screen.findByRole('button', { name: label }))
  await screen.findByRole('list', { name: LISTS })
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('Writing review reminder', () => {
  it('shows the theory and the learner\'s own failed sentence with why and how to fix it', () => {
    renderFlow(reminderReview)

    const failed = screen.getByRole('region', { name: 'Câu chưa đạt của bạn' })
    expect(within(failed).getByText('There is many trees')).toBeInTheDocument()
    expect(failed).toHaveTextContent('Vì sao chưa đạt: Sai hòa hợp chủ vị.')
    expect(failed).toHaveTextContent('Gợi ý sửa: There are many trees')
    expect(screen.getByText('Dùng There are với danh từ số nhiều.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('leaves the failed sentence out when the grade quoted none', () => {
    renderFlow({ ...reminderReview, writing: { attempt: null, failedSentence: null } })

    expect(screen.queryByRole('region', { name: 'Câu chưa đạt của bạn' })).not.toBeInTheDocument()
    expect(screen.getByText('Dùng There are với danh từ số nhiều.')).toBeInTheDocument()
  })

  it('opens the prompt only when the learner says they remember', async () => {
    const props = renderFlow(reminderReview)
    expect(props.onConfirmTheory).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Đã nhớ, viết bài mới' }))
    expect(props.onConfirmTheory).toHaveBeenCalledTimes(1)
  })

  it('shows why the step did not move on', () => {
    const props = {
      onConfirmTheory: vi.fn(), confirming: false, confirmError: 'Không mở được đề.', onAdvance: vi.fn(), advancing: false,
      advanceError: null, onReload: vi.fn(), resumeTo: '/learn',
    }
    render(<MemoryRouter><WritingReviewFlow review={reminderReview} {...props} /></MemoryRouter>)

    expect(screen.getByRole('alert')).toHaveTextContent('Không mở được đề.')
  })
})

describe('Writing review prompt', () => {
  it('shows the prompt, its chart, the word range, what is checked and the model answer', () => {
    renderFlow(practiceReview)

    expect(screen.getByRole('heading', { name: 'Viết ngắn · Viết lại câu' })).toBeInTheDocument()
    expect(screen.getByText('Rewrite with "There are": The city has many trees.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Biểu đồ cột' })).toHaveAttribute('src', 'https://img.test/chart.png')
    expect(screen.getByText('Từ 3 đến 8 từ')).toBeInTheDocument()
    const checklist = screen.getByRole('region', { name: 'Bài viết sẽ được kiểm tra' })
    expect(within(checklist).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Dùng đúng cấu trúc There are', 'Giữ nguyên nghĩa câu gốc',
    ])
    expect(screen.getByText('Bài mẫu')).toBeInTheDocument()
  })

  it('says every AI grading costs points and that the first essay decides the review', () => {
    renderFlow(practiceReview)

    expect(screen.getByText(/Mỗi lần chấm bằng AI mất 3 điểm \(Premium miễn phí\)/)).toBeInTheDocument()
    expect(screen.getByText(/Bài đầu tiên quyết định kết quả bài ôn/)).toBeInTheDocument()
  })

  it('opens submit only inside the word range', () => {
    renderFlow(practiceReview)
    const submit = screen.getByRole('button', { name: 'Nộp bài' })

    expect(submit).toBeDisabled()
    write('one two')
    expect(screen.getByText('Cần thêm 1 từ để nộp')).toBeInTheDocument()
    expect(submit).toBeDisabled()
    write('one two three')
    expect(submit).toBeEnabled()
    write('one two three four five six seven eight nine')
    expect(screen.getByText('Dài hơn giới hạn 1 từ')).toBeInTheDocument()
    expect(submit).toBeDisabled()
  })

  it('confirms the price first, then grades through the practice essay endpoint and shows the checklist result', async () => {
    api.submitPracticeEssay.mockResolvedValue(grade(true))
    renderFlow(practiceReview)
    write(ANSWER)
    await userEvent.click(screen.getByRole('button', { name: 'Nộp bài' }))

    const dialog = await screen.findByRole('dialog', { name: 'Chọn cách chấm bài' })
    expect(within(dialog).queryByRole('button', { name: 'Chọn giáo viên' })).not.toBeInTheDocument()
    expect(api.submitPracticeEssay).not.toHaveBeenCalled()
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Chấm bằng AI · 3 điểm' }))

    const items = within(await screen.findByRole('list', { name: LISTS })).getAllByRole('listitem')
    expect(api.submitPracticeEssay).toHaveBeenCalledWith('attempt-1', 'q-short', { requestId: expect.any(String), essayText: ANSWER })
    expect(items[0]).toHaveTextContent('Dùng đúng cấu trúc There are')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(api.submitReview).not.toHaveBeenCalled()
  })

  it('keeps the essay and says nothing was charged when grading is unavailable', async () => {
    api.submitPracticeEssay.mockRejectedValue(new ApiError(503, 'GRADING_UNAVAILABLE', 'busy'))
    renderFlow(practiceReview)
    write(ANSWER)
    await userEvent.click(screen.getByRole('button', { name: 'Nộp bài' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Chấm bằng AI · 3 điểm' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('chưa bị trừ điểm')
    expect(screen.getByRole('textbox', { name: 'Câu trả lời của bạn' })).toHaveValue(ANSWER)
  })

  it('reads a graded essay back on a later visit instead of asking for it again', async () => {
    api.getWritingSubmission.mockResolvedValue({ ...grade(false, 'sub-9'), essayText: ANSWER })
    const graded: PracticeEssay = { ...essay, latest: { id: 'sub-9', status: 'GRADED', overallBand: null, passed: false } }
    renderFlow({ ...practiceReview, writing: { attempt: { ...attempt, essays: [graded] }, failedSentence: null } })

    expect(await screen.findByRole('list', { name: LISTS })).toBeInTheDocument()
    expect(api.getWritingSubmission).toHaveBeenCalledWith('sub-9')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Chốt kết quả bài ôn' })).toBeEnabled()
  })
})

describe('Writing review decision', () => {
  it('hands the first graded essay in with the review set and no answers, and finishes on a pass', async () => {
    api.submitPracticeEssay.mockResolvedValue(grade(true))
    api.submitReview.mockResolvedValue(decision({ status: 'DONE', passed: true, failedSets: 0, setPassed: true }))
    renderFlow(practiceReview)
    await gradeAnswer()

    await userEvent.click(screen.getByRole('button', { name: 'Chốt kết quả bài ôn' }))

    expect(api.submitReview).toHaveBeenCalledWith('review-1', { requestId: expect.any(String), setId: 'set-1', answers: [] })
    expect(await screen.findByRole('heading', { name: 'Đạt, bài ôn đã hoàn thành' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Học tiếp' })).toHaveAttribute('href', '/learn/lessons/lesson-1')
    expect(screen.queryByRole('button', { name: 'Chốt kết quả bài ôn' })).not.toBeInTheDocument()
  })

  it('goes back to the reminder with a new prompt after a failed one', async () => {
    api.submitPracticeEssay.mockResolvedValue(grade(false))
    api.submitReview.mockResolvedValue(decision({}))
    const props = renderFlow(practiceReview)
    await gradeAnswer()
    await userEvent.click(screen.getByRole('button', { name: 'Chốt kết quả bài ôn' }))

    expect(await screen.findByRole('heading', { name: 'Chưa đạt, hãy thử một đề mới' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Xem lại phần nhắc và làm đề mới' }))
    expect(props.onAdvance).toHaveBeenCalledTimes(1)
  })

  it('says a blocking review became optional after two failed prompts', async () => {
    api.submitPracticeEssay.mockResolvedValue(grade(false))
    api.submitReview.mockResolvedValue(decision({ failedSets: 2, blocking: false }))
    renderFlow({ ...practiceReview, failedSets: 1 })
    await gradeAnswer()
    await userEvent.click(screen.getByRole('button', { name: 'Chốt kết quả bài ôn' }))

    expect(await screen.findByRole('heading', { name: 'Bài ôn chuyển sang tự chọn' })).toBeInTheDocument()
    expect(screen.getByText(/chưa đạt ở 2 đề/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Mở giỏ ôn' })).toHaveAttribute('href', '/learn/review-basket')
  })

  it('says an optional review was skipped', async () => {
    api.submitPracticeEssay.mockResolvedValue(grade(false))
    api.submitReview.mockResolvedValue(decision({ status: 'SKIPPED', failedSets: 2, blocking: false }))
    renderFlow({ ...practiceReview, blocking: false, failedSets: 1 })
    await gradeAnswer()
    await userEvent.click(screen.getByRole('button', { name: 'Chốt kết quả bài ôn' }))

    expect(await screen.findByRole('heading', { name: 'Đã bỏ qua bài ôn' })).toBeInTheDocument()
  })

  it('lets the learner rewrite for practice, pays again, and still decides on the first essay', async () => {
    api.submitPracticeEssay.mockResolvedValueOnce(grade(false)).mockResolvedValueOnce({ ...grade(true, 'sub-2'), countsForMastery: false })
    api.submitReview.mockResolvedValue(decision({}))
    renderFlow(practiceReview)
    await gradeAnswer()

    await userEvent.click(screen.getByRole('button', { name: 'Viết lại để luyện · 3 điểm' }))
    expect(screen.getByRole('textbox', { name: 'Câu trả lời của bạn' })).toHaveValue(ANSWER)
    write('There are many trees')
    await userEvent.click(screen.getByRole('button', { name: 'Nộp bản viết lại' }))

    const dialog = await screen.findByRole('dialog', { name: 'Xác nhận nộp bài' })
    expect(dialog).toHaveTextContent('không thay đổi kết quả bài ôn')
    expect(dialog).toHaveTextContent('mất 3 điểm')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Vẫn nộp bài · 3 điểm' }))

    await screen.findByText(/chỉ để luyện và nhận nhận xét, không tính vào mastery/)
    expect(api.submitPracticeEssay).toHaveBeenCalledTimes(2)
    expect(api.submitPracticeEssay.mock.calls[1][2]).toMatchObject({ essayText: 'There are many trees' })
    expect(api.submitPracticeEssay.mock.calls[0][2].requestId).not.toBe(api.submitPracticeEssay.mock.calls[1][2].requestId)
    expect(api.submitReview).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Chốt kết quả bài ôn' }))
    expect(api.submitReview).toHaveBeenCalledTimes(1)
  })

  it('shows why the review could not be decided, and reloads when the prompt was closed', async () => {
    api.submitPracticeEssay.mockResolvedValue(grade(true))
    api.submitReview.mockRejectedValue(new ApiError(409, 'REVIEW_SET_CLOSED', 'closed'))
    const props = renderFlow(practiceReview)
    await gradeAnswer()
    await userEvent.click(screen.getByRole('button', { name: 'Chốt kết quả bài ôn' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('đã được chốt hoặc đã đóng')
    expect(props.onReload).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Chốt kết quả bài ôn' })).toBeEnabled()
  })

  it('reuses the request id when handing in again after a failure', async () => {
    api.submitPracticeEssay.mockResolvedValue(grade(true))
    api.submitReview.mockRejectedValueOnce(new ApiError(500, 'SERVER_ERROR', 'down')).mockResolvedValue(decision({ status: 'DONE', passed: true }))
    renderFlow(practiceReview)
    await gradeAnswer()
    await userEvent.click(screen.getByRole('button', { name: 'Chốt kết quả bài ôn' }))
    await screen.findByRole('alert')
    await userEvent.click(screen.getByRole('button', { name: 'Chốt kết quả bài ôn' }))

    await screen.findByRole('heading', { name: 'Đạt, bài ôn đã hoàn thành' })
    const ids = api.submitReview.mock.calls.map((call) => call[1].requestId)
    expect(ids[0]).toBe(ids[1])
  })
})

describe('Writing review without a prompt', () => {
  it('offers a reload when the attempt has no short prompt', async () => {
    const props = renderFlow({ ...practiceReview, writing: { attempt: null, failedSentence: null } })

    await userEvent.click(screen.getByRole('button', { name: 'Tải lại' }))
    expect(props.onReload).toHaveBeenCalledTimes(1)
  })
})
