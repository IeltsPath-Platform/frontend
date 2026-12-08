import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/toast/ToastProvider'
import type { PracticeEssay, ReviewDetail } from '~types/learningPath'
import { learningApi } from '../api'
import { ReviewPage } from './ReviewPage'

vi.mock('../api', async () => ({
  ...await import('../api/apiError'),
  learningApi: {
    getReview: vi.fn(), getReviewBasket: vi.fn(), listTopics: vi.fn(), getHearts: vi.fn(), submitReview: vi.fn(), submitTheoryCheck: vi.fn(),
    submitPracticeEssay: vi.fn(), getWritingSubmission: vi.fn(),
  },
}))
vi.mock('@/features/study-time/StudyActivityTracker', () => ({ StudyActivityTracker: () => null }))
vi.mock('../components/useLessonGrading', () => ({
  useLessonGrading: () => ({ terms: null, access: { balance: 30, subscription: null }, cost: 3, premium: false, refresh: async () => ({ balance: 30, subscription: null }) }),
}))
vi.mock('../components/resources/LessonSummary', () => ({
  LessonSummary: ({ markdown }: { markdown: string | null }) => <div>{markdown}</div>,
}))

const essay: PracticeEssay = {
  id: 'q-short', number: 1, prompt: 'Rewrite with "There are": The city has many trees.', task: null, minWords: 3, maxWords: 8,
  passBand: null, short: true, format: 'REWRITE', checklist: [{ code: 'C1', criterion: 'Dùng đúng cấu trúc There are' }],
  images: [], sampleAnswer: null, latest: null,
}

const writingReview: ReviewDetail = {
  reviewId: 'rev-1', topicId: 'topic-1', status: 'PENDING', stage: 'THEORY',
  knowledgePoint: { code: 'KP', title: 'Ôn kiến thức' }, sourceLessonTitle: 'Bài học trước',
  theory: ['Dùng There are với danh từ số nhiều.'], set: null, failedSets: 0, maxFailedSets: 2, theoryReason: 'WRONG_IN_LESSON',
  resumeLessonId: 'lesson-1', blocking: true, triggerKind: 'WRITING_CRITERION',
  writing: { attempt: null, failedSentence: { excerpt: 'There is many trees', reason: 'Sai hòa hợp chủ vị.', fix: null } },
}

const practiceWritingReview: ReviewDetail = {
  ...writingReview, stage: 'PRACTICE',
  set: { setId: 'set-1', packageCode: 'package-', attemptNumber: 1, maxAttempts: 2, passage: { title: '', paragraphs: [] }, audio: null, questions: [] },
  writing: {
    attempt: { attemptId: 'attempt-1', packageId: 'package-1', packageVersionId: 'version-1', passage: null, audio: null, questions: [], essays: [essay] },
    failedSentence: null,
  },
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

describe('ReviewPage Writing review', () => {
  it('opens at the reminder and waits for the learner instead of opening the prompt by itself', async () => {
    renderReview(writingReview)

    expect(await screen.findByRole('heading', { name: 'Nhắc lại trước khi viết' })).toBeInTheDocument()
    expect(screen.getByText('There is many trees')).toBeInTheDocument()
    expect(learningApi.submitTheoryCheck).not.toHaveBeenCalled()
    expect(screen.queryByText(/Đang mở bộ câu hỏi ôn/)).not.toBeInTheDocument()
  })

  it('moves to the prompt through the theory check without answers, then reads the review again', async () => {
    vi.mocked(learningApi.submitTheoryCheck).mockResolvedValue({ reviewId: 'rev-1', correct: 0, total: 0, stage: 'PRACTICE', results: [] })
    renderReview(writingReview)

    await userEvent.click(await screen.findByRole('button', { name: 'Đã nhớ, viết bài mới' }))

    expect(learningApi.submitTheoryCheck).toHaveBeenCalledWith('rev-1', { requestId: expect.any(String), answers: [] })
    await waitFor(() => expect(learningApi.getReview).toHaveBeenCalledTimes(2))
  })

  it('shows the short prompt instead of a multiple-choice set at the practice stage', async () => {
    renderReview(practiceWritingReview)

    expect(await screen.findByRole('heading', { name: 'Viết ngắn · Viết lại câu' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Câu trả lời của bạn' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Bộ câu hỏi ôn' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Lý thuyết cần nhớ' })).not.toBeInTheDocument()
  })

  it('keeps the finished review outcome of a Writing review that is already done', async () => {
    renderReview({ ...writingReview, status: 'DONE', stage: 'PRACTICE' })

    expect(await screen.findByRole('heading', { name: 'Đã hoàn thành bài ôn' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Đã nhớ, viết bài mới' })).not.toBeInTheDocument()
  })
})
