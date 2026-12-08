import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Subscription } from '@/features/home/accessApi'
import { loadResultContext } from '@/features/practice/writing/writingText'
import type { EssayBlockData, EssayGrade } from '~types/learningPath'
import { ApiError } from '../api/apiError'
import { LessonWritingBlock } from './LessonWritingBlock'

const api = vi.hoisted(() => ({
  submit: vi.fn(), revise: vi.fn(), examiner: vi.fn(), read: vi.fn(), history: vi.fn(), terms: vi.fn(), access: vi.fn(),
}))

vi.mock('../api/lessonWritingApi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  submitLessonEssay: api.submit,
  reviseLessonEssay: api.revise,
  submitLessonEssayToExaminer: api.examiner,
  getLessonEssay: api.read,
  getLessonEssayHistory: api.history,
}))

vi.mock('@/features/practice/writing/writingApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/practice/writing/writingApi')>()),
  getGradingTerms: api.terms,
}))

vi.mock('@/features/practice/writing/useWritingWallet', () => ({ useWritingWallet: () => ({ checkAccess: api.access }) }))
vi.mock('@/features/ai-result-report/ReportAiResult', () => ({ ReportAiResult: () => null }))
vi.mock('@/features/practice/writing/useExaminerChoices', () => ({
  useExaminerChoices: () => ({
    status: 'ready',
    examiners: [{ id: 'examiner-1', displayName: 'Examiner 1', avatarUrl: null, bio: null, ieltsBand: 8, certificates: [], acceptingSubmissions: true }],
    full: new Set<string>(),
    backlog: new Set<string>(),
  }),
}))

const PREMIUM = { planCode: 'PREMIUM', status: 'ACTIVE', endsAt: null, remainingCredits: 2 } as unknown as Subscription

const SHORT: EssayBlockData = {
  id: 'block-short', sortOrder: 1, type: 'ESSAY', questionVersionId: 'q-short', prompt: 'Rewrite with "There are": The city has many trees.',
  task: 'SHORT', format: 'REWRITE', minWords: 3, maxWords: 8, passBand: null,
  checklist: [{ code: 'C1', criterion: 'Dùng đúng cấu trúc There are' }, { code: 'C2', criterion: 'Giữ nguyên nghĩa câu gốc' }],
  images: [], sampleAnswer: null, latest: null,
}

const ESSAY: EssayBlockData = {
  ...SHORT, id: 'block-essay', questionVersionId: 'q-essay', prompt: 'Some people think cities need more trees. Discuss.',
  task: 'TASK_2', format: null, minWords: 250, maxWords: null, passBand: 6, checklist: [],
}

const SHORT_GRADE: EssayGrade = {
  submissionId: 'sub-1', status: 'GRADED', wordCount: 4, overallBand: null, passed: false, criteria: [], corrections: [], studyPoints: [],
  summary: null, pointsCharged: 3, sampleAnswer: null, countsForMastery: true, rewrite: 'There are many trees in the city.',
  checklist: [
    { code: 'C1', criterion: null, judgment: 'FAIL', excerpt: 'There is many trees', reason: 'Sai sự hòa hợp chủ vị.', fix: 'There are many trees', knowledgePointId: 'kp-1' },
    { code: 'C2', criterion: null, judgment: 'NOT_ASSESSED', excerpt: null, reason: null, fix: null, knowledgePointId: 'kp-2' },
  ],
}

const ESSAY_GRADE: EssayGrade = {
  submissionId: 'sub-5', status: 'GRADED', wordCount: 260, overallBand: 6.5, passed: true, summary: 'Bài rõ ý.', pointsCharged: 3, sampleAnswer: null,
  criteria: [{ code: 'TR', band: 6.5, strengths: ['Trả lời đủ ý'], improvements: [] }], corrections: [], studyPoints: [],
}

/** Long enough for the server's essay minimum, so the teacher can be picked. */
const TEXT = Array.from({ length: 60 }, (_, index) => `word${index}`).join(' ')
const ANSWER = 'There is many trees'

const LISTS = 'Kết quả theo từng mục kiểm tra'

function renderBlock(block: EssayBlockData = SHORT) {
  const onChanged = vi.fn()
  render(
    <MemoryRouter>
      <LessonWritingBlock block={block} lessonId="lesson-1" onChanged={onChanged} />
    </MemoryRouter>,
  )
  return onChanged
}

function write(text: string, name = 'Câu trả lời của bạn') {
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value: text } })
}

async function pressSubmit(label = 'Nộp bài') {
  await userEvent.click(screen.getByRole('button', { name: label }))
}

