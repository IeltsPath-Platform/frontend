import { act, fireEvent, render, screen, waitFor } from '@/test/render'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { cursorPage } from '@/test/cursor-fixtures'
import { draftId, makeDraft } from '../testFixtures'
import { AiDraftsPage } from './AiDraftsPage'

const api = vi.hoisted(() => ({ searchContent: vi.fn() }))
const draftApi = vi.hoisted(() => ({ fetchAiDraft: vi.fn() }))
vi.mock('../api/aiDraftApi', () => draftApi)
vi.mock('../../course-drafts/api/contentSearchApi', () => api)
vi.mock('../draftFlags', () => ({ QUESTION_DRAFTS_ENABLED: true }))
vi.mock('./AiDraftDetailPage', () => ({
  AiDraftDrawer: ({ draftId, onClose }: { draftId: string; onClose: () => void }) => <div role="dialog" aria-label="Duyệt bản nháp">{draftId}<button onClick={onClose} type="button">Đóng ngăn</button></div>,
}))

const kinds = ['QUESTIONS', 'SECTION_QUESTIONS']

function show(query = '') {
  return render(<MemoryRouter initialEntries={[`/content-author/ai-drafts${query}`]}><Routes>
    <Route path="/content-author/ai-drafts" element={<AiDraftsPage />} />
  </Routes></MemoryRouter>)
}
async function settle() { await act(async () => { await Promise.resolve() }) }

describe('AiDraftsPage', () => {
  beforeEach(() => { api.searchContent.mockReset(); api.searchContent.mockResolvedValue(cursorPage([])) })
  afterEach(() => vi.useRealTimers())

  it('lists lesson and section question drafts with the waiting status selected by default', async () => {
    api.searchContent.mockResolvedValue(cursorPage([
      makeDraft({ origin: { type: 'LESSON', title: 'Bài Ngữ pháp · Mệnh đề quan hệ', lessonId: draftId, exists: true } }),
      { ...makeDraft({ id: '10000000-0000-4000-8000-000000000009' }), kind: 'SECTION_QUESTIONS', origin: { type: 'SECTION', title: 'Phần Reading · Đề thử', exists: true } },
    ]))
    show()
    expect(await screen.findByRole('heading', { name: 'Duyệt câu hỏi AI' })).toBeInTheDocument()
    expect(await screen.findByText('Bài Ngữ pháp · Mệnh đề quan hệ')).toBeInTheDocument()
    expect(screen.getByText('Phần Reading · Đề thử')).toBeInTheDocument()
    expect(screen.getByLabelText('Trạng thái bản nháp')).toHaveValue('READY')
    expect(api.searchContent).toHaveBeenCalledWith('ai-drafts', expect.anything(), { q: '', kind: kinds, status: 'READY' }, null, expect.any(AbortSignal), 20)
    expect(screen.queryByRole('button', { name: 'Sinh câu hỏi' })).not.toBeInTheDocument()
    expect(screen.queryByText(draftId)).not.toBeInTheDocument()
  })

  it('opens a draft in a drawer over the list and reloads the list when it closes', async () => {
    api.searchContent.mockResolvedValue(cursorPage([makeDraft()]))
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Hành động của bản nháp 1' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duyệt bản nháp 1' }))
    expect(screen.getByRole('dialog', { name: 'Duyệt bản nháp' })).toHaveTextContent(draftId)
    expect(screen.getByRole('table', { name: 'Bản nháp câu hỏi' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Đóng ngăn' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(api.searchContent).toHaveBeenCalledTimes(2))
  })

  it('shows the questions of a draft read only, and goes on to its review from there', async () => {
    api.searchContent.mockResolvedValue(cursorPage([makeDraft()]))
    draftApi.fetchAiDraft.mockResolvedValue(makeDraft())
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Hành động của bản nháp 1' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Xem chi tiết bản nháp 1' }))
    expect(await screen.findByRole('region', { name: 'Câu 1' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }))
    expect(await screen.findByRole('dialog', { name: 'Duyệt bản nháp' })).toHaveTextContent(draftId)
  })

  it('offers only the read only view for a draft that no longer waits for review', async () => {
    api.searchContent.mockResolvedValue(cursorPage([makeDraft({ status: 'APPROVED' })]))
    show('?status=APPROVED')
    fireEvent.click(await screen.findByRole('button', { name: 'Hành động của bản nháp 1' }))
    expect(screen.getByRole('menuitem', { name: 'Xem chi tiết bản nháp 1' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Duyệt bản nháp 1' })).not.toBeInTheDocument()
  })

  it('applies the selected status to the combined question draft list', async () => {
    show('?status=FAILED&page=2')
    await screen.findByText('Chưa có bản nháp nào.')
    expect(api.searchContent).toHaveBeenCalledWith('ai-drafts', expect.anything(), { q: '', kind: kinds, status: 'FAILED' }, null, expect.any(AbortSignal), 20)
    fireEvent.change(screen.getByLabelText('Trạng thái bản nháp'), { target: { value: 'ALL' } })
    await waitFor(() => expect(api.searchContent).toHaveBeenLastCalledWith('ai-drafts', expect.anything(), { q: '', kind: kinds, status: undefined }, null, expect.any(AbortSignal), 20))
  })

  it('keeps the list read only for legacy create query parameters', async () => {
    show('?new=questions&knowledgePointId=10000000-0000-4000-8000-000000000002')
    await screen.findByText('Chưa có bản nháp nào.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sinh câu hỏi' })).not.toBeInTheDocument()
  })

  it('translates a quota failure of the list into Vietnamese', async () => {
    api.searchContent.mockRejectedValue(new HttpError(429, 'Too Many Requests'))
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn đã dùng hết lượt sinh hôm nay')
  })

  it('translates a bad request of the list into Vietnamese', async () => {
    api.searchContent.mockRejectedValue(new HttpError(400, 'Bad Request'))
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent('Yêu cầu không hợp lệ. Kiểm tra dữ liệu và trạng thái bản nháp rồi thử lại.')
  })

  it('polls while a generation is active and stops when it is ready', async () => {
    vi.useFakeTimers()
    api.searchContent.mockResolvedValueOnce(cursorPage([makeDraft({ status: 'QUEUED', result: null })]))
      .mockResolvedValueOnce(cursorPage([makeDraft({ status: 'GENERATING', result: null })])).mockResolvedValue(cursorPage([makeDraft()]))
    show()
    await settle()
    expect(screen.getByText('Đang chờ', { selector: 'span' })).toBeInTheDocument()
    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(screen.getByText('Đang sinh', { selector: 'span' })).toBeInTheDocument()
    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(screen.getByText('Chờ duyệt', { selector: 'span' })).toBeInTheDocument()
    await act(async () => { await vi.advanceTimersByTimeAsync(10000) })
    expect(api.searchContent).toHaveBeenCalledTimes(3)
  })
})
