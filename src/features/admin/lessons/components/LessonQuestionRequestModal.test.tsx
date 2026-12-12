import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import type { LessonEditor } from '../types'
import { LessonQuestionRequestModal } from './LessonQuestionRequestModal'

const { fetchLessonQuestionSources, requestQuestionDraft } = vi.hoisted(() => ({ fetchLessonQuestionSources: vi.fn(), requestQuestionDraft: vi.fn() }))
vi.mock('../api/lessonApi', () => ({ fetchLessonQuestionSources }))
vi.mock('../../ai-drafts/api/aiDraftApi', () => ({ requestQuestionDraft }))
vi.mock('../../packages/api/sectionDraftApi', () => ({ getAiAllowance: vi.fn().mockResolvedValue({ limit: 20, remaining: 20 }) }))
vi.mock('../lib/useLessonPoints', () => ({ useLessonPoints: (lesson: LessonEditor) => lesson.knowledgePointIds.map((id) => ({ id, label: id })) }))

const lesson: LessonEditor = {
  id: 'l1', topicId: 't1', code: 'L1', title: 'Names', summary: '', summaryMarkdown: '', sortOrder: 1, status: 'DRAFT',
  estimatedMinutes: null, knowledgePointIds: ['names', 'numbers', 'prices'], knowledgePoints: [], blocks: [],
}
const recording = (assetId: string, sortOrder: number, knowledgePointIds: string[]) =>
  ({ assetId, blockId: `b-${assetId}`, sortOrder, type: 'TRANSCRIPT', words: 120, excerpt: assetId, knowledgePointIds })

describe('LessonQuestionRequestModal', () => {
  beforeEach(() => {
    fetchLessonQuestionSources.mockResolvedValue({
      sources: [recording('spelling', 1, ['names']), recording('phone', 2, ['numbers'])],
      points: lesson.knowledgePointIds.map((knowledgePointId) => ({ knowledgePointId, sourceType: 'TRANSCRIPT' })),
    })
  })

  it('picks the source tied to the chosen point and still offers the others', async () => {
    render(<LessonQuestionRequestModal lesson={lesson} onClose={vi.fn()} onCreated={vi.fn()} />)
    const source = await screen.findByLabelText('Đoạn nghe nguồn')
    const point = screen.getByLabelText('Điểm kiến thức')
    expect(source).toHaveValue('spelling')

    fireEvent.change(point, { target: { value: 'numbers' } })
    expect(source).toHaveValue('phone')
    expect(within(within(source).getByRole('group', { name: 'Đã gắn với điểm này' })).getAllByRole('option')).toHaveLength(1)
    fireEvent.change(source, { target: { value: 'spelling' } })
    expect(source).toHaveValue('spelling')

    // A point no source is tied to falls back to the first source of the lesson.
    fireEvent.change(point, { target: { value: 'prices' } })
    expect(source).toHaveValue('spelling')
    expect(within(source).queryByRole('group')).not.toBeInTheDocument()
  })

  it('asks a Writing point for short writing with its format and word range', async () => {
    fetchLessonQuestionSources.mockResolvedValue({
      sources: [],
      points: [
        { knowledgePointId: 'names', sourceType: null, shortWriting: { minWords: 25, maxWords: 60 } },
        { knowledgePointId: 'numbers', sourceType: null, shortWriting: null },
      ],
    })
    requestQuestionDraft.mockResolvedValue({ id: 'draft-2' })
    const onCreated = vi.fn()
    render(<LessonQuestionRequestModal lesson={lesson} onClose={vi.fn()} onCreated={onCreated} />)
    const type = screen.getByLabelText('Dạng câu hỏi')
    await waitFor(() => expect(within(type).getByRole('option', { name: 'Viết ngắn' })).toBeInTheDocument())
    fireEvent.change(type, { target: { value: 'ESSAY' } })
    expect(screen.getByLabelText(/^Số từ tối thiểu/)).toHaveValue('25')
    expect(screen.getByLabelText(/^Số từ tối đa/)).toHaveValue('60')

    fireEvent.change(screen.getByLabelText(/^Số câu/), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sinh câu hỏi' }))
    expect(await screen.findByText('Số câu phải từ 1 đến 3.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/^Số câu/), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Hình thức viết ngắn'), { target: { value: 'CORRECT' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sinh câu hỏi' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('draft-2'))
    expect(requestQuestionDraft).toHaveBeenLastCalledWith({ knowledgePointId: 'names', questionType: 'ESSAY', count: 2,
      instructions: undefined, lessonId: 'l1', format: 'CORRECT', minWords: 25, maxWords: 60 })

    // Grammar and other points keep choice and typed questions.
    fireEvent.change(screen.getByLabelText('Điểm kiến thức'), { target: { value: 'numbers' } })
    expect(within(type).queryByRole('option', { name: 'Viết ngắn' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Hình thức viết ngắn')).not.toBeInTheDocument()
  })

  it('opens the unfinished draft of the lesson when the server refuses a second one', async () => {
    requestQuestionDraft.mockRejectedValue(new HttpError(409, 'Bài học đã có một lượt sinh câu hỏi đang mở.',
      { status: 409, details: { code: 'LESSON_DRAFT_OPEN', draftId: 'draft-1' } }))
    const onCreated = vi.fn()
    render(<LessonQuestionRequestModal lesson={lesson} onClose={vi.fn()} onCreated={onCreated} />)
    await screen.findByLabelText('Đoạn nghe nguồn')
    fireEvent.click(screen.getByRole('button', { name: 'Sinh câu hỏi' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('draft-1'))
  })
})
