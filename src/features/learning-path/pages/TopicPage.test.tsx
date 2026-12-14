import { render, screen } from '@/test/render'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/toast/ToastProvider'
import { ApiError } from '../api/apiError'
import { ApiErrorState } from '../components/PageState'
import { TopicPage } from './TopicPage'

const api = vi.hoisted(() => ({ getTopicLessons: vi.fn(), getLearnerTree: vi.fn(), getReviewBasket: vi.fn() }))
vi.mock('../api', () => ({ learningApi: api, toApiError: (error: unknown) => error }))

function topicData(status: 'IN_PROGRESS' | 'LOCKED') {
  return {
    topic: { id: 'topic-1', title: 'Đọc nền tảng', sequenceOrder: 2, status, skill: 'READING', course: { id: 'course-1', title: 'IELTS', bandLevel: 5 } },
    lessons: [{ id: 'lesson-1', title: 'Bài một', sortOrder: 1, status: 'LOCKED', estimatedMinutes: 10, lockedReason: null }],
    finalTest: { title: 'Kiểm tra chặng', testStatus: 'LOCKED', questionCount: 5, lastPercent: null },
    pendingReviews: [],
  }
}

const point = (name: string, tier: string, topicId: string) => ({ knowledgePointId: `id-${name}`, name, tier, topic: { topicId } })

function showTopic() {
  render(
    <MemoryRouter initialEntries={['/learn/topics/topic-1']}>
      <ToastProvider>
        <Routes><Route path="/learn/topics/:topicId" element={<TopicPage />} /></Routes>
      </ToastProvider>
    </MemoryRouter>,
  )
}

describe('TopicPage notices', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getTopicLessons.mockResolvedValue(topicData('IN_PROGRESS'))
    api.getLearnerTree.mockResolvedValue({ courseId: 'course-1', knowledgePoints: [] })
  })

  it('says that a chặng reached by its address is still locked', async () => {
    api.getTopicLessons.mockResolvedValue(topicData('LOCKED'))
    showTopic()

    expect(await screen.findByText('Chặng này đang bị khóa. Vui lòng hoàn thành chặng trước.')).toBeInTheDocument()
  })

  it('names the weak points of this chặng to practise before its test', async () => {
    api.getLearnerTree.mockResolvedValue({ courseId: 'course-1', knowledgePoints: [
      point('Câu chủ đề', 'PRIORITY', 'topic-1'), point('Ý chính', 'MAINTAIN', 'topic-1'), point('Liên kết', 'PRIORITY', 'topic-9'),
    ] })
    showTopic()

    expect(await screen.findByText('Hãy luyện thêm trước khi thi: Câu chủ đề')).toBeInTheDocument()
    expect(screen.queryByText('Chặng này đang bị khóa. Vui lòng hoàn thành chặng trước.')).not.toBeInTheDocument()
  })
})

describe('ApiErrorState', () => {
  beforeEach(() => vi.clearAllMocks())

  function showError(error: ApiError) {
    render(<MemoryRouter><ApiErrorState error={error} onRetry={() => {}} /></MemoryRouter>)
  }

  it('offers the way to unlock a paid lesson instead of a retry', () => {
    showError(new ApiError(403, 'PAYWALL', 'Vui lòng mở khóa kỹ năng này để truy cập bài học.'))

    expect(screen.getByRole('link', { name: 'Đến khóa học để mở khóa' })).toHaveAttribute('href', '/learn')
    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument()
  })

  it('names the knowledge point of the review that holds the lesson', async () => {
    api.getReviewBasket.mockResolvedValue({ required: [{ reviewId: 'review-1', name: 'Câu chủ đề' }], weak: [], consolidate: [], due: [] })
    showError(new ApiError(403, 'REVIEW_REQUIRED', 'Cần ôn.', {
      reviews: [{ reviewId: 'review-1', knowledgePointCode: 'KP', knowledgePointTitle: 'Bài ôn bắt buộc' }],
    }))

    expect(await screen.findByText('Làm xong bài ôn “Câu chủ đề” trước, bài học sẽ tự mở lại.')).toBeInTheDocument()
  })
})
