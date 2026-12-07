import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EssayBlockData, LessonDetail } from '~types/learningPath'
import { ApiError } from '../api'
import { LessonView } from './LessonPage'

const { getLessonResources, getTopicLessons, getLessonPracticeSets, getPendingReviews, completeLesson } = vi.hoisted(() => ({
  getLessonResources: vi.fn(), getTopicLessons: vi.fn(), getLessonPracticeSets: vi.fn(), getPendingReviews: vi.fn(),
  completeLesson: vi.fn(),
}))

vi.mock('../api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api')>()),
  learningApi: { getLessonResources, getTopicLessons, getLessonPracticeSets, getPendingReviews, completeLesson },
}))
vi.mock('@/features/study-time/StudyActivityTracker', () => ({ StudyActivityTracker: () => null }))
vi.mock('../components/LessonExercises', () => ({ LessonExercises: () => <p>Khu vực bài viết</p> }))

const essay = (latestStatus: string | null): EssayBlockData => ({
  id: 'essay-1', sortOrder: 2, type: 'ESSAY', questionVersionId: 'q1', prompt: 'Rewrite the sentence.', task: 'SHORT', format: 'REWRITE',
  minWords: 3, maxWords: 20, passBand: null, checklist: [{ code: 'C1', criterion: 'Dùng đúng thì' }], images: [], sampleAnswer: null,
  latest: latestStatus ? { id: 'sub-1', status: latestStatus, overallBand: null, passed: null } : null,
})

function lessonWith(blocks: LessonDetail['blocks']): LessonDetail {
  return {
    id: 'lesson-1', topicId: 'topic-1', topicTitle: 'Trees: Writing', title: 'Trees in the city', sortOrder: 1,
    status: 'AVAILABLE', nextLessonId: null, pendingReviews: [], blocks,
  }
}

function topic(skill: string, practiceStatus: 'LOCKED' | 'REQUIRED' | 'PASSED' = 'PASSED') {
  return {
    topic: { course: null, skill },
    lessons: [{ id: 'lesson-1', code: 'L1', title: 'Trees in the city', sortOrder: 1, status: 'AVAILABLE', practiceStatus, practicePassReason: null }],
  }
}

function renderLesson(lesson: LessonDetail, view = 'summary') {
  const onLessonChanged = vi.fn()
  render(
    <MemoryRouter initialEntries={[`/learn/lessons/lesson-1?view=${view}`]}>
      <LessonView lesson={lesson} onLessonChanged={onLessonChanged} />
    </MemoryRouter>,
  )
  return onLessonChanged
}

beforeEach(() => {
  vi.clearAllMocks()
  getLessonResources.mockResolvedValue({ slides: [], documents: [], summaryMarkdown: null })
  getPendingReviews.mockResolvedValue([])
  completeLesson.mockResolvedValue({ lessonId: 'lesson-1', nextLessonId: null, pendingReviews: [] })
})

describe('the Practice tab of a lesson', () => {
  it('is not offered for a Writing lesson that has no Practice sets', async () => {
    getTopicLessons.mockResolvedValue(topic('WRITING', 'REQUIRED'))
    getLessonPracticeSets.mockResolvedValue({ skill: 'WRITING', items: [] })
    renderLesson(lessonWith([]))

    // The lesson is read by "Hoàn thành bài", which only appears once the topic and the Practice sets are both known.
    await screen.findAllByRole('button', { name: 'Hoàn thành bài' })
    expect(screen.queryByRole('link', { name: 'Luyện tập' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Luyện tập bài này' })).not.toBeInTheDocument()
  })

  it('is kept for a Writing lesson that does have sets', async () => {
    getTopicLessons.mockResolvedValue(topic('WRITING', 'REQUIRED'))
    getLessonPracticeSets.mockResolvedValue({ skill: 'WRITING', items: [{ packageId: 'set-1' }] })
    renderLesson(lessonWith([]))

    expect(await screen.findByRole('link', { name: /^Luyện tập/ })).toBeInTheDocument()
  })

  it('is kept for a Reading lesson with required Practice, even before it has sets', async () => {
    getTopicLessons.mockResolvedValue(topic('READING', 'REQUIRED'))
    getLessonPracticeSets.mockResolvedValue({ skill: 'READING', items: [] })
    renderLesson(lessonWith([]))

    expect(await screen.findByRole('link', { name: 'Luyện tập' })).toBeInTheDocument()
  })
})

describe('a lesson with a writing block', () => {
  beforeEach(() => {
    getTopicLessons.mockResolvedValue(topic('WRITING'))
    getLessonPracticeSets.mockResolvedValue({ skill: 'WRITING', items: [] })
  })

  it('asks for the writing instead of offering "Hoàn thành bài" while it is not done, and says what it holds back', async () => {
    renderLesson(lessonWith([essay(null)]))

    expect((await screen.findAllByText('Cần viết bài')).length).toBeGreaterThan(0)
    expect(screen.getByText(/để hoàn thành bài và mở bài tiếp theo/)).toBeInTheDocument()
    expect(screen.getByText(/bị huỷ hoặc hết hạn, hãy viết lại với AI hoặc gửi lại giám khảo/)).toBeInTheDocument()
    expect((await screen.findAllByRole('link', { name: 'Viết bài' })).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Hoàn thành bài' })).not.toBeInTheDocument()
  })

  it('names the tab after the writing when the lesson has no exercises', async () => {
    renderLesson(lessonWith([essay(null)]))

    expect(await screen.findByRole('link', { name: /^Bài viết/ })).toHaveAttribute('href', '/learn/lessons/lesson-1?view=exercises')
    expect(screen.queryByRole('link', { name: /^Bài tập/ })).not.toBeInTheDocument()
  })

  it('keeps asking for the writing while it is only being graded', async () => {
    renderLesson(lessonWith([essay('GRADING')]))

    expect((await screen.findAllByText('Cần viết bài')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Hoàn thành bài' })).not.toBeInTheDocument()
  })

  it.each(['GRADED', 'AWAITING_EXAMINER'])('stops asking for it once it is done (%s)', async (status) => {
    renderLesson(lessonWith([essay(status)]))

    expect((await screen.findAllByRole('button', { name: 'Hoàn thành bài' })).length).toBeGreaterThan(0)
    expect(screen.queryByText('Cần viết bài')).not.toBeInTheDocument()
  })

  it('takes the learner to the writing when the server says it is not done, with the reason', async () => {
    completeLesson.mockRejectedValue(new ApiError(409, 'LESSON_HAS_WRITING', 'The lesson has writing'))
    const onLessonChanged = renderLesson(lessonWith([essay('GRADED')]))

    const [complete] = await screen.findAllByRole('button', { name: 'Hoàn thành bài' })
    fireEvent.click(complete!)

    await waitFor(() => expect(onLessonChanged).toHaveBeenCalled())
    expect((await screen.findAllByText('Bài này có phần viết. Hãy viết và nộp bài để hoàn thành bài học.')).length).toBeGreaterThan(0)
    expect(await screen.findByText('Khu vực bài viết')).toBeInTheDocument()
  })
})
