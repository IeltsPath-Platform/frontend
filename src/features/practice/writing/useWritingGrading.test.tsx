import { fireEvent, render, screen } from '@/test/render'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { useWritingGrading } from './useWritingGrading'
import type { WritingTask } from './writingApi'

const api = vi.hoisted(() => ({ getGradingTerms: vi.fn(), submitFreeWriting: vi.fn(), getWritingSubmission: vi.fn() }))
const text = vi.hoisted(() => ({ clearDraft: vi.fn(), storeResultContext: vi.fn() }))
vi.mock('./writingApi', () => api)
vi.mock('./writingText', () => text)
function Screen() {
  const flow = useWritingGrading({ task: { packageVersionId: 'package', questionVersionId: 'question' } as WritingTask,
    mode: 'practice', draftKey: 'draft', essay: 'My saved words', seconds: 30, retryPath: '/write', onPointsShort: vi.fn() })
  return <>
    <button disabled={flow.termsLoading} onClick={() => void flow.grade()}>Chấm bài</button>
    {flow.failedId && <p>Bài lỗi đã lưu: {flow.failedId}</p>}
  </>
}
beforeEach(() => {
  vi.clearAllMocks()
  api.getGradingTerms.mockResolvedValue({ pointCost: 5 })
})
it('keeps the draft and stays on the editor with the saved submission when the server allows an examiner', async () => {
  api.submitFreeWriting.mockRejectedValue(new HttpError(503, 'Chưa chấm được bài.', { details: { submissionId: 'saved' } }, 'GRADING_UNAVAILABLE'))
  api.getWritingSubmission.mockResolvedValue({ examinerFallbackAvailable: true })
  render(<MemoryRouter><Routes><Route path="/" element={<Screen />} />
    <Route path="/practice/writing/submissions/:id/result" element={<p>Bài đã lưu</p>} /></Routes></MemoryRouter>)
  await vi.waitFor(() => expect(screen.getByRole('button')).toBeEnabled())
  fireEvent.click(screen.getByRole('button'))
  expect(await screen.findByText('Bài lỗi đã lưu: saved')).toBeInTheDocument()
  expect(screen.queryByText('Bài đã lưu')).not.toBeInTheDocument()
  expect(text.clearDraft).not.toHaveBeenCalled()
  expect(text.storeResultContext).toHaveBeenCalledWith('saved', expect.objectContaining({ retryPath: '/write' }))
})
