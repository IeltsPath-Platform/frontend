import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAccessToken, setAccessToken } from '@/lib/httpClient'
import { ExaminerReviewsPage } from './ExaminerReviewsPage'

vi.mock('@/components/SiteNavbar', () => ({ SiteNavbar: () => null }))

const id = (n: number) => `30000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const essay = (n: number, overrides = {}) => ({
  kind: 'WRITING', id: id(n), submittedAt: `2026-10-2${n}T01:00:00Z`, skill: 'WRITING', task: 'TASK_2', promptPreview: `Prompt number ${n}`, band: null,
  percent: null, correctCount: null, totalCount: null, passed: null, status: 'AWAITING_EXAMINER', lessonId: null, topicId: null, courseId: null,
  attemptId: null, packageVersionId: null, revisionNo: 1, ...overrides,
})
const sent = (n: number) => ({
  skill: 'WRITING', submissionId: id(n), reviewSubmissionId: id(100 + n), source: 'FREE_WRITING', task: 'TASK_2', promptPreview: `Prompt number ${n}`,
  wordCount: 260, requestedAt: `2026-10-2${n}T01:00:00Z`,
})
const job = (n: number, overrides = {}) => ({
  id: id(200 + n), reviewSubmissionId: id(100 + n), skill: 'WRITING', source: 'PRACTICE', state: 'WAITING', examinerId: id(9),
  requestedAt: '2026-10-25T01:00:00Z', deadline: '2026-10-27T01:00:00Z', canChoose: false, changesLeft: 2, createdAt: '2026-10-25T01:00:00Z', ...overrides,
})
const done = (n: number, band: number) => job(n, { state: 'COMPLETED', band, completedAt: '2026-10-26T03:00:00Z' })

const fetchMock = vi.fn<typeof fetch>()
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function server(items: unknown[], reviews: unknown[], jobs: unknown[]) {
  fetchMock.mockImplementation(async (input) => {
    const url = new URL(String(input))
    if (url.pathname === '/api/learning/submission-history') return json({ items, page: 0, size: 10, hasNext: false })
    if (url.pathname === '/api/learning/examiner-reviews') return json({ items: reviews, page: 0, size: 50, hasNext: false })
    if (url.pathname === '/api/assessments/grading-jobs/mine') return json(jobs)
    return json({}, 404)
  })
}

const show = () => render(<MemoryRouter initialEntries={['/writing-reviews']}><Routes>
  <Route path="/writing-reviews" element={<ExaminerReviewsPage />} />
</Routes></MemoryRouter>)

describe('the old address of the essays sent to a teacher, which notices still open', () => {
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); setAccessToken('test-access-token') })
  afterEach(() => { clearAccessToken(); vi.unstubAllGlobals() })

  it('opens the Writing list of the history, with the essay the teacher graded shown with its band and the waiting one beside it', async () => {
    server([essay(1), essay(2)], [sent(1), sent(2)], [job(1), done(2, 6.5)])
    show()

    expect(await screen.findByText('Prompt number 2')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Lịch sử nộp bài' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Luyện tập 4 kỹ năng' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: 'Writing' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('tab', { name: 'Bài giáo viên đã chấm' })).not.toBeInTheDocument()
    const rows = within(screen.getByRole('region')).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Chờ giáo viên chấm')
    expect(rows[1]).toHaveTextContent('Đã chấm')
    expect(within(rows[1]).getByLabelText('Band 6.5')).toBeInTheDocument()
    expect(within(rows[1]).getByRole('link', { name: 'Xem nhận xét' })).toHaveAttribute('href', expect.stringContaining(`/practice/writing/submissions/${id(2)}/result`))
  })

  it('still lists the essays, as waiting, when the state of the jobs cannot be read', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input))
      if (url.pathname === '/api/learning/submission-history') return json({ items: [essay(1)], page: 0, size: 10, hasNext: false })
      return json({ message: 'down' }, 503)
    })
    show()

    expect(await screen.findByText('Prompt number 1')).toBeInTheDocument()
    expect(screen.getByText('Chờ giáo viên chấm')).toBeInTheDocument()
  })
})
