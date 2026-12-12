import { fireEvent, render, screen, within } from '@/test/render'
import { describe, expect, it, vi } from 'vitest'
import type { QuestionDraftItem, ReviewDraft } from '../types'
import { DraftReview } from './DraftReview'

vi.mock('../../error-types/api/errorTypeApi', () => ({
  fetchErrorTypes: vi.fn().mockResolvedValue([
    { id: 'e1', code: 'PARAPHRASE_TRAP', name: 'Bị đánh lừa bởi cách diễn đạt gần nghĩa', category: 'READING_STRATEGY', severity: 2, knowledgePointId: null, fixHint: '', status: 'ACTIVE', reviewStatus: 'APPROVED' },
    { id: 'e2', code: 'WRONG_SPEAKER', name: 'Gắn ý kiến với người nói sai', category: 'LISTENING_STRATEGY', severity: 3, knowledgePointId: null, fixHint: '', status: 'ACTIVE', reviewStatus: 'DRAFT' },
  ]),
}))

const item = (n: number, evidence: string, distractors?: Record<string, string>): QuestionDraftItem => ({
  itemId: `item-${n}`, stem: `Question ${n}?`, explanation: 'Vì sao.', difficulty: 'MEDIUM', evidence,
  options: [{ optionKey: 'A', content: 'Emilie', sortOrder: 0 }, { optionKey: 'B', content: 'Emily', sortOrder: 1 }],
  answerSpec: { type: 'CHOICE', correct: 'B', ...(distractors ? { distractors } : {}) },
})
const draft: ReviewDraft = {
  request: { source: { type: 'TRANSCRIPT', text: 'Student: My name is Emily.\nStudent: I am from Leeds.' } },
  result: { requested: 2, revision: 0, rejected: [], items: [item(1, 'My name is Emily', { A: 'PARAPHRASE_TRAP' }), item(2, 'I am from Leeds')] },
  sourceChanged: false, sectionState: 'OK',
}
const review = (onApprove = vi.fn()) => {
  render(<DraftReview busy={false} draft={draft} onApprove={onApprove} onEdit={vi.fn()} onReject={vi.fn()} onRemove={vi.fn()} targetLabel="bài học" />)
  return onApprove
}

describe('DraftReview', () => {
  it('names the error behind a wrong option and leaves an option without one alone', async () => {
    review()
    const first = screen.getByRole('article', { name: 'Câu 1' })
    expect(await within(first).findByText('Bị đánh lừa bởi cách diễn đạt gần nghĩa')).toBeInTheDocument()
    expect(within(screen.getByRole('article', { name: 'Câu 2' })).queryByText(/Bị đánh lừa/)).not.toBeInTheDocument()
  })

  it('highlights the evidence of the question being checked, from its card or its number in the source', () => {
    review()
    const source = screen.getByRole('region', { name: 'Nguồn dùng để tạo câu hỏi' })
    expect(within(source).getByText('My name is Emily')).toHaveClass('is-active')
    fireEvent.click(screen.getByRole('article', { name: 'Câu 2' }))
    expect(within(source).getByText('I am from Leeds')).toHaveClass('is-active')
    expect(within(source).getByText('My name is Emily')).not.toHaveClass('is-active')
    fireEvent.click(within(source).getByRole('button', { name: 'Xem câu 1' }))
    expect(screen.getByRole('article', { name: 'Câu 1' })).toHaveClass('is-active')
  })

  it('edits a question on a screen of its own and comes back with the choices kept', () => {
    review()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chọn câu 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sửa câu 2' }))
    expect(screen.getByRole('form', { name: 'Sửa câu 2' })).toBeInTheDocument()
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thêm 1 câu vào bài học' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Quay lại danh sách' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại danh sách' }))
    expect(screen.queryByRole('form', { name: 'Sửa câu 2' })).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Chọn câu 1' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Sửa câu 2' })).toHaveFocus()
  })

  it('chooses every question at once and adds them', () => {
    const onApprove = review()
    expect(screen.getByRole('button', { name: 'Thêm vào bài học' })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chọn tất cả' }))
    fireEvent.click(screen.getByRole('button', { name: 'Thêm 2 câu vào bài học' }))
    expect(onApprove).toHaveBeenCalledWith(['item-1', 'item-2'], false)
  })
})
