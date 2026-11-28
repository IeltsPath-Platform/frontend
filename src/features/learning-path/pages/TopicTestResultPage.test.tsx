import { render, screen, waitFor } from '@/test/render'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TopicTestResultPage } from './TopicTestResultPage'

const api = vi.hoisted(() => ({ getAttemptResult: vi.fn(), listTopics: vi.fn(), listCourses: vi.fn() }))
const grades = vi.hoisted(() => vi.fn())
vi.mock('../api', () => ({ learningApi: api }))
vi.mock('../placement/testGradesApi', () => ({ getTestGrades: grades }))
vi.mock('@/features/practice/writing/WritingResultPage', () => ({
  WritingResultDetail: ({ submission }: { submission: { essayText?: string } }) => <p>Detail of {submission.essayText}</p>,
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
  render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/learn/tests/:attemptId/result" element={<TopicTestResultPage />} />
  </Routes></MemoryRouter>)
}

describe('TopicTestResultPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getAttemptResult.mockResolvedValue(result)
    api.listTopics.mockResolvedValue([])
    api.listCourses.mockResolvedValue([])
    grades.mockResolvedValue({ speaking: null, writing: [
      { attemptItemId: 'item-2', submission: { submissionId: 'item-2', status: 'GRADED', overallBand: 5, essayText: 'Cities grow.' } },
    ] })
  })

  it('opens the practice Writing result under the essay question of a topic test', async () => {
    show('/learn/tests/attempt-1/result?topic=topic-1')

    expect(await screen.findByText(/Xem nhận xét chi tiết bài viết · band 5.0/)).toBeInTheDocument()
    expect(screen.getByText('Detail of Cities grow.')).toBeInTheDocument()
    expect(grades).toHaveBeenCalledWith('attempt-1')
  })

  it('leaves the AI detail out of a course test, where the examiner grade counts', async () => {
    show('/learn/tests/attempt-1/result?course=course-1')

    expect(await screen.findByText('Chưa đạt lần này')).toBeInTheDocument()
    await waitFor(() => expect(api.getAttemptResult).toHaveBeenCalled())
    expect(grades).not.toHaveBeenCalled()
    expect(screen.queryByText(/Xem nhận xét chi tiết/)).not.toBeInTheDocument()
  })
})
