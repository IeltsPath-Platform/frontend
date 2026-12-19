import { act, fireEvent, render, screen, waitFor } from '@/test/render'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TopicTestResultPage } from './TopicTestResultPage'
import { ApiError } from '../api/apiError'

const api = vi.hoisted(() => ({ getCourseTestFeedback: vi.fn(), createCourseTestAssignment: vi.fn(), createAttempt: vi.fn(), getAttemptResult: vi.fn(), listTopics: vi.fn(), listCourses: vi.fn() }))
vi.mock('@/features/practice/writing/examinerReviewsApi', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/features/practice/writing/examinerReviewsApi')>(),
  getApprovedErrorTypes: async () => [{ code: 'TFNG_NG_AS_FALSE', name: 'Nhầm thông tin chưa nêu với thông tin sai' }],
}))
const grades = vi.hoisted(() => vi.fn())
vi.mock('../api', () => ({ learningApi: api }))
vi.mock('../placement/testGradesApi', () => ({ getTestGrades: grades }))
vi.mock('@/features/practice/writing/WritingResultPage', () => ({
  WritingResultDetail: ({ submission, reportSubject }: { submission: { essayText?: string }; reportSubject?: { subjectType: string; subjectId: string } }) => (
    <>
      <p>Detail of {submission.essayText}</p>
      {reportSubject ? <p>Reports {reportSubject.subjectType} {reportSubject.subjectId}</p> : null}
    </>
  ),
}))

const result = {
  attemptId: 'attempt-1', topicId: 'topic-1', packageCode: 'T-01', score: 1, maxScore: 2, percent: 50, passed: false,
  topicStatus: 'IN_PROGRESS', nextTopicId: null,
  items: [
    { itemId: 'item-1', number: 1, prompt: 'Pick one.', correct: true, yourAnswer: 'A' },
    { itemId: 'item-2', number: 2, prompt: 'Write about cities.', correct: false, yourAnswer: null },
  ],
}

function show(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/learn/tests/:attemptId" element={<p>Đã mở đề thi</p>} />
    <Route path="/learn/tests/:attemptId/result" element={<TopicTestResultPage />} />
  </Routes></MemoryRouter>)
}

