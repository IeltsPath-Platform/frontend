import { fireEvent, render, screen, waitFor } from '@/test/render'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TopicTestPage } from './TopicTestPage'

const api = vi.hoisted(() => ({
  getAttemptStructure: vi.fn(), listAttemptResponses: vi.fn(), saveItemResponse: vi.fn(), submitAttempt: vi.fn(), getAttempt: vi.fn(),
  submitLearnerSubmission: vi.fn(),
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
        <Route path="/learn/tests/:attemptId/result" element={<ResultUrl />} />
      </Routes>
    </MemoryRouter>,
  )
}

function ResultUrl() {
  const location = useLocation()
  return <p>Kết quả {location.search}</p>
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

    expect(await screen.findByText('Kết quả ?topic=topic-1')).toBeInTheDocument()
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

  it('hands the essay in as a Writing submission before submitting, so the AI grades it', async () => {
    api.submitLearnerSubmission.mockResolvedValue({ id: 'submission-1' })
    api.submitAttempt.mockResolvedValue(undefined)
    show()
    fireEvent.change(await screen.findByRole('textbox', { name: /Describe your town/ }), { target: { value: '  My town is small ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Nộp bài' }))

    expect(await screen.findByText('Kết quả ?topic=topic-1&essay=1')).toBeInTheDocument()
    expect(api.submitLearnerSubmission).toHaveBeenCalledWith(expect.objectContaining({
      attemptItemId: 'item-1', skill: 'WRITING', textPayload: 'My town is small',
      submissionKey: expect.stringMatching(/^topic-writing-attempt-1-item-1-[0-9a-f]+$/),
    }))
    expect(api.submitLearnerSubmission.mock.invocationCallOrder[0]).toBeLessThan(api.submitAttempt.mock.invocationCallOrder[0])
  })

  it('sends no Writing submission for a blank essay', async () => {
    api.submitAttempt.mockResolvedValue(undefined)
    show()
    await screen.findByRole('textbox', { name: /Describe your town/ })
    fireEvent.click(screen.getByRole('button', { name: 'Nộp bài' }))
    fireEvent.click(screen.getByRole('button', { name: 'Vẫn nộp bài' }))

    expect(await screen.findByText('Kết quả ?topic=topic-1')).toBeInTheDocument()
    expect(api.submitLearnerSubmission).not.toHaveBeenCalled()
  })

  it('does not submit the test when the essay could not be handed in', async () => {
    api.submitLearnerSubmission.mockRejectedValue({ message: 'Không gửi được bài viết.' })
    show()
    fireEvent.change(await screen.findByRole('textbox', { name: /Describe your town/ }), { target: { value: 'My town is small' } })
    fireEvent.click(screen.getByRole('button', { name: 'Nộp bài' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Không gửi được bài viết. Hãy thử nộp lại.')
    expect(api.submitAttempt).not.toHaveBeenCalled()
  })

  it('keeps the short answer box for an open question of another skill', async () => {
    api.getAttemptStructure.mockResolvedValue(structure('READING'))
    show()

    await screen.findByText('Describe your town.')
    expect(document.querySelector('textarea')).toBeNull()
  })
})
