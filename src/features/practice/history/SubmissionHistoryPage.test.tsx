import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAccessToken, setAccessToken } from '@/lib/httpClient'
import { SubmissionHistoryPage } from './SubmissionHistoryPage'

vi.mock('@/components/SiteNavbar', () => ({ SiteNavbar: () => null }))
// The page reads topic names through the learning API. Without a configured API base URL (a machine with no .env file, such
// as the CI runner) the app picks the in-browser mock instead of the fetch calls this test answers, so the choice is fixed here.
vi.mock('@/lib/env', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/env')>()), USE_MOCK_LEARNING: false }))

const id = (n: number) => `50000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const entry = (n: number, overrides = {}) => ({
  kind: 'WRITING', id: id(n), submittedAt: `2026-11-1${n}T01:00:00Z`, skill: 'WRITING', task: 'TASK_2', promptPreview: `Question ${n}`, band: 6.5,
  percent: null, correctCount: null, totalCount: null, passed: true, status: 'GRADED', lessonId: id(70 + n), topicId: null, courseId: null,
  attemptId: null, packageVersionId: null, revisionNo: 1, ...overrides,
})
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const calls: string[] = []
const fetchMock = vi.fn<typeof fetch>()

interface Fixture {
  course?: unknown[][]
  free?: Record<string, unknown[][]>
  bank?: Record<string, unknown[]>
  reviews?: unknown[][]
  jobs?: unknown[]
  knowledge?: unknown[][]
}

function server({ course = [[]], free = {}, bank = {}, reviews = [[]], jobs = [], knowledge = [[]] }: Fixture) {
  fetchMock.mockImplementation(async (input) => {
    const url = new URL(String(input))
    calls.push(url.pathname + url.search)
    const page = Number(url.searchParams.get('page') ?? 0)
    if (url.pathname === '/api/learning/submission-history') {
      const scope = url.searchParams.get('scope')
      const pages = scope === 'COURSE' ? course : scope === 'KNOWLEDGE' ? knowledge : free[url.searchParams.get('skill') ?? ''] ?? [[]]
      return json({ items: pages[page] ?? [], page, size: 10, hasNext: page < pages.length - 1 })
    }
    if (url.pathname === '/api/assessments/practice/history') {
      const items = bank[url.searchParams.get('skill') ?? ''] ?? []
      return json({ totalElements: items.length, page, size: 10, items })
    }
    if (url.pathname === '/api/learning/examiner-reviews') return json({ items: reviews[page] ?? [], page, size: 10, hasNext: page < reviews.length - 1 })
    if (url.pathname === '/api/assessments/grading-jobs/mine') return json(jobs)
    if (url.pathname === '/api/learning/topics') {
      return json([{ topicId: id(60), code: 'TENSES', name: 'Thì hiện tại hoàn thành', description: '', sequenceOrder: 1, status: 'IN_PROGRESS',
        completedLessonCount: 0, totalLessonCount: 3, course: null }])
    }
    if (url.pathname === '/api/content/practice-tests/search') return json({ items: [], page: 0, size: 50, totalElements: 0 })
    return json({}, 404)
  })
}

describe('SubmissionHistoryPage placement tab', () => {
  beforeEach(() => { setAccessToken('token'); vi.stubGlobal('fetch', fetchMock) })
  afterEach(() => { clearAccessToken(); fetchMock.mockReset(); vi.unstubAllGlobals() })

  it('lists submitted placement tests and opens only the graded ones', async () => {
    fetchMock.mockImplementation(async () => json({
      hasNext: false,
      items: [
        { attemptId: id(2), pool: 'BAND_0_3', submittedAt: '2026-11-28T09:00:00Z', graded: false, overallBand: null, partial: false },
        { attemptId: id(1), pool: 'BAND_3_5', submittedAt: '2026-11-27T09:00:00Z', graded: true, overallBand: 4.5, partial: true },
      ],
    }))

    show('/submission-history?tab=placement')

    const list = await screen.findByRole('region', { name: 'Các lần thi đầu vào' })
    expect(within(list).getByText('Đang chấm')).toBeInTheDocument()
    expect(within(list).getByText('Chấm chưa đầy đủ')).toBeInTheDocument()
    expect(within(list).getByLabelText('Band 4.5')).toBeInTheDocument()
    expect(within(list).getByRole('link', { name: 'Xem báo cáo' })).toHaveAttribute('href', `/learn/placement/results/${id(1)}`)
  })
})

const show = (path = '/submission-history') => render(<MemoryRouter initialEntries={[path]}><Routes>
  <Route path="/submission-history" element={<SubmissionHistoryPage />} />
  <Route path="/practice/writing/submissions/:submissionId/result" element={<p>Kết quả bài viết</p>} />
</Routes></MemoryRouter>)

const lines = () => within(screen.getByRole('region')).getAllByRole('listitem')

describe('the page "Lịch sử nộp bài"', () => {
  beforeEach(() => { calls.length = 0; fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); setAccessToken('test-access-token') })
  afterEach(() => { clearAccessToken(); vi.unstubAllGlobals() })

  it('lists the free practice sets of knowledge points in their own tab, each opening its set', async () => {
    server({ knowledge: [[{ ...entry(4), kind: 'KP_PRACTICE', skill: 'WRITING', task: null, promptPreview: null, band: null, status: null,
      lessonId: null, correctCount: 7, totalCount: 10, passed: true, attemptId: id(9), knowledgePointId: id(61),
      knowledgePointCode: 'TREND', knowledgePointName: 'Từ vựng mô tả xu hướng' }]] })
    show('/submission-history?tab=knowledge')

    expect(await screen.findByText('Từ vựng mô tả xu hướng')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Luyện theo kiến thức' })).toHaveAttribute('aria-selected', 'true')
    const [row] = lines()
    expect(row).toHaveTextContent('Đúng 7/10 câu')
    expect(within(row).getByRole('link', { name: 'Xem kết quả' })).toHaveAttribute('href', `/learn/practice/${id(9)}`)
    expect(calls).toContain('/api/learning/submission-history?scope=KNOWLEDGE&page=0&size=10')
  })

  it('opens on what was submitted in a course, newest first as the server lists it, with six tabs', async () => {
    server({ course: [[entry(2), entry(1, { kind: 'PRACTICE', correctCount: 4, totalCount: 5, percent: null, promptPreview: null, task: null })]] })
    show()

    expect(screen.getByRole('heading', { level: 1, name: 'Lịch sử nộp bài' })).toBeInTheDocument()
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Trong khóa học', 'Luyện tập 4 kỹ năng', 'Luyện theo kiến thức', 'Thi đầu vào', 'Thi thử IELTS', 'Báo cáo kết quả AI'])
    expect(screen.getByRole('tab', { name: 'Trong khóa học' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText('Question 2')).toBeInTheDocument()
    const rows = lines()
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Bài viết trong bài học')
    expect(within(rows[0]).getByRole('link', { name: 'Xem nhận xét' })).toHaveAttribute('href', `/practice/writing/submissions/${id(2)}/result?from=%2Fsubmission-history`)
    expect(rows[1]).toHaveTextContent('Practice · ')
    expect(calls).toContain('/api/learning/submission-history?scope=COURSE&page=0&size=10')
  })

  it('splits the course list into Practice, lesson recordings and essays, and tests, reading on until a group has lines', async () => {
    server({ course: [
      [entry(1, { kind: 'PRACTICE', skill: 'SPEAKING', correctCount: 3, totalCount: 3, promptPreview: null, task: null })],
      [entry(2, { kind: 'SPEAKING', skill: 'SPEAKING', task: null, promptPreview: null, status: 'GRADED' })],
    ] })
    show()
    await screen.findByText(/Practice · /)

    const groups = within(screen.getByRole('group', { name: 'Loại bài trong khóa học' }))
    expect(groups.getAllByRole('button').map((button) => button.textContent)).toEqual(['Tất cả', 'Luyện tập', 'Bài nói và viết trong bài học', 'Bài thi'])

    fireEvent.click(groups.getByRole('button', { name: 'Luyện tập' }))
    expect(await screen.findByText(/Practice · /)).toBeInTheDocument()
    expect(lines()).toHaveLength(1)

    fireEvent.click(groups.getByRole('button', { name: 'Bài nói và viết trong bài học' }))
    await vi.waitFor(() => expect(lines()[0]).toHaveTextContent('Bài nói trong bài học'))
    expect(lines()).toHaveLength(1)
    expect(lines()[0]).not.toHaveTextContent('Practice')

    fireEvent.click(groups.getByRole('button', { name: 'Bài thi' }))
    expect(await screen.findByText('Bạn chưa nộp bài thi nào trong khóa học')).toBeInTheDocument()
  })

  it('names a lesson line by its topic with one call for the page, and never opens a lesson for its title', async () => {
    server({ course: [[entry(1, { kind: 'PRACTICE', skill: 'READING', correctCount: 4, totalCount: 5, topicId: id(60) }), entry(2, { kind: 'PRACTICE', skill: 'READING', correctCount: 5, totalCount: 5, topicId: id(60) })]] })
    show()

    expect(await screen.findAllByText('Practice trong chủ đề “Thì hiện tại hoàn thành”')).toHaveLength(2)
    expect(calls.filter((call) => call.startsWith('/api/learning/topics'))).toHaveLength(1)
    expect(calls.filter((call) => call.startsWith('/api/learning/lessons/'))).toHaveLength(0)
  })

  it('says so when nothing was submitted in a course yet', async () => {
    server({ course: [[]] })
    show()

    expect(await screen.findByText('Bạn chưa nộp bài nào trong khóa học')).toBeInTheDocument()
  })

  it('loads older lines on request and keeps the ones already shown', async () => {
    server({ course: [[entry(2)], [entry(1)]] })
    show()
    await screen.findByText('Question 2')

    fireEvent.click(screen.getByRole('button', { name: /Xem thêm/ }))

    expect(await screen.findByText('Question 1')).toBeInTheDocument()
    expect(lines()).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /Xem thêm/ })).not.toBeInTheDocument()
  })

  it('lists free practice Reading from Assessment by default, and Writing from Learning after choosing it', async () => {
    server({
      bank: { READING: [{ attemptId: id(8), packageId: id(40), packageVersionId: id(41), skill: 'READING', scope: 'FULL', partNos: [], status: 'SUBMITTED', submittedAt: '2026-11-13T09:00:00Z', percent: 70 }] },
      free: { WRITING: [[entry(3, { promptPreview: 'Free essay question' })]] },
    })
    show('/submission-history?tab=practice')

    expect(await screen.findByText('Bài Reading')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reading' })).toHaveAttribute('aria-pressed', 'true')
    expect(calls).toContain('/api/assessments/practice/history?skill=READING&page=0&size=10')

    fireEvent.click(screen.getByRole('button', { name: 'Writing' }))

    expect(await screen.findByText('Free essay question')).toBeInTheDocument()
    expect(calls).toContain('/api/learning/submission-history?scope=FREE&page=0&size=10&skill=WRITING')
  })

  it('says which skill is empty', async () => {
    server({})
    show('/submission-history?tab=practice&skill=speaking')

    expect(await screen.findByText('Bạn chưa nộp bài Speaking nào')).toBeInTheDocument()
  })

  describe('answers sent to a teacher', () => {
    const speaking = (n: number, overrides = {}) => ({
      kind: 'SPEAKING', id: id(n), submittedAt: `2026-12-0${n}T01:00:00Z`, skill: 'SPEAKING', task: null, promptPreview: `Speaking Test ${n}`, band: null,
      percent: null, correctCount: null, totalCount: null, passed: null, status: 'AWAITING_EXAMINER', lessonId: null, topicId: null, courseId: null,
      attemptId: null, packageVersionId: null, revisionNo: null, partNos: [1], ...overrides,
    })
    const sent = (n: number) => ({ skill: 'SPEAKING', submissionId: id(n), reviewSubmissionId: id(100 + n), source: 'SPEAKING_PRACTICE', task: 'PART',
      promptPreview: `Speaking Test ${n}`, wordCount: 0, requestedAt: `2026-12-0${n}T01:00:00Z` })
    const job = (n: number, overrides = {}) => ({ id: id(200 + n), reviewSubmissionId: id(100 + n), skill: 'SPEAKING', source: 'PRACTICE', state: 'WAITING',
      examinerId: id(9), requestedAt: '2026-12-02T01:00:00Z', deadline: '2026-12-04T01:00:00Z', canChoose: false, changesLeft: 2,
      createdAt: '2026-12-02T01:00:00Z', ...overrides })
    const fixture = {
      free: { SPEAKING: [[speaking(3), speaking(2), speaking(1, { status: 'GRADED', band: 6 })]] },
      reviews: [[sent(3), sent(2)]],
      jobs: [job(3), job(2, { state: 'COMPLETED', band: 4.5, completedAt: '2026-12-02T09:00:00Z' })],
    }

    it('lists them with the rest of Speaking, as graded with the band the teacher gave or still waiting, and everything when not filtered', async () => {
      server(fixture)
      show('/submission-history?tab=practice&skill=speaking')

      expect(await screen.findByText('Speaking Test 3')).toBeInTheDocument()
      const rows = lines()
      expect(rows).toHaveLength(3)
      expect(screen.getByRole('button', { name: 'Tất cả' })).toHaveAttribute('aria-pressed', 'true')
      expect(rows[0]).toHaveTextContent('Chờ giáo viên chấm')
      expect(rows[1]).toHaveTextContent('Đã chấm')
      expect(within(rows[1]).getByLabelText('Band 4.5')).toBeInTheDocument()
      expect(within(rows[2]).getByLabelText('Band 6.0')).toBeInTheDocument()
    })

    it('filters by graded and by not graded yet, and keeps the filter in the address', async () => {
      server(fixture)
      show('/submission-history?tab=practice&skill=speaking')
      await screen.findByText('Speaking Test 3')

      fireEvent.click(screen.getByRole('button', { name: 'Đã chấm' }))
      expect(await screen.findByText('Speaking Test 2')).toBeInTheDocument()
      expect(lines()).toHaveLength(2)
      expect(screen.queryByText('Speaking Test 3')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Đã chấm' })).toHaveAttribute('aria-pressed', 'true')

      fireEvent.click(screen.getByRole('button', { name: 'Chưa chấm' }))
      expect(await screen.findByText('Speaking Test 3')).toBeInTheDocument()
      expect(lines()).toHaveLength(1)

      fireEvent.click(screen.getByRole('button', { name: 'Tất cả' }))
      expect(await screen.findByText('Speaking Test 1')).toBeInTheDocument()
      expect(lines()).toHaveLength(3)
    })

    it('says so when no answer matches the filter', async () => {
      server({ free: { SPEAKING: [[speaking(1, { status: 'GRADED', band: 6 })]] } })
      show('/submission-history?tab=practice&skill=speaking&status=pending')

      expect(await screen.findByText('Không có bài Speaking nào đang chờ chấm')).toBeInTheDocument()
    })

    it('shows an answer whose request was cancelled in the full list only', async () => {
      server({ free: { SPEAKING: [[speaking(3)]] }, reviews: [[sent(3)]], jobs: [job(3, { state: 'CANCELLED' })] })
      show('/submission-history?tab=practice&skill=speaking')
      expect(await screen.findByText('Đã hủy yêu cầu')).toBeInTheDocument()
      cleanup()

      server({ free: { SPEAKING: [[speaking(3)]] }, reviews: [[sent(3)]], jobs: [job(3, { state: 'CANCELLED' })] })
      show('/submission-history?tab=practice&skill=speaking&status=pending')
      expect(await screen.findByText('Không có bài Speaking nào đang chờ chấm')).toBeInTheDocument()
    })

    it('reads on through the server pages to fill a filtered page, and "Xem thêm" continues from there', async () => {
      const graded = (n: number) => speaking(n, { status: 'GRADED', band: 6, promptPreview: `Graded ${n}` })
      const pages = [
        Array.from({ length: 10 }, (_, n) => graded(n + 1)),
        [speaking(3, { promptPreview: 'Waiting one' })],
        [speaking(4, { promptPreview: 'Waiting two' })],
      ]
      server({ free: { SPEAKING: pages }, reviews: [[sent(3), sent(4)]], jobs: [job(3), job(4)] })
      show('/submission-history?tab=practice&skill=speaking&status=pending')

      expect(await screen.findByText('Waiting one')).toBeInTheDocument()
      expect(calls.filter((call) => call.startsWith('/api/learning/submission-history'))).toHaveLength(3)
      expect(lines()).toHaveLength(2)
    })

    it('has no filter for Listening and Reading, which have no teacher', async () => {
      server({})
      show('/submission-history?tab=practice&skill=reading')

      await screen.findByText('Bạn chưa nộp bài Reading nào')
      expect(screen.queryByRole('group', { name: 'Lọc theo trạng thái chấm' })).not.toBeInTheDocument()
    })

    it('opens the Writing list at the old address of the teacher tab', async () => {
      server({ free: { WRITING: [[entry(3, { promptPreview: 'Sent to a teacher', status: 'AWAITING_EXAMINER', band: null })]] } })
      show('/submission-history?tab=teacher')

      expect(await screen.findByText('Sent to a teacher')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Writing' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.queryByRole('tab', { name: 'Bài giáo viên đã chấm' })).not.toBeInTheDocument()
    })
  })

  it('shows an error with a way to try again when a list cannot be loaded', async () => {
    fetchMock.mockImplementation(async () => json({ message: 'Dịch vụ đang bận' }, 503))
    show()

    expect(await screen.findByRole('button', { name: /Thử lại/ })).toBeInTheDocument()
  })
})
