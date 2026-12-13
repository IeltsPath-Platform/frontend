import { fireEvent, render, screen, waitFor } from '@/test/render'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TopicTestPage } from './TopicTestPage'

const api = vi.hoisted(() => ({
  getAttemptStructure: vi.fn(), listAttemptResponses: vi.fn(), saveItemResponse: vi.fn(), submitAttempt: vi.fn(), getAttempt: vi.fn(),
}))
vi.mock('../api', () => ({ learningApi: api, toApiError: (error: unknown) => error }))
vi.mock('@/features/study-time/StudyActivityTracker', () => ({ StudyActivityTracker: () => null }))

function structure(skill: string) {
  return { sections: [{
    id: 'section-1', sortOrder: 1, snapshot: JSON.stringify({ title: 'Phần viết', skill }),
    items: [{ id: 'item-1', sortOrder: 1, questionSnapshot: JSON.stringify({ stem: 'Describe your town.', options: null }) }],
  }] }
}

function show() {
  render(
    <MemoryRouter initialEntries={['/learn/tests/attempt-1?topic=topic-1']}>
      <Routes>
        <Route path="/learn/tests/:attemptId" element={<TopicTestPage />} />
        <Route path="/learn/tests/:attemptId/result" element={<p>Trang kết quả</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('TopicTestPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getAttemptStructure.mockResolvedValue(structure('WRITING'))
    api.listAttemptResponses.mockResolvedValue([])
    api.saveItemResponse.mockResolvedValue({ revision: 1 })
    api.getAttempt.mockResolvedValue({ status: 'IN_PROGRESS' })
  })

  it('shows the result of a test that was already submitted elsewhere', async () => {
    api.getAttempt.mockResolvedValue({ status: 'SUBMITTED' })
    show()

    expect(await screen.findByText('Trang kết quả')).toBeInTheDocument()
  })

  it('gives a Writing question an essay box and saves what is written there', async () => {
    show()
    const box = await screen.findByRole('textbox', { name: /Describe your town/ })
    expect(box.tagName).toBe('TEXTAREA')
    expect(screen.queryByText('Nội dung chưa hỗ trợ')).not.toBeInTheDocument()

    fireEvent.change(box, { target: { value: 'My town is small' } })
    expect(screen.getByText('Số từ: 4')).toBeInTheDocument()
    fireEvent.blur(box)

    await waitFor(() => expect(api.saveItemResponse).toHaveBeenCalledWith('attempt-1', 'item-1', expect.objectContaining({
      payload: JSON.stringify({ answer: 'My town is small' }), expectedRevision: 0,
    })))
  })

  it('starts from the saved answers when the test is opened again', async () => {
    api.listAttemptResponses.mockResolvedValue([{ attemptItemId: 'item-1', revision: 2, payload: JSON.stringify({ answer: 'Kept answer' }) }])
    show()

    expect(await screen.findByRole('textbox', { name: /Describe your town/ })).toHaveValue('Kept answer')
    expect(screen.getByRole('button', { name: /1\/1 câu/ })).toBeInTheDocument()
  })

  it('keeps the short answer box for an open question of another skill', async () => {
    api.getAttemptStructure.mockResolvedValue(structure('READING'))
    show()

    await screen.findByText('Describe your town.')
    expect(document.querySelector('textarea')).toBeNull()
  })
})
