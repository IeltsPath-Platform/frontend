import { fireEvent, render, screen, waitFor } from '@/test/render'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cursorPage } from '@/test/cursor-fixtures'
import { TopicSearchPicker } from './TopicSearchPicker'

const { api } = vi.hoisted(() => ({
  api: {
    topics: vi.fn(),
    topicsByIds: vi.fn(),
  },
}))

vi.mock('../adminVocabularyApi', () => ({ adminVocabularyApi: api }))

const TOPICS = [
  { id: 't-1', slug: 'environment', name: 'Environment', nameVi: 'Môi trường', coverKey: null, coverUrl: null, sortOrder: 0, wordCount: 5, status: 'ACTIVE' },
  { id: 't-2', slug: 'education', name: 'Education', nameVi: 'Giáo dục', coverKey: null, coverUrl: null, sortOrder: 1, wordCount: 3, status: 'ACTIVE' },
]

describe('TopicSearchPicker', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.topics.mockResolvedValue(cursorPage(TOPICS))
    api.topicsByIds.mockResolvedValue([])
  })

  it('shows "Mọi chủ đề" when empty and opens a floating panel on click', async () => {
    render(<TopicSearchPicker value="" onChange={vi.fn()} />)

    const trigger = screen.getByRole('button', { name: 'Chủ đề: Mọi chủ đề' })
    expect(trigger).toHaveTextContent('Mọi chủ đề')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('group', { name: 'Chọn chủ đề từ vựng' })).not.toBeInTheDocument()

    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByLabelText('Tìm chủ đề từ vựng')).toHaveFocus()
    expect(await screen.findByRole('button', { name: 'Môi trường' })).toBeInTheDocument()
  })

  it('selects a topic, highlights active option, and closes the dropdown', async () => {
    const onChange = vi.fn()
    const { rerender } = render(<TopicSearchPicker value="" onChange={onChange} />)

    fireEvent.click(screen.getByRole('button', { name: 'Chủ đề: Mọi chủ đề' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Môi trường' }))

    expect(onChange).toHaveBeenCalledWith('t-1')
    expect(screen.queryByRole('group', { name: 'Chọn chủ đề từ vựng' })).not.toBeInTheDocument()

    rerender(<TopicSearchPicker value="t-1" onChange={onChange} />)
    const trigger = screen.getByRole('button', { name: 'Chủ đề: Môi trường' })
    expect(trigger).toHaveTextContent('Môi trường')

    fireEvent.click(trigger)
    expect(await screen.findByRole('button', { name: 'Môi trường' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Giáo dục' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('clears the selected topic via "Bỏ chọn chủ đề" and closes', async () => {
    const onChange = vi.fn()
    render(<TopicSearchPicker value="t-1" onChange={onChange} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Chủ đề: Môi trường' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn chủ đề' }))

    expect(onChange).toHaveBeenCalledWith('')
    expect(screen.queryByRole('group', { name: 'Chọn chủ đề từ vựng' })).not.toBeInTheDocument()
  })

  it('searches topics, closes on outside click, and closes on Escape', async () => {
    render(
      <div>
        <TopicSearchPicker value="" onChange={vi.fn()} />
        <button type="button">Outside</button>
      </div>,
    )

    const trigger = screen.getByRole('button', { name: 'Chủ đề: Mọi chủ đề' })
    fireEvent.click(trigger)

    const search = screen.getByLabelText('Tìm chủ đề từ vựng')
    fireEvent.change(search, { target: { value: 'edu' } })
    await waitFor(() => expect(api.topics).toHaveBeenCalledWith({ q: 'edu' }, null, expect.any(AbortSignal)))

    fireEvent.keyDown(search, { key: 'Escape' })
    expect(screen.queryByRole('group', { name: 'Chọn chủ đề từ vựng' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()

    fireEvent.click(trigger)
    expect(screen.getByRole('group', { name: 'Chọn chủ đề từ vựng' })).toBeInTheDocument()
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Outside' }))
    expect(screen.queryByRole('group', { name: 'Chọn chủ đề từ vựng' })).not.toBeInTheDocument()
  })
})