/** Writes the short answer and sends it to the AI through the choice dialog. */
async function gradeShortAnswer(label = 'Chấm bằng AI · 3 điểm') {
  write(ANSWER)
  await pressSubmit()
  await userEvent.click(await screen.findByRole('button', { name: label }))
  await screen.findByRole('list', { name: LISTS })
}

beforeEach(() => {
  vi.resetAllMocks()
  window.localStorage.clear() // unsent essays are kept there between visits
  api.terms.mockResolvedValue({ pointCost: 3, minWords: 50, maxWords: 1200 })
  api.access.mockResolvedValue({ balance: 30, subscription: null })
  api.history.mockResolvedValue({ canRevise: true, reviseFromSubmissionId: 'sub-1', revisionsLeft: 3 })
})

describe('short writing block before writing', () => {
  it('shows the kind of task, the word range and what will be checked', () => {
    renderBlock()

    expect(screen.getByRole('heading', { name: 'Viết ngắn · Viết lại câu' })).toBeInTheDocument()
    expect(screen.getByText('Chưa viết')).toBeInTheDocument()
    expect(screen.getByText('Từ 3 đến 8 từ')).toBeInTheDocument()
    const checklist = screen.getByRole('region', { name: 'Bài viết sẽ được kiểm tra' })
    expect(within(checklist).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Dùng đúng cấu trúc There are', 'Giữ nguyên nghĩa câu gốc',
    ])
    expect(screen.getByRole('button', { name: 'Nộp bài' })).toBeDisabled()
  })

  it('opens submit only inside the word range and says how far off the answer is', () => {
    renderBlock()
    const submit = screen.getByRole('button', { name: 'Nộp bài' })

    write('one two')
    expect(screen.getByText('Số từ: 2')).toBeInTheDocument()
    expect(screen.getByText('Cần thêm 1 từ để nộp')).toBeInTheDocument()
    expect(submit).toBeDisabled()

    write('one two three')
    expect(submit).toBeEnabled()
    expect(screen.queryByText(/Cần thêm/)).not.toBeInTheDocument()

    write('one two three four five six seven eight nine')
    expect(screen.getByText('Dài hơn giới hạn 1 từ')).toBeInTheDocument()
    expect(submit).toBeDisabled()
  })
})

describe('short writing block: choosing the grader', () => {
  it('shows the price before anything is sent, offers the AI and a teacher that needs Premium, and does not warn on a first answer', async () => {
    renderBlock()
    write(ANSWER)
    await pressSubmit()

    const dialog = await screen.findByRole('dialog', { name: 'Chọn cách chấm bài' })
    expect(await within(dialog).findByRole('button', { name: 'Chấm bằng AI · 3 điểm' })).toBeInTheDocument()
    expect(await within(dialog).findByText('Cần gói Premium để gửi giáo viên chấm.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Chọn giáo viên' })).toBeDisabled()
    expect(within(dialog).queryByText(/không tính vào mastery/)).not.toBeInTheDocument()
    expect(api.submit).not.toHaveBeenCalled()
  })

  it('lets a Premium learner choose a teacher for a short answer, and says the AI is free', async () => {
    api.access.mockResolvedValue({ balance: 0, subscription: PREMIUM })
    renderBlock()
    write(ANSWER)
    await pressSubmit()

    const dialog = await screen.findByRole('dialog', { name: 'Chọn cách chấm bài' })
    expect(await within(dialog).findByRole('button', { name: 'Chấm bằng AI · Miễn phí' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Chọn giáo viên' })).toBeEnabled()
  })

  it('sends nothing when the learner closes the dialog', async () => {
    renderBlock()
    write(ANSWER)
    await pressSubmit()
    const dialog = await screen.findByRole('dialog', { name: 'Chọn cách chấm bài' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }))

    expect(api.submit).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'Câu trả lời của bạn' })).toHaveValue(ANSWER)
  })
})

