import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/toast/ToastProvider'
import type { ReviewDetail } from '~types/learningPath'
import { learningApi } from '../api'
import { ReviewPage } from './ReviewPage'

vi.mock('../api', async () => ({
  ...await import('../api/apiError'),
  learningApi: {
    getReview: vi.fn(), getReviewBasket: vi.fn(), listTopics: vi.fn(), getHearts: vi.fn(), submitReview: vi.fn(), submitTheoryCheck: vi.fn(),
  },
}))
vi.mock('@/features/study-time/StudyActivityTracker', () => ({ StudyActivityTracker: () => null }))

const theoryReview: ReviewDetail = {
  reviewId: 'rev-1', topicId: 'topic-1', status: 'PENDING', stage: 'THEORY',
  knowledgePoint: { code: 'TFNG', title: 'False và Not Given' },
  sourceLessonTitle: 'Bài học trước', theory: ['False là bài nói ngược lại; Not Given là bài không nói tới.'],
  quickCheck: [{ id: 'q1', number: 1, prompt: 'The text says nothing about it.', options: [{ value: 'TRUE', label: 'True' }, { value: 'NOT_GIVEN', label: 'Not Given' }] }],
  set: null, failedSets: 0, maxFailedSets: 3, theoryReason: null, resumeLessonId: 'lesson-1',
}

function renderReview(detail: ReviewDetail) {
  vi.mocked(learningApi.getReview).mockResolvedValue(detail)
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/learn/reviews/rev-1']}>
        <Routes><Route path="/learn/reviews/:reviewId" element={<ReviewPage />} /></Routes>
      </MemoryRouter>
    </ToastProvider>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('ResizeObserver', class { observe() {}; disconnect() {}; unobserve() {} })
  vi.mocked(learningApi.listTopics).mockResolvedValue([])
  vi.mocked(learningApi.getReviewBasket).mockResolvedValue({ required: [], weak: [], consolidate: [], due: [] })
  vi.mocked(learningApi.getHearts).mockResolvedValue({ hearts: 3, maxHearts: 5, nextHeartAt: null, refillCost: 5 })
})

describe('ReviewPage theory step', () => {
  it('asks the quick check, shows the answers, then moves on only when the learner chooses to', async () => {
    vi.mocked(learningApi.submitTheoryCheck).mockResolvedValue({
      reviewId: 'rev-1', correct: 1, total: 1, stage: 'PRACTICE',
      results: [{ questionId: 'q1', correct: true, correctAnswer: 'NOT_GIVEN', explanation: 'Bài không nói tới.' }],
    })
    renderReview(theoryReview)

    await screen.findByRole('heading', { name: 'Kiểm tra nhanh' })
    expect(learningApi.submitTheoryCheck).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('radio', { name: 'Not Given' }))
    await userEvent.click(screen.getByRole('button', { name: 'Nộp' }))

    expect(learningApi.submitTheoryCheck).toHaveBeenCalledWith('rev-1', {
      requestId: expect.any(String), answers: [{ questionId: 'q1', answer: 'NOT_GIVEN' }],
    })
    const next = await screen.findByRole('button', { name: /Tiếp tục luyện ôn/ })
    expect(learningApi.getReview).toHaveBeenCalledTimes(1)
    await userEvent.click(next)
    await waitFor(() => expect(learningApi.getReview).toHaveBeenCalledTimes(2))
  })

  it('only asks to confirm the theory when the step has no quick check, and never confirms on its own', async () => {
    vi.mocked(learningApi.submitTheoryCheck).mockResolvedValue({ reviewId: 'rev-1', correct: 0, total: 0, stage: 'PRACTICE', results: [] })
    renderReview({ ...theoryReview, quickCheck: [] })

    const confirm = await screen.findByRole('button', { name: 'Tiếp tục luyện ôn' })
    expect(screen.getByText('Xác nhận đã đọc lý thuyết để sang bước luyện tập.')).toBeInTheDocument()
    expect(learningApi.submitTheoryCheck).not.toHaveBeenCalled()

    await userEvent.click(confirm)
    expect(learningApi.submitTheoryCheck).toHaveBeenCalledWith('rev-1', { requestId: expect.any(String), answers: [] })
  })
})
