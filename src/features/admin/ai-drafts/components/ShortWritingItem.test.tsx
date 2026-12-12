import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import { describe, expect, it, vi } from 'vitest'
import { makeItem } from '../testFixtures'
import { questionDraftItemSchema, type QuestionDraftItem } from '../types'
import { QuestionDraftItemEditor } from './QuestionDraftItemEditor'
import { QuestionDraftItemView } from './QuestionDraftItemView'
import { QuestionDraftItems } from './QuestionDraftItems'

vi.mock('../../error-types/api/errorTypeApi', () => ({ fetchErrorTypes: vi.fn().mockResolvedValue([]) }))

const points = [
  { code: 'W40_SHORT_MESSAGE', name: 'Write a short message' },
  { code: 'G55_PATTERNS', name: 'Sentence patterns' },
]
const item: QuestionDraftItem = questionDraftItemSchema.parse({
  itemId: makeItem(0).itemId, stem: 'Task: Invite a friend to a film.', options: [], difficulty: 'MEDIUM',
  hint: 'Nói rõ thời gian.', explanation: 'Model answer: Hi Lan, shall we watch a film?',
  answerSpec: {
    type: 'ESSAY', task: 'SHORT', format: 'PARAGRAPH', minWords: 25, maxWords: 60, chartFacts: 'Tickets cost 5 dollars.',
    checklist: [
      { code: 'INVITE', knowledgePointCode: 'W40_SHORT_MESSAGE', criterion: 'Có lời mời.' },
      { code: 'ORDER', knowledgePointCode: 'G55_PATTERNS', criterion: 'Đúng trật tự từ.' },
      { code: 'TIME', knowledgePointCode: 'W40_SHORT_MESSAGE', criterion: 'Nêu thời gian.', required: false },
    ],
  },
})

describe('a generated short writing task', () => {
  it('shows every field: limits, chart data, checklist with point names, hint and model answer', () => {
    render(<QuestionDraftItemView item={item} points={points} />)
    expect(screen.getByText('Viết đoạn · 25–60 từ')).toBeInTheDocument()
    expect(screen.getByText('Tickets cost 5 dollars.')).toBeInTheDocument()
    expect(screen.getByText('Nói rõ thời gian.')).toBeInTheDocument()
    expect(screen.getByText('Model answer: Hi Lan, shall we watch a film?')).toBeInTheDocument()
    const rows = within(screen.getByRole('table', { name: 'Checklist chấm bài' })).getAllByRole('row')
    expect(rows[1]).toHaveTextContent('Có lời mời.')
    expect(rows[1]).toHaveTextContent('Write a short message')
    expect(rows[3]).toHaveTextContent('Không')
  })

  it('lists the requirement in place of an answer key', () => {
    render(<QuestionDraftItems disabled={false} items={[item]} onChange={vi.fn()} selected={[]} />)
    expect(screen.getByText('Viết đoạn · 25–60 từ')).toBeInTheDocument()
  })

  it('saves every field of the manual short writing form', async () => {
    const onSave = vi.fn().mockResolvedValue(true)
    render(<QuestionDraftItemEditor disabled={false} index={0} item={item} onCancel={vi.fn()} onSave={onSave} points={points} />)
    fireEvent.change(screen.getByLabelText('Hình thức viết ngắn'), { target: { value: 'REWRITE' } })
    fireEvent.change(screen.getByLabelText(/^Số từ tối đa/), { target: { value: '80' } })
    fireEvent.change(screen.getByLabelText('Số liệu biểu đồ'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText(/^Tiêu chí mục 1/), { target: { value: 'Có lời mời rõ ràng.' } })
    fireEvent.submit(screen.getByRole('form', { name: 'Sửa câu 1' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      stem: 'Task: Invite a friend to a film.', explanation: 'Model answer: Hi Lan, shall we watch a film?',
      hint: 'Nói rõ thời gian.', format: 'REWRITE', minWords: 25, maxWords: 80, chartFacts: '',
      checklist: [
        { code: 'INVITE', knowledgePointCode: 'W40_SHORT_MESSAGE', criterion: 'Có lời mời rõ ràng.' },
        { code: 'ORDER', knowledgePointCode: 'G55_PATTERNS', criterion: 'Đúng trật tự từ.' },
      { code: 'TIME', knowledgePointCode: 'W40_SHORT_MESSAGE', criterion: 'Nêu thời gian.', required: false },
      ],
    }))
  })

  it('refuses a wrong word range and a point without a required item', async () => {
    const onSave = vi.fn()
    render(<QuestionDraftItemEditor disabled={false} index={0} item={item} onCancel={vi.fn()} onSave={onSave} points={points} />)
    fireEvent.change(screen.getByLabelText(/^Số từ tối thiểu/), { target: { value: '90' } })
    fireEvent.click(screen.getAllByRole('switch')[0]!)
    fireEvent.submit(screen.getByRole('form'))

    expect(await screen.findByText('Số từ tối đa phải lớn hơn hoặc bằng số từ tối thiểu.')).toBeInTheDocument()
    expect(screen.getByText('Mỗi KP trong checklist cần ít nhất một mục bắt buộc.')).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })
})