describe('short writing block: the result', () => {
  it('grades the answer, lists the items without a band, and tells the page', async () => {
    api.submit.mockResolvedValue(SHORT_GRADE)
    const onChanged = renderBlock()
    await gradeShortAnswer()

    expect(api.submit).toHaveBeenCalledWith('lesson-1', 'block-short', { requestId: expect.any(String), essayText: ANSWER })
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Đã chấm')).toBeInTheDocument()
    const items = within(screen.getByRole('list', { name: LISTS })).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Dùng đúng cấu trúc There are')
    expect(items[0]).toHaveTextContent('Chưa đạt')
    expect(items[1]).toHaveTextContent('Chưa xác định')
    expect(screen.getByRole('heading', { name: 'Bản viết lại gợi ý' })).toBeInTheDocument()
    expect(screen.queryByText('Band tổng')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('reads a graded answer back on a later visit, with its text and result', async () => {
    api.read.mockResolvedValue({ ...SHORT_GRADE, essayText: ANSWER })
    renderBlock({ ...SHORT, latest: { id: 'sub-9', status: 'GRADED', overallBand: null, passed: false } })

    expect(await screen.findByRole('list', { name: LISTS })).toBeInTheDocument()
    expect(api.read).toHaveBeenCalledWith('sub-9')
    expect(screen.getByText('Đã chấm')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('shows an answer that is being graded as such and does not open the editor over it', () => {
    api.read.mockReturnValue(new Promise(() => undefined))
    renderBlock({ ...SHORT, latest: { id: 'sub-3', status: 'GRADING', overallBand: null, passed: null } })

    expect(screen.getByText('Đang chấm')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('shows what went wrong when the points are short, and keeps the answer to send again', async () => {
    api.submit.mockRejectedValue(new ApiError(402, 'INSUFFICIENT_POINTS', 'No points'))
    const onChanged = renderBlock()
    write(ANSWER)
    await pressSubmit()
    await userEvent.click(await screen.findByRole('button', { name: 'Chấm bằng AI · 3 điểm' }))

    expect(await screen.findByText(/Bạn chưa đủ điểm để chấm bài viết này/)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Câu trả lời của bạn' })).toHaveValue(ANSWER)
    expect(screen.getByRole('button', { name: 'Nộp bài' })).toBeEnabled()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('keeps one request id for the same answer, so sending again is graded once', async () => {
    api.submit.mockRejectedValueOnce(new ApiError(503, 'GRADING_UNAVAILABLE', 'Busy')).mockResolvedValueOnce(SHORT_GRADE)
    renderBlock()
    write(ANSWER)
    await pressSubmit()
    await userEvent.click(await screen.findByRole('button', { name: 'Chấm bằng AI · 3 điểm' }))
    await screen.findByText(/Hệ thống chấm bài đang bận/)
    await pressSubmit()
    await userEvent.click(await screen.findByRole('button', { name: 'Chấm bằng AI · 3 điểm' }))
    await screen.findByRole('list', { name: LISTS })

    const ids = api.submit.mock.calls.map((call) => call[2].requestId)
    expect(ids).toHaveLength(2)
    expect(ids[0]).toBe(ids[1])
  })
})

describe('short writing block: revising', () => {
  it('shows the price on the revise button and the revisions left', async () => {
    api.submit.mockResolvedValue(SHORT_GRADE)
    renderBlock()
    await gradeShortAnswer()

    expect(await screen.findByRole('button', { name: 'Sửa bài · 3 điểm' })).toBeInTheDocument()
    expect(screen.getByText(/Còn 3 lượt sửa/)).toBeInTheDocument()
  })

  it('hides the revise button once the revisions are used up', async () => {
    api.history.mockResolvedValue({ canRevise: false, reviseFromSubmissionId: 'sub-1', revisionsLeft: 0 })
    api.submit.mockResolvedValue(SHORT_GRADE)
    renderBlock()
    await gradeShortAnswer()

    expect(await screen.findByText('Bạn đã dùng hết lượt sửa của bài này.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Sửa bài/ })).not.toBeInTheDocument()
  })

  it('asks for confirmation before a revision, which costs points and does not count for mastery', async () => {
    api.submit.mockResolvedValue(SHORT_GRADE)
    api.revise.mockResolvedValue({ ...SHORT_GRADE, submissionId: 'sub-2', countsForMastery: false, passed: true })
    renderBlock()
    await gradeShortAnswer()

    await userEvent.click(await screen.findByRole('button', { name: 'Sửa bài · 3 điểm' }))
    expect(screen.getByRole('textbox', { name: 'Câu trả lời của bạn' })).toHaveValue(ANSWER)
    write('There are many trees')
    await pressSubmit('Nộp bản sửa')

    const dialog = await screen.findByRole('dialog', { name: 'Xác nhận nộp bài' })
    expect(within(dialog).getByText('Bài này mất 3 điểm và không tính vào mastery — chỉ để luyện và nhận nhận xét.')).toBeInTheDocument()
    // A rewrite is graded by the AI only.
    expect(within(dialog).queryByRole('button', { name: 'Chọn giáo viên' })).not.toBeInTheDocument()
    expect(api.revise).not.toHaveBeenCalled()

    await userEvent.click(await within(dialog).findByRole('button', { name: 'Vẫn nộp bài · 3 điểm' }))
    expect(await screen.findByText('Lần chấm này chỉ để luyện và nhận nhận xét, không tính vào mastery.')).toBeInTheDocument()
    expect(api.revise).toHaveBeenCalledWith('sub-1', { requestId: expect.any(String), essayText: 'There are many trees' })
    expect(api.submit).toHaveBeenCalledTimes(1)
  })

  it('spends nothing when the learner backs out of the confirmation', async () => {
    api.submit.mockResolvedValue(SHORT_GRADE)
    renderBlock()
    await gradeShortAnswer()

    await userEvent.click(await screen.findByRole('button', { name: 'Sửa bài · 3 điểm' }))
    write('There are many trees')
    await pressSubmit('Nộp bản sửa')
    const dialog = await screen.findByRole('dialog', { name: 'Xác nhận nộp bài' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }))

    expect(api.revise).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'Câu trả lời của bạn' })).toHaveValue('There are many trees')
  })

  it('leaves out the cost wording for a Premium learner', async () => {
    api.access.mockResolvedValue({ balance: 0, subscription: PREMIUM })
    api.submit.mockResolvedValue(SHORT_GRADE)
    api.revise.mockResolvedValue({ ...SHORT_GRADE, submissionId: 'sub-2', countsForMastery: false })
    renderBlock()
    await gradeShortAnswer('Chấm bằng AI · Miễn phí')

    await userEvent.click(await screen.findByRole('button', { name: 'Sửa bài · Miễn phí' }))
    write('There are many trees')
    await pressSubmit('Nộp bản sửa')

    const dialog = await screen.findByRole('dialog', { name: 'Xác nhận nộp bài' })
    expect(within(dialog).getByText('Bài này không tính vào mastery — chỉ để luyện và nhận nhận xét.')).toBeInTheDocument()
    expect(within(dialog).queryByText(/mất .* điểm/)).not.toBeInTheDocument()
    expect(await within(dialog).findByRole('button', { name: 'Vẫn nộp bài · Miễn phí' })).toBeInTheDocument()
  })

  it('says the revision limit was reached when the server refuses another one', async () => {
    api.submit.mockResolvedValue(SHORT_GRADE)
    api.revise.mockRejectedValue(new ApiError(409, 'REVISION_LIMIT', 'Limit'))
    renderBlock()
    await gradeShortAnswer()

    await userEvent.click(await screen.findByRole('button', { name: 'Sửa bài · 3 điểm' }))
    write('There are many trees')
    await pressSubmit('Nộp bản sửa')
    await userEvent.click(await screen.findByRole('button', { name: 'Vẫn nộp bài · 3 điểm' }))

    expect(await screen.findByText('Bạn đã dùng hết 3 lượt sửa của bài này.')).toBeInTheDocument()
  })
})

describe('whole essay block', () => {
  it('keeps its four parts and the band result', async () => {
    api.submit.mockResolvedValue(ESSAY_GRADE)
    renderBlock(ESSAY)

    expect(screen.getByRole('heading', { name: 'Viết cả bài · Task 2' })).toBeInTheDocument()
    expect(screen.getByText('Tối thiểu 250 từ')).toBeInTheDocument()
    expect(screen.getByText('Đạt từ band 6.0')).toBeInTheDocument()
    expect(screen.getAllByRole('textbox').map((box) => box.id)).toHaveLength(4)
    expect(screen.queryByRole('region', { name: 'Bài viết sẽ được kiểm tra' })).not.toBeInTheDocument()

    write(TEXT, 'Introduction')
    await pressSubmit()
    await userEvent.click(await screen.findByRole('button', { name: 'Chấm bằng AI · 3 điểm' }))

    expect(await screen.findByText('Band tổng')).toBeInTheDocument()
    expect(screen.getByText('6.5', { selector: 'p' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: LISTS })).not.toBeInTheDocument()
    expect(api.submit).toHaveBeenCalledWith('lesson-1', 'block-essay', { requestId: expect.any(String), essayText: TEXT })
  })
})

describe('whole essay block: sending to an examiner', () => {
  async function chooseTeacher() {
    write(TEXT, 'Introduction')
    await pressSubmit()
    await userEvent.click(await screen.findByRole('button', { name: 'Chọn giáo viên' }))
    await userEvent.click(await screen.findByRole('radio', { name: /Examiner 1/ }))
  }

  beforeEach(() => {
    api.access.mockResolvedValue({ balance: 30, subscription: PREMIUM })
  })

  it('sends the essay to the chosen examiner, then waits for them', async () => {
    api.examiner.mockResolvedValue({ submissionId: 'sub-9', status: 'AWAITING_EXAMINER' })
    const onChanged = renderBlock(ESSAY)

    await chooseTeacher()
    await userEvent.click(screen.getByRole('button', { name: /Gửi cho Examiner 1/ }))

    expect(api.examiner).toHaveBeenCalledWith('lesson-1', 'block-essay', {
      requestId: expect.any(String), essayText: TEXT, examinerId: 'examiner-1',
    })
    expect(api.submit).not.toHaveBeenCalled()
    expect(await screen.findByText('Chờ giám khảo')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Xem bài đã gửi' })).toHaveAttribute('href', '/practice/writing/submissions/sub-9/result')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('says why the examiner could not take the essay and leaves it to be sent again', async () => {
    api.examiner.mockRejectedValue(new ApiError(409, 'EXAMINER_UNAVAILABLE', 'Full'))
    renderBlock(ESSAY)

    await chooseTeacher()
    await userEvent.click(screen.getByRole('button', { name: /Gửi cho Examiner 1/ }))

    expect(await screen.findByText(/Hãy chọn giáo viên khác/)).toBeInTheDocument()
    expect(screen.queryByText('Chờ giám khảo')).not.toBeInTheDocument()
  })

  it('shows an essay sent on an earlier visit as waiting for the examiner, without an editor', () => {
    renderBlock({ ...ESSAY, latest: { id: 'sub-7', status: 'AWAITING_EXAMINER', overallBand: null, passed: null } })

    expect(screen.getByText('Chờ giám khảo')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Xem bài đã gửi' })).toHaveAttribute('href', '/practice/writing/submissions/sub-7/result')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(api.read).not.toHaveBeenCalled()
  })
})

describe('short writing block: sending to an examiner', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    api.access.mockResolvedValue({ balance: 30, subscription: PREMIUM })
  })

  it('sends a short answer inside its own word range to the chosen teacher, then waits for them', async () => {
    api.examiner.mockResolvedValue({ submissionId: 'sub-11', status: 'AWAITING_EXAMINER' })
    const onChanged = renderBlock()
    write(ANSWER)
    await pressSubmit()
    await userEvent.click(await screen.findByRole('button', { name: 'Chọn giáo viên' }))
    await userEvent.click(await screen.findByRole('radio', { name: /Examiner 1/ }))
    // The word minimum of a whole essay does not apply to a four-word answer.
    expect(screen.queryByText(/Cần ít nhất/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Gửi cho Examiner 1/ }))

    expect(api.examiner).toHaveBeenCalledWith('lesson-1', 'block-short', { requestId: expect.any(String), essayText: ANSWER, examinerId: 'examiner-1' })
    expect(api.submit).not.toHaveBeenCalled()
    expect(await screen.findByText('Chờ giám khảo')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('keeps the wording of the items for the result page when the learner opens the sent answer', async () => {
    api.examiner.mockResolvedValue({ submissionId: 'sub-11', status: 'AWAITING_EXAMINER' })
    renderBlock()
    write(ANSWER)
    await pressSubmit()
    await userEvent.click(await screen.findByRole('button', { name: 'Chọn giáo viên' }))
    await userEvent.click(await screen.findByRole('radio', { name: /Examiner 1/ }))
    await userEvent.click(screen.getByRole('button', { name: /Gửi cho Examiner 1/ }))
    const link = await screen.findByRole('link', { name: 'Xem bài đã gửi' })
    expect(link).toHaveAttribute('href', '/practice/writing/submissions/sub-11/result')

    await userEvent.click(link)

    expect(loadResultContext('sub-11')).toMatchObject({ title: 'Viết ngắn · Viết lại câu', checklist: SHORT.checklist })
  })

  it('does the same for a short answer sent on an earlier visit, and stores nothing for a whole essay', async () => {
    const first = render(
      <MemoryRouter>
        <LessonWritingBlock block={{ ...SHORT, latest: { id: 'sub-12', status: 'AWAITING_EXAMINER', overallBand: null, passed: null } }} lessonId="lesson-1" onChanged={vi.fn()} />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('link', { name: 'Xem bài đã gửi' }))
    expect(loadResultContext('sub-12')?.checklist).toEqual(SHORT.checklist)
    first.unmount()

    renderBlock({ ...ESSAY, latest: { id: 'sub-13', status: 'AWAITING_EXAMINER', overallBand: null, passed: null } })
    await userEvent.click(screen.getByRole('link', { name: 'Xem bài đã gửi' }))
    expect(loadResultContext('sub-13')).toBeNull()
  })
})
