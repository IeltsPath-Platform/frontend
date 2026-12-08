import { render, screen } from '@testing-library/react'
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

const cancelled: ReviewDetail = {
  reviewId: 'rev-1', topicId: 'topic-1', status: 'CANCELLED', stage: 'PRACTICE',
  knowledgePoint: { code: 'WRITING_TR', title: 'Phát triển ý trong bài viết' },
  sourceLessonTitle: 'Bài học trước', theory: [], set: null,
  failedSets: 0, maxFailedSets: 3, theoryReason: null, resumeLessonId: 'lesson-1', blocking: false,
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

describe('ReviewPage for a cancelled review', () => {
  it('says the review was cancelled and offers only the way back to learning', async () => {
    renderReview(cancelled)

    const outcome = await screen.findByRole('status', { name: 'Đã hủy bài ôn' })
    expect(outcome).toHaveTextContent('đã bị hủy vì kết quả chấm AI')
    expect(screen.getByRole('link', { name: /Học tiếp/ })).toBeInTheDocument()
  })

  it('shows no questions, no theory gate and no pending-review notices', async () => {
    renderReview(cancelled)

    await screen.findByRole('heading', { name: 'Đã hủy bài ôn' })
    expect(screen.queryByRole('button', { name: /Nộp bài|Nộp/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Số bộ chưa đạt/)).not.toBeInTheDocument()
    expect(screen.queryByText('Đã hoàn thành bài ôn')).not.toBeInTheDocument()
    expect(screen.queryByText('Đã bỏ qua bài ôn')).not.toBeInTheDocument()
  })
})
