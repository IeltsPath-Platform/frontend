import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAccessToken, setAccessToken } from '@/lib/httpClient'
import { SubmissionHistoryPage } from './SubmissionHistoryPage'

vi.mock('@/components/SiteNavbar', () => ({ SiteNavbar: () => null }))

const id = (n: number) => `70000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const report = (n: number, overrides: Record<string, unknown> = {}) => ({
  id: id(n), subjectType: 'WRITING_SUBMISSION', subjectId: id(100 + n), reason: 'WRONG_SCORE', note: null, status: 'PENDING',
  fault: null, resolutionNote: null, refundedPoints: 0, createdAt: '2026-12-01T01:00:00Z', resolvedAt: null,
  promptPreview: `Question ${n}`, ...overrides,
})
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const calls: string[] = []
const fetchMock = vi.fn<typeof fetch>()

/** Answers the learner's list of reports, page by page. */
function server(pages: unknown[][], failFrom = Number.POSITIVE_INFINITY) {
  fetchMock.mockImplementation(async (input) => {
    const url = new URL(String(input))
    calls.push(url.pathname + url.search)
    if (url.pathname !== '/api/learning/ai-result-reports/mine') return json({}, 404)
    const page = Number(url.searchParams.get('page') ?? 0)
    if (page >= failFrom) return json({ message: 'Không tải được danh sách.' }, 500)
    return json({ items: pages[page] ?? [], page, size: 20, hasNext: page < pages.length - 1 })
  })
}

const show = (path = '/submission-history?tab=ai-reports') => render(<MemoryRouter initialEntries={[path]}><Routes>
  <Route path="/submission-history" element={<SubmissionHistoryPage />} />
  <Route path="/practice/writing/submissions/:submissionId/result" element={<p>Kết quả bài viết</p>} />
  <Route path="/practice/speaking/submissions/:submissionId/result" element={<p>Kết quả bài nói</p>} />
  <Route path="/learn/results/:attemptId" element={<p>Kết quả bài thi</p>} />
</Routes></MemoryRouter>)

const lines = () => within(screen.getByRole('region', { name: 'Báo cáo kết quả AI của tôi' })).getAllByRole('listitem')

describe('the tab "Báo cáo kết quả AI" of the page "Lịch sử nộp bài"', () => {
  beforeEach(() => { calls.length = 0; fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); setAccessToken('test-access-token') })
  afterEach(() => { clearAccessToken(); vi.unstubAllGlobals() })

  it('lists the learner reports newest first as the server sends them, asking for the first page of 20', async () => {
    server([[report(2, { promptPreview: 'Newest question' }), report(1, { promptPreview: 'Older question' })]])
    show()

    expect(await screen.findByText('Newest question')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Báo cáo kết quả AI' })).toHaveAttribute('aria-selected', 'true')
    const rows = lines()
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Newest question')
    expect(rows[1]).toHaveTextContent('Older question')
    expect(rows[0]).toHaveTextContent('Báo cáo kết quả AI · Writing')
    expect(rows[0]).toHaveTextContent('Lý do: Điểm chưa đúng')
    expect(calls).toContain('/api/learning/ai-result-reports/mine?page=0&size=20')
  })

  it('names the kind of result when the question is not known, for Writing, Speaking and a test', async () => {
    server([[
      report(1, { promptPreview: null }),
      report(2, { subjectType: 'SPEAKING_SUBMISSION', promptPreview: null }),
      report(3, { subjectType: 'ASSESSMENT_ESSAY', promptPreview: null }),
    ]])
    show()

    await screen.findByText('Bài Writing')
    expect(screen.getByText('Bài Speaking')).toBeInTheDocument()
    expect(screen.getByText('Bài luận trong bài thi')).toBeInTheDocument()
  })

  it('says a waiting report is waiting, with its deadline when the server sent one and without when it did not', async () => {
    server([[report(1, { dueAt: '2026-12-05T05:30:00Z' }), report(2)]])
    show()

    await screen.findByText('Question 1')
    const [withDeadline, without] = lines()
    expect(within(withDeadline).getByText('Chờ xử lý')).toBeInTheDocument()
    expect(withDeadline).toHaveTextContent(/Giáo viên sẽ phản hồi trước \d{2}:\d{2}, \d{1,2}\/\d{1,2}\/2026/)
    expect(within(without).getByText('Chờ xử lý')).toBeInTheDocument()
    expect(without).not.toHaveTextContent('phản hồi trước')
  })

  it('tells an accepted wrong score as the result screen does: the points returned, the result no longer counted, the examiner note', async () => {
    server([[report(1, { status: 'ACCEPTED', fault: 'SCORE', refundedPoints: 3, resolutionNote: 'Điểm Task 2 chấm thấp.', resolvedAt: '2026-12-02T02:00:00Z' })]])
    show()

    await screen.findByText('Question 1')
    const [row] = lines()
    expect(within(row).getByText('Đã ghi nhận: AI chấm sai điểm')).toBeInTheDocument()
    expect(row).toHaveTextContent('Đã hoàn 3 point')
    expect(row).toHaveTextContent('Kết quả bài này không còn được tính vào tiến độ học.')
    expect(row).toHaveTextContent('Giáo viên: Điểm Task 2 chấm thấp.')
  })

  it('tells an accepted wrong feedback with the score kept, and leaves the refund out when nothing was charged', async () => {
    server([[report(1, { status: 'ACCEPTED', fault: 'FEEDBACK', refundedPoints: 0, resolutionNote: 'Nhận xét chưa sát bài.' })]])
    show()

    await screen.findByText('Question 1')
    const [row] = lines()
    expect(within(row).getByText('Đã ghi nhận: nhận xét của AI chưa phù hợp')).toBeInTheDocument()
    expect(row).toHaveTextContent('Điểm của bài vẫn giữ nguyên.')
    expect(row).toHaveTextContent('Giáo viên: Nhận xét chưa sát bài.')
    expect(row).not.toHaveTextContent('Đã hoàn')
    expect(row).not.toHaveTextContent('không còn được tính')
  })

  it('tells a dismissed report as not accepted, with the examiner note and no refund', async () => {
    server([[report(1, { status: 'DISMISSED', refundedPoints: 0, resolutionNote: 'Điểm đúng với band descriptor.' })]])
    show()

    await screen.findByText('Question 1')
    const [row] = lines()
    expect(within(row).getByText('Không chấp nhận')).toBeInTheDocument()
    expect(row).toHaveTextContent('Giáo viên: Điểm đúng với band descriptor.')
    expect(row).not.toHaveTextContent('Đã hoàn')
  })

  it('opens the result each report is about: an essay or a Speaking answer by its id, a test essay by its attempt', async () => {
    server([[
      report(1, { subjectType: 'WRITING_SUBMISSION', subjectId: id(101) }),
      report(2, { subjectType: 'SPEAKING_SUBMISSION', subjectId: id(102) }),
      report(3, { subjectType: 'ASSESSMENT_ESSAY', subjectId: id(103), attemptId: id(203) }),
    ]])
    show()

    await screen.findByText('Question 1')
    const [writing, speaking, test] = lines()
    expect(within(writing).getByRole('link', { name: 'Xem kết quả' })).toHaveAttribute(
      'href', `/practice/writing/submissions/${id(101)}/result?from=%2Fsubmission-history%3Ftab%3Dai-reports`)
    expect(within(speaking).getByRole('link', { name: 'Xem kết quả' })).toHaveAttribute('href', `/practice/speaking/submissions/${id(102)}/result`)
    expect(within(test).getByRole('link', { name: 'Xem kết quả' })).toHaveAttribute('href', `/learn/results/${id(203)}`)

    fireEvent.click(within(test).getByRole('link', { name: 'Xem kết quả' }))
    expect(await screen.findByText('Kết quả bài thi')).toBeInTheDocument()
  })

  it('offers no link for a test essay whose attempt the list does not carry', async () => {
    server([[report(3, { subjectType: 'ASSESSMENT_ESSAY', subjectId: id(103) })]])
    show()

    await screen.findByText('Question 3')
    expect(screen.queryByRole('link', { name: 'Xem kết quả' })).not.toBeInTheDocument()
  })

  it('loads older reports on request and keeps the ones already shown', async () => {
    server([[report(3), report(2)], [report(1)]])
    show()

    await screen.findByText('Question 3')
    expect(lines()).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm bài cũ hơn' }))

    expect(await screen.findByText('Question 1')).toBeInTheDocument()
    expect(lines()).toHaveLength(3)
    expect(calls).toContain('/api/learning/ai-result-reports/mine?page=1&size=20')
    expect(screen.queryByRole('button', { name: 'Xem thêm bài cũ hơn' })).not.toBeInTheDocument()
  })

  it('keeps the shown reports and says so when an older page cannot be loaded', async () => {
    server([[report(2)], [report(1)]], 1)
    show()

    await screen.findByText('Question 2')
    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm bài cũ hơn' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được danh sách.')
    expect(lines()).toHaveLength(1)
  })

  it('says so when the learner has sent no report', async () => {
    server([[]])
    show()

    expect(await screen.findByText('Bạn chưa báo cáo kết quả AI nào')).toBeInTheDocument()
  })

  it('shows an error with a way to try again when the list cannot be loaded', async () => {
    server([[]], 0)
    show()

    const retry = await screen.findByRole('button', { name: /Thử lại/ })
    server([[report(1)]])
    fireEvent.click(retry)
    await waitFor(() => expect(screen.getByText('Question 1')).toBeInTheDocument())
  })
})