describe('TopicTestResultPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getAttemptResult.mockResolvedValue(result)
    api.getCourseTestFeedback.mockResolvedValue({ courseId: 'course-1', topErrorCodes: [], reviewId: null })
    api.createCourseTestAssignment.mockResolvedValue({ packageVersionId: 'next-package' })
    api.createAttempt.mockResolvedValue({ id: 'next-attempt' })
    api.listTopics.mockResolvedValue([])
    api.listCourses.mockResolvedValue([])
    grades.mockResolvedValue({ speaking: null, writing: [
      { attemptItemId: 'item-2', submission: { submissionId: 'item-2', status: 'GRADED', overallBand: 5, essayText: 'Cities grow.' } },
    ] })
  })

  it('shows a partial result without a percentage or failure and opens the next topic', async () => {
    api.getAttemptResult.mockResolvedValue({ ...result, awaitingExaminer: true, percent: 100,
      items: [{ ...result.items[0] }, { ...result.items[1], correct: null, examinerReview: { status: 'PENDING' } }] })
    api.listTopics.mockResolvedValue([{ id: 'topic-1', status: 'COMPLETED' }, { id: 'topic-2', status: 'IN_PROGRESS' }])
    show('/learn/tests/attempt-1/result?topic=topic-1')
    expect(await screen.findByText('Đã nộp bài, một phần đang chờ giáo viên chấm')).toBeInTheDocument()
    expect(screen.getByText('Đang chờ giáo viên chấm')).toBeInTheDocument()
    expect(screen.queryByText(/100%/)).not.toBeInTheDocument()
    expect(screen.queryByText('Chưa đạt lần này')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Sang chặng tiếp theo/ })).toHaveAttribute('href', '/learn/topics/topic-2')
  })

  it('keeps a completed teacher review neutral until the other essays finish', async () => {
    api.getAttemptResult.mockResolvedValue({ ...result, awaitingExaminer: true,
      items: [{ ...result.items[1], correct: null, examinerReview: { status: 'DONE', band: 6.5, criteria: [], feedback: 'Đã chấm.' } }] })
    show('/learn/tests/attempt-1/result?course=course-1&practice=1')
    const message = await screen.findByText('Đã có nhận xét, đang chờ đủ điểm bài thi')
    expect(message.closest('li')).not.toHaveClass('is-wrong')
    expect(screen.getByText(/Xem nhận xét của giáo viên/)).toBeInTheDocument()
  })

  it('refreshes a pending result and stops polling once the complete grade arrives', async () => {
    const interval = vi.spyOn(window, 'setInterval')
    const clear = vi.spyOn(window, 'clearInterval')
    try {
      api.getAttemptResult.mockResolvedValueOnce({ ...result, awaitingExaminer: true, items: [] })
      const view = show('/learn/tests/attempt-1/result?course=course-1&practice=1')
      await screen.findByText('Đã nộp bài, một phần đang chờ giáo viên chấm')
      const poll = interval.mock.calls.find((call) => call[1] === 15_000)?.[0]
      expect(typeof poll).toBe('function')
      api.getAttemptResult.mockResolvedValue({ ...result, awaitingExaminer: false })
      await act(async () => { if (typeof poll === 'function') poll() })
      expect(await screen.findByText('Đã hoàn thành đề luyện theo mốc')).toBeInTheDocument()
      expect(clear).toHaveBeenCalled()
      view.unmount()
    } finally {
      interval.mockRestore()
      clear.mockRestore()
    }
  })

  it('shows no zero score when every essay is waiting', async () => {
    api.getAttemptResult.mockResolvedValue({ ...result, awaitingExaminer: true, percent: 0, score: 0, maxScore: 0,
      items: [{ ...result.items[1], correct: null, examinerReview: { status: 'PENDING' } }] })
    show('/learn/tests/attempt-1/result?course=course-1&practice=1')
    expect(await screen.findByText('Đã nộp bài, một phần đang chờ giáo viên chấm')).toBeInTheDocument()
    expect(screen.queryByText(/0%|0\/0/)).not.toBeInTheDocument()
    expect(screen.queryByText(/câu đã chấm đúng/)).not.toBeInTheDocument()
  })

  it('waits for the AI to grade handed-in essays and shows the result once it arrives', async () => {
    const interval = vi.spyOn(window, 'setInterval')
    try {
      api.getAttemptResult.mockRejectedValueOnce(new ApiError(404, 'NOT_FOUND', 'Không tìm thấy kết quả bài thi.'))
      const view = show('/learn/tests/attempt-1/result?topic=topic-1&essay=1')
      expect(await screen.findByRole('heading', { name: 'Bài đã nộp, AI đang chấm bài viết' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Về chặng học' })).toHaveAttribute('href', '/learn/topics/topic-1')
      await waitFor(() => expect(interval.mock.calls.some((call) => call[1] === 5_000)).toBe(true))
      const poll = interval.mock.calls.find((call) => call[1] === 5_000)?.[0]
      await act(async () => { if (typeof poll === 'function') poll() })
      expect((await screen.findAllByText(/50%/)).length).toBeGreaterThan(0)
      expect(screen.queryByText('Bài đã nộp, AI đang chấm bài viết')).not.toBeInTheDocument()
      view.unmount()
    } finally {
      interval.mockRestore()
    }
  })

  it('still reports a missing result as an error when no essay was handed in', async () => {
    api.getAttemptResult.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Không tìm thấy kết quả bài thi.'))
    show('/learn/tests/attempt-1/result?topic=topic-1')
    expect(await screen.findByRole('link', { name: 'Về lộ trình' })).toBeInTheDocument()
    expect(screen.queryByText('Bài đã nộp, AI đang chấm bài viết')).not.toBeInTheDocument()
  })

  it('shows a waiting page for a course result pending examiner grading', async () => {
    api.getAttemptResult.mockRejectedValue(new ApiError(404, 'RESULT_PENDING_EXAMINER', 'Bài đang chờ chấm.'))
    show('/learn/tests/attempt-1/result?course=course-1')
    expect(await screen.findByRole('heading', { name: 'Bài đã nộp và đang chờ giáo viên chấm' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Về khóa học' })).toHaveAttribute('href', '/learn/courses/course-1')
    expect(screen.queryByRole('button', { name: /Thử lại/ })).not.toBeInTheDocument()
  })

  it.each(['pending', 'completed', 'error'] as const)('preserves the examiner waiting page during a refresh ending in %s', async (outcome) => {
    const interval = vi.spyOn(window, 'setInterval')
    const clear = vi.spyOn(window, 'clearInterval')
    try {
      api.getAttemptResult.mockRejectedValueOnce(new ApiError(404, 'RESULT_PENDING_EXAMINER', 'Bài đang chờ chấm.'))
      const view = show('/learn/tests/attempt-1/result?course=course-1')
      const waiting = await screen.findByRole('heading', { name: 'Bài đã nộp và đang chờ giáo viên chấm' })
      // The poll is started by an effect that can run after the heading appears on a slow machine.
      await waitFor(() => expect(interval.mock.calls.some((call) => call[1] === 15_000)).toBe(true))
      const pollIndex = interval.mock.calls.findIndex((call) => call[1] === 15_000)
      const poll = interval.mock.calls[pollIndex]?.[0]
      const timer = interval.mock.results[pollIndex]?.value
      expect(typeof poll).toBe('function')
      let resolve!: (value: unknown) => void
      let reject!: (reason: unknown) => void
      api.getAttemptResult.mockImplementationOnce(() => new Promise((yes, no) => { resolve = yes; reject = no }))
      await act(async () => { if (typeof poll === 'function') poll() })
      expect(api.getAttemptResult).toHaveBeenCalledTimes(2)
      expect(waiting).toBeInTheDocument()
      expect(screen.queryByText('Đang chấm bài…')).not.toBeInTheDocument()
      await act(async () => {
        if (outcome === 'completed') resolve(result)
        else reject(outcome === 'pending'
          ? new ApiError(404, 'RESULT_PENDING_EXAMINER', 'Bài đang chờ chấm.')
          : new ApiError(503, 'SERVER_ERROR', 'Không tải được kết quả.'))
      })
      if (outcome === 'pending') {
        expect(waiting).toBeInTheDocument()
        expect(clear).not.toHaveBeenCalledWith(timer)
      } else {
        expect(waiting).not.toBeInTheDocument()
        expect(screen.getByText(outcome === 'completed' ? 'Chưa đạt lần này' : 'Máy chủ đang gặp sự cố hoặc mất kết nối. Hãy thử lại.')).toBeInTheDocument()
        expect(clear).toHaveBeenCalledWith(timer)
      }
      view.unmount()
    } finally {
      interval.mockRestore()
      clear.mockRestore()
    }
  })

  it('keeps the failed attempt score when a course has since been passed', async () => {
    api.getAttemptResult.mockResolvedValue({ ...result, topicId: '', items: [] })
    api.listCourses.mockResolvedValue([{ id: 'course-1', testStatus: 'PASSED' }])
    show('/learn/tests/attempt-1/result?course=course-1')

    expect(await screen.findByRole('heading', { name: 'Chưa đạt lần này' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Về khóa đã hoàn thành' })).toHaveAttribute('href', '/learn/courses/course-1')
    expect(screen.queryByRole('button', { name: 'Thi lại' })).not.toBeInTheDocument()
  })

  it.each([null, 'review-1'])('starts a new final directly with pending review %s', async (reviewId) => {
    api.getCourseTestFeedback.mockResolvedValue({ courseId: 'course-1', topErrorCodes: ['TFNG_NG_AS_FALSE'], reviewId })
    show('/learn/tests/attempt-1/result?course=course-1')
    expect(await screen.findByText('Nhầm thông tin chưa nêu với thông tin sai')).toBeInTheDocument()
    expect(api.getCourseTestFeedback).toHaveBeenCalledWith('attempt-1')
    if (reviewId) expect(screen.getByRole('link', { name: 'Ôn tập' })).toHaveAttribute('href', '/learn/reviews/review-1')
    else expect(screen.queryByRole('link', { name: 'Ôn tập' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Thi lại' }))
    expect(await screen.findByText('Đã mở đề thi')).toBeInTheDocument()
    expect(api.createCourseTestAssignment).toHaveBeenCalledWith('course-1')
    expect(api.createAttempt).toHaveBeenCalledWith(expect.objectContaining({ attemptType: 'COURSE_TEST', packageVersionId: 'next-package' }))
  })

  it('opens a failed final from a history link without query parameters', async () => {
    api.getAttemptResult.mockResolvedValue({ ...result, topicId: '' })
    show('/learn/tests/attempt-1/result')
    expect(await screen.findByRole('button', { name: 'Thi lại' })).toBeInTheDocument()
    expect(api.getCourseTestFeedback).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('heading', { name: 'Lỗi hay gặp' })).not.toBeInTheDocument()
  })

  it('shows the teacher criteria and feedback on a course test without the preview grade', async () => {
    api.getAttemptResult.mockResolvedValue({ ...result, items: [{ ...result.items[1], examinerReview: {
      status: 'DONE', band: 6.5, criteria: [{ criterion: 'TR', band: 6, comment: 'Phát triển ví dụ.' }], feedback: 'Lập luận rõ ràng.',
    } }] })
    show('/learn/tests/attempt-1/result?course=course-1')
    expect(await screen.findByText(/Xem nhận xét của giáo viên · band 6.5/)).toBeInTheDocument()
    expect(screen.getByText('Lập luận rõ ràng.')).toBeInTheDocument()
    expect(screen.getByText('Phát triển ví dụ.')).toBeInTheDocument()
    expect(grades).not.toHaveBeenCalled()
  })

  it('opens the practice Writing result under the essay question of a topic test', async () => {
    show('/learn/tests/attempt-1/result?topic=topic-1')

    expect(await screen.findByText(/Xem nhận xét chi tiết bài viết · band 5.0/)).toBeInTheDocument()
    expect(screen.getByText('Detail of Cities grow.')).toBeInTheDocument()
    expect(grades).toHaveBeenCalledWith('attempt-1')
  })

  it('reports an essay of a test by its attempt item, which is the id Learning keeps the grade under', async () => {
    show('/learn/tests/attempt-1/result?topic=topic-1')

    expect(await screen.findByText('Reports ASSESSMENT_ESSAY item-2')).toBeInTheDocument()
  })

  it('leaves the AI detail out of a course test, where the examiner grade counts', async () => {
    show('/learn/tests/attempt-1/result?course=course-1')

    expect(await screen.findByText('Chưa đạt lần này')).toBeInTheDocument()
    await waitFor(() => expect(api.getAttemptResult).toHaveBeenCalled())
    expect(grades).not.toHaveBeenCalled()
    expect(screen.queryByText(/Xem nhận xét chi tiết/)).not.toBeInTheDocument()
  })
})
