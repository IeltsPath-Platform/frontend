import { useState, type ReactNode } from 'react'
import { cursorPage } from '@/test/cursor-fixtures'
import { AdminSearchContext } from '@/features/admin/adminSearch'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/toast/ToastProvider'
import { clearAccessToken, setAccessToken } from '@/lib/httpClient'
import { mockIntersectionObserver } from '@/test/intersection'
import { GradedReviewPage } from './GradedReviewPage'
import { SpeakingGradingPage } from './SpeakingGradingPage'
import { WritingGradingPage } from './WritingGradingPage'
import { GradingJobRedirect } from './GradingJobRedirect'
import { SpeakingQueuePage, WritingQueuePage } from './WritingQueuePage'

const EXAMINER = '20000000-0000-4000-8000-0000000000e1'
vi.mock('@/features/auth/authSession', () => ({ useAuthSession: () => ({ userId: '20000000-0000-4000-8000-0000000000e1', roles: ['EXAMINER'], status: 'authenticated' }) }))

/** jsdom has no microphone: a take "finishes" the moment the button is pressed, as if the examiner had spoken and stopped. */
vi.mock('@/features/practice/hooks/useAudioRecorder', async () => {
  const { useState } = await import('react')
  type Saved = { blob: Blob; durationSeconds: number; silent: boolean; inputName: string }
  return {
    useAudioRecorder: ({ onSaved }: { onSaved?: (saved: Saved) => void } = {}) => {
      const [status, setStatus] = useState<'idle' | 'recorded'>('idle')
      return {
        status, elapsedSeconds: 0, levels: [], recordingUrl: status === 'recorded' ? 'blob:take' : null, errorMessage: '', isPlayingBack: false,
        silent: false, inputName: '', inputs: [], inputId: '',
        startRecording: async () => { setStatus('recorded'); onSaved?.({ blob: new Blob(['x'], { type: 'audio/webm' }), durationSeconds: 5, silent: false, inputName: '' }) },
        stopRecording: () => undefined, playRecording: async () => undefined, stopPlayback: () => undefined, selectInput: () => undefined,
      }
    },
  }
})

const jobId = '10000000-0000-4000-8000-000000000001'
const MODEL_KEY = `model-answer/${'20000000-0000-4000-8000-0000000000e1'}/6f1c2b9e-3a4d-4e5f-8a7b-9c0d1e2f3a4b.webm`
const otherJob = '10000000-0000-4000-8000-000000000002'
const ESSAY = 'The figure have rose dramatically. Business led in 2010.'

const entry = (overrides = {}) => ({ id: jobId, attemptId: null, attemptType: null, source: 'PRACTICE', skill: 'WRITING', task: 'TASK_2', status: 'QUEUED', reason: 'HUMAN_CREDIT', assignedExaminerId: null, claimedAt: null, createdAt: '2026-10-21T01:00:00Z', waitSeconds: 7200, overdue: false, requestedExaminerId: null, hasDraft: false, ...overrides })
const page = (content: unknown[], totalElements = content.length) => ({ ...cursorPage(content, { totalElements }), counts: { ALL: totalElements, QUEUED: totalElements, PROCESSING: 0, DUE_SOON: 0, OVERDUE: 0 } })
const essay = (overrides = {}) => ({ jobId, attemptId: null, attemptItemId: null, prompt: 'Some people think cities should plant trees.', essay: ESSAY, task: 'TASK_2', rubric: null, source: 'PRACTICE', ...overrides })
const errorType = (overrides = {}) => ({ id: 'e1', code: 'VERB_FORM', name: 'Verb form', category: 'GRAMMAR', severity: 2, knowledgePointId: null, fixHint: 'Check the verb form.', status: 'ACTIVE', reviewStatus: 'DRAFT', ...overrides })
const ERROR_TYPES = [
  errorType(),
  errorType({ id: 'e2', code: 'LINKER_MISUSE', name: 'Linker misuse', category: 'COHERENCE', reviewStatus: 'APPROVED' }),
  errorType({ id: 'e3', code: 'SKIM_FAIL', name: 'Skimming', category: 'READING_STRATEGY' }),
  errorType({ id: 'e4', code: 'OLD_CODE', name: 'Retired', status: 'INACTIVE' }),
  // The catalogue holds the Speaking codes among the Writing ones, in the same categories.
  errorType({ id: 'e5', code: 'SPK_TENSE_ERROR', name: 'Sai thì của động từ', category: 'GRAMMAR' }),
  errorType({ id: 'e6', code: 'SPK_WORD_CHOICE', name: 'Chọn từ sai nghĩa', category: 'VOCABULARY' }),
  errorType({ id: 'e7', code: 'SPK_RETIRED', name: 'Mã Speaking đã bỏ', category: 'GRAMMAR', status: 'INACTIVE' }),
]

type Call = { path: string; query: URLSearchParams; method: string; body: unknown }
const calls: Call[] = []
const fetchMock = vi.fn<typeof fetch>()
const json = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
function backend(respond: (call: Call) => Response) {
  fetchMock.mockImplementation(async (input, options = {}) => {
    const url = new URL(String(input))
    const call = { path: url.pathname, query: url.searchParams, method: options.method ?? 'GET', body: typeof options.body === 'string' ? JSON.parse(options.body) : options.body }
    calls.push(call)
    return respond(call)
  })
}

function errorCatalog(query: URLSearchParams) {
  expect(query.get('active')).toBe('true')
  expect(query.get('sort')).toBe('code')
  const speaking = query.get('skill') === 'SPEAKING'
  const selected = query.get('codes')?.split(',')
  const rows = ERROR_TYPES.filter((type) => type.status === 'ACTIVE'
    && (speaking ? type.code.startsWith('SPK_') : !type.code.startsWith('SPK_') && ['GRAMMAR', 'VOCABULARY', 'COHERENCE', 'TASK', 'SPELLING_NUMBER'].includes(type.category))
    && (!selected || selected.includes(type.code))
    && (!query.get('category') || type.category === query.get('category'))
    && (!query.get('q') || `${type.code} ${type.name}`.toLowerCase().includes(query.get('q')!.toLowerCase())))
  return json(cursorPage(rows, { size: Number(query.get('size')), totalElements: rows.length }))
}

/** A server that holds one job: the learner's essay, a draft if given, and the catalogue. */
function workspaceServer({ draft = null, essayBody = essay(), claim = () => json(entry({ status: 'PROCESSING' })), complete = () => json(null, 204) }: { draft?: unknown; essayBody?: unknown; claim?: () => Response; complete?: () => Response } = {}) {
  backend(({ path, method, query }) => {
    if (path.endsWith('/claim')) return claim()
    if (path.endsWith('/essay')) return json(essayBody)
    if (path.endsWith('/human-review/draft')) return method === 'PUT' ? json(null, 204) : draft ? json(draft) : json(null, 204)
    if (path.endsWith('/human-review')) return complete()
    if (path === '/api/content/admin/error-types/search') return errorCatalog(query)
    return json(page([]))
  })
}
function SearchHarness({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState('')
  return <AdminSearchContext.Provider value={{ query, setQuery }}><input aria-label="Tìm theo mã bài" value={query} onChange={(event) => setQuery(event.target.value)} />{children}</AdminSearchContext.Provider>
}
function Location() { const { pathname } = useLocation(); return <output data-testid="location">{pathname}</output> }
function show(path = '/examiner/grading/writing', state?: unknown) {
  const [pathname, search] = path.split('?')
  return render(<ToastProvider><MemoryRouter initialEntries={[{ pathname, search: search ? `?${search}` : '', state }]}><SearchHarness><Routes>
    <Route path="/examiner/grading/writing" element={<WritingQueuePage />} />
    <Route path="/examiner/grading/writing/:jobId" element={<WritingGradingPage />} />
    <Route path="/examiner/grading/writing/:jobId/review" element={<GradedReviewPage />} />
    <Route path="/examiner/grading/job/:jobId" element={<GradingJobRedirect />} />
    <Route path="/examiner" element={<p>Trang chủ giám khảo</p>} />
    <Route path="/examiner/grading/speaking" element={<SpeakingQueuePage />} />
    <Route path="/examiner/grading/speaking/:jobId" element={<SpeakingGradingPage />} />
  </Routes><Location /></SearchHarness></MemoryRouter></ToastProvider>)
}
const setup = () => { calls.length = 0; fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); setAccessToken('test-access-token'); window.localStorage.clear() }
const teardown = () => { clearAccessToken(); vi.unstubAllGlobals(); vi.restoreAllMocks() }

const thirdJob = '10000000-0000-4000-8000-000000000003'
const lessonJob = '20000000-0000-4000-8000-000000000002'
const summaryBody = (overrides = {}) => ({ queued: 2, processing: 1, dueSoon: 0, overdue: 1, completedToday: 0, completedThisWeek: 3, receivedToday: 7, dailyLimit: 10, ...overrides })
const profileBody = (overrides = {}) => ({ id: EXAMINER, displayName: 'Lê Hiếu', avatarUrl: null, bio: null, ieltsBand: 8, certificates: [], acceptingSubmissions: true, ...overrides })
/** A server for the queue screen: the two lists, the examiner's numbers and profile, and the profile save. */
const graded = (id: string, overrides = {}) => ({ jobId: id, source: 'PRACTICE', skill: 'WRITING', task: 'TASK_2', band: 6.5, completedAt: '2026-10-26T03:30:00Z', ...overrides })
const gradedReview = (overrides = {}) => ({
  jobId, source: 'PRACTICE', skill: 'WRITING', task: 'TASK_2', prompt: 'Some people think cities should plant trees.', essay: ESSAY, band: 6.5,
  criteria: [{ criterion: 'taskResponse', band: 6, comment: 'Trả lời đủ ý.' }, { criterion: 'grammar', band: 6.5, comment: 'Cần chia động từ.' }],
  errorCodes: ['VERB_FORM'], feedback: 'Bài khá, cần chia động từ.',
  annotations: [{ excerpt: 'have rose', start: 11, end: 20, errorCode: 'VERB_FORM', suggestion: 'have risen' }],
  completedAt: '2026-10-26T03:30:00Z', ...overrides,
})
function queueServer({ queued = [], processing = [], finished = [], summary = summaryBody(), profile = profileBody() }: {
  queued?: ReturnType<typeof entry>[]; processing?: ReturnType<typeof entry>[]; finished?: ReturnType<typeof graded>[]; summary?: unknown; profile?: unknown
} = {}) {
  backend(({ path, query, body }) => {
    if (path === '/api/assessments/examiners/me/summary') return json(summary)
    if (path === '/api/users/me/examiner-profile') return json({ ...(profile as object), ...(body as object) })
    if (path.startsWith('/api/users/examiners/')) return json(profile)
    const q = (query.get('q') ?? '').replace(/^#/, '').toLowerCase()
    const size = Number(query.get('size') ?? 20)
    const cursor = query.get('cursor')
    const offset = cursor ? Number(cursor.split('-')[1]) : 0
    if (path === '/api/assessments/examiners/me/completed/search') {
      const rows = finished.filter((row) => (!query.get('skill') || row.skill === query.get('skill'))
        && (!query.get('source') || row.source === query.get('source')) && (!q || row.jobId.includes(q)))
      const hasMore = offset + size < rows.length
      return json(cursorPage(rows.slice(offset, offset + size), { size, hasMore, nextCursor: hasMore ? `completed-${offset + size}` : null, totalElements: cursor ? null : rows.length }))
    }
    expect(path).toBe('/api/assessments/grading-jobs/search')
    expect(query.get('status')).toBe('QUEUED,PROCESSING')
    expect(query.get('mode')).toBe('HUMAN')
    const matches = [...queued, ...processing].filter((row) => (!query.get('skill') || row.skill === query.get('skill'))
      && (!query.get('source') || row.source === query.get('source')) && (!q || row.id.includes(q)))
    const isProcessing = (row: ReturnType<typeof entry>) => row.status === 'PROCESSING' || row.hasDraft
    const isDueSoon = (row: ReturnType<typeof entry>) => !row.overdue && row.waitSeconds >= 36 * 3600
    const counts = { ALL: matches.length, QUEUED: matches.filter((row) => !isProcessing(row)).length,
      PROCESSING: matches.filter(isProcessing).length, DUE_SOON: matches.filter(isDueSoon).length, OVERDUE: matches.filter((row) => row.overdue).length }
    const rows = matches.filter((row) => (!query.get('workState') || (query.get('workState') === 'PROCESSING' ? isProcessing(row) : !isProcessing(row)))
      && (!query.get('deadline') || (query.get('deadline') === 'OVERDUE' ? row.overdue : isDueSoon(row))))
      .sort((left, right) => query.get('sort') === 'DUE_LAST' ? left.waitSeconds - right.waitSeconds : right.waitSeconds - left.waitSeconds)
    const hasMore = offset + size < rows.length
    return json({ ...cursorPage(rows.slice(offset, offset + size), { size, hasMore, nextCursor: hasMore ? `queue-${offset + size}` : null, totalElements: cursor ? null : rows.length }), counts })
  })
}

const rowsOfTable = () => screen.getAllByRole('row').slice(1)

describe('WritingQueuePage', () => {
  beforeEach(setup)
  afterEach(teardown)

  it("lists the examiner's open Writing jobs, nearest deadline first, and never a learner name", async () => {
    queueServer({
      queued: [entry(), entry({ id: otherJob, source: 'LESSON', task: 'TASK_1', waitSeconds: 200000, overdue: true })],
      processing: [entry({ id: thirdJob, status: 'PROCESSING', hasDraft: true, waitSeconds: 10000 })],
    })
    show()

    expect(await screen.findByText('Quá hạn 8 giờ')).toBeInTheDocument()
    const listCalls = calls.filter((call) => call.path === '/api/assessments/grading-jobs/search')
    expect(listCalls).toHaveLength(1)
    expect(listCalls[0]!.query.get('status')).toBe('QUEUED,PROCESSING')
    expect(listCalls[0]!.query.get('skill')).toBe('WRITING')
    expect(listCalls[0]!.query.has('cursor')).toBe(false)
    expect(listCalls.every((call) => call.query.get('mode') === 'HUMAN' && call.query.get('size') === '20')).toBe(true)
    const rows = rowsOfTable()
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('Writing · Task 1')
    expect(rows[0]).toHaveTextContent('Bài học')
    expect(rows[0]).toHaveTextContent('Quá hạn')
    expect(rows[1]).toHaveTextContent('Đang chấm · có nháp')
    expect(within(rows[1]).getByRole('link', { name: 'Tiếp tục chấm' })).toHaveAttribute('href', `/examiner/grading/writing/${thirdJob}`)
    expect(rows[2]).toHaveTextContent('Luyện tập')
    expect(rows[2]).toHaveTextContent('Còn 2 ngày')
    expect(within(rows[2]).getByRole('link', { name: 'Chấm bài' })).toHaveAttribute('href', `/examiner/grading/writing/${jobId}`)
    expect(screen.getByText(/bạn không thấy tên học viên/)).toBeInTheDocument()
    expect(screen.queryByText(/Học viên:/)).not.toBeInTheDocument()
  })

  it('does not repeat the dashboard numbers: the tabs count the jobs, one line says what the tabs cannot', async () => {
    queueServer({ queued: [entry()] })
    show()

    const line = await screen.findByRole('status', { name: 'Số liệu hàng đợi' })
    expect(line).toHaveTextContent('Hôm nay đã nhận 7 / 10 bài')
    expect(line).toHaveTextContent('1 bài quá hạn 48 giờ')
    expect(screen.queryByRole('list', { name: 'Số liệu hàng đợi' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Chờ chấm (1)' })).toBeInTheDocument()
    expect(line).toHaveTextContent('(tối đa mỗi ngày)')
    expect(screen.getByText(/Mỗi ngày bạn nhận tối đa 10 bài mới/)).toBeInTheDocument()
    expect(screen.getByText(/Mỗi ngày bạn nhận tối đa 10 bài mới/)).toBeInTheDocument()
  })

  it('opens on the tab the dashboard linked to', async () => {
    queueServer({ queued: [entry()], processing: [entry({ id: thirdJob, status: 'PROCESSING', hasDraft: true, waitSeconds: 10000 })] })
    const first = show('/examiner/grading/writing?tab=processing')
    await screen.findByRole('table')
    expect(screen.getByRole('button', { name: /^Đang chấm/ })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(rowsOfTable()).toHaveLength(1))
    first.unmount()

    show('/examiner/grading/writing?tab=queued')
    await screen.findByRole('table')
    expect(screen.getByRole('button', { name: /^Chờ chấm/ })).toHaveAttribute('aria-pressed', 'true')
  })
  it('shows what the examiner already graded on its own tab, newest first, each with a button to read it again', async () => {
    queueServer({ queued: [entry()], finished: [graded(thirdJob, { band: 7 }), graded(lessonJob, { source: 'LESSON' })] })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Đã chấm (2)' }))

    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Xem lại' })).toHaveLength(2))
    const rows = rowsOfTable()
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('7.0')
    expect(rows[0]).toHaveTextContent('Đã chấm')
    expect(within(rows[0]).getByRole('link', { name: 'Xem lại' })).toHaveAttribute('href', `/examiner/grading/writing/${thirdJob}/review`)
    expect(rows[1]).toHaveTextContent('Bài học')
    expect(screen.queryByLabelText('Hạn chấm')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Nguồn'), { target: { value: 'LESSON' } })
    await waitFor(() => expect(rowsOfTable()).toHaveLength(1))
  })

  it('opens on the finished jobs when asked to, and says so when there are none', async () => {
    queueServer({ finished: [] })
    show('/examiner/grading/writing?tab=done')

    expect(await screen.findByText('Bạn chưa chấm bài Writing nào')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Đã chấm (0)' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('marks a job that will be late soon, from 36 hours after the learner chose the examiner', async () => {
    queueServer({ queued: [entry(), entry({ id: thirdJob, waitSeconds: 40 * 3600 })] })
    show()

    await screen.findByRole('table')
    const rows = rowsOfTable()
    expect(rows[0]).toHaveTextContent('Sắp quá hạn')
    expect(rows[0]).toHaveTextContent('Còn 8 giờ')
    expect(rows[1]).not.toHaveTextContent('Sắp quá hạn')
    expect(rows[1]).toHaveTextContent('Chờ chấm')
  })

  it('leaves Speaking out and offers no grading link for work that belongs to an exam attempt', async () => {
    queueServer({ queued: [entry({ id: otherJob, skill: 'SPEAKING' }), entry({ attemptId: otherJob, attemptType: 'MOCK', source: 'MOCK' })] })
    show()

    const rows = (await screen.findAllByRole('row')).slice(1)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent('Thi thử')
    expect(rows[0]).toHaveTextContent('Chưa hỗ trợ')
    expect(within(rows[0]).queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getAllByText(/chưa chấm được trên màn hình này/).length).toBeGreaterThan(0)
  })

  it.each([
    ['overdue', 'Quá hạn (1)', 'Quá hạn'],
    ['due-soon', 'Sắp quá hạn (1)', 'Sắp quá hạn'],
  ])('opens on only the %s jobs when the dashboard sends the examiner there', async (tab, button, badge) => {
    queueServer({
      queued: [
        entry({ id: lessonJob, overdue: true, waitSeconds: 50 * 3600 }),
        entry({ id: thirdJob, waitSeconds: 40 * 3600 }),
        entry({ waitSeconds: 3600 }),
      ],
    })
    show(`/examiner/grading/writing?tab=${tab}`)

    await screen.findByRole('table')
    expect(screen.getByRole('button', { name: button })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(rowsOfTable()).toHaveLength(1))
    expect(rowsOfTable()[0]).toHaveTextContent(badge)
  })

  it('offers every source in the filter, lessons included, even when no job comes from it yet', async () => {
    queueServer({ queued: [entry()] })
    show()
    await screen.findByRole('table')

    const options = within(screen.getByLabelText('Nguồn')).getAllByRole('option').map((option) => option.textContent)
    expect(options.slice(0, 3)).toEqual(['Tất cả', 'Bài học', 'Luyện tập'])
    expect(Array.from(screen.getByLabelText('Nguồn').querySelectorAll('option')).map((option) => option.value)).toEqual(['', 'LESSON', 'PRACTICE', 'TEST', 'MOCK', 'PLACEMENT', 'OFFICIAL_PRACTICE', 'TOPIC_GATE', 'COURSE_GATE'])

    fireEvent.change(screen.getByLabelText('Nguồn'), { target: { value: 'LESSON' } })
    expect(await screen.findByText('Chưa có bài Writing nào chờ bạn chấm')).toBeInTheDocument()
  })

  it('narrows the list by tab, source and job code', async () => {
    queueServer({
      queued: [entry(), entry({ id: lessonJob, source: 'LESSON', waitSeconds: 9000 })],
      processing: [entry({ id: thirdJob, status: 'PROCESSING', waitSeconds: 8000 })],
    })
    show()
    await screen.findByRole('table')
    expect(screen.getByRole('button', { name: 'Tất cả (3)' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Đang chấm (1)' }))
    await waitFor(() => expect(rowsOfTable()).toHaveLength(1))
    expect(rowsOfTable()[0]).toHaveTextContent('Tiếp tục chấm')

    fireEvent.click(screen.getByRole('button', { name: 'Tất cả (3)' }))
    fireEvent.change(screen.getByLabelText('Nguồn'), { target: { value: 'LESSON' } })
    await waitFor(() => expect(rowsOfTable()).toHaveLength(1))
    expect(rowsOfTable()[0]).toHaveTextContent('Bài học')

    fireEvent.change(screen.getByLabelText('Nguồn'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Tìm theo mã bài'), { target: { value: '#200000' } })
    await waitFor(() => expect(rowsOfTable()).toHaveLength(1))
    await waitFor(() => expect(rowsOfTable()[0]).toHaveTextContent('#200000'))
    fireEvent.change(screen.getByLabelText('Tìm theo mã bài'), { target: { value: 'khong-co' } })
    expect(await screen.findByText('Không có bài nào khớp từ khóa')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Tìm theo mã bài'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Hạn chấm'), { target: { value: 'DUE_LAST' } })
    await waitFor(() => expect(rowsOfTable()[0]).toHaveTextContent('Còn 2 ngày'))
  })

  it('loads each server cursor page when the queue is scrolled to its end', async () => {
    const observer = mockIntersectionObserver()
    try {
      const many = Array.from({ length: 45 }, (_, index) => entry({ id: `10000000-0000-4000-8000-00000000${String(1000 + index)}`, waitSeconds: 1000 + index }))
      queueServer({ queued: many })
      const { container } = show()

      expect(await screen.findByText('Đang hiện 20 / 45 bài')).toBeInTheDocument()
      expect(rowsOfTable()).toHaveLength(20)
      expect(screen.queryByRole('button', { name: 'Sau ›' })).not.toBeInTheDocument()

      const end = container.querySelector('.adm-infinite__sentinel')!
      await waitFor(() => expect(observer.isObserved(end)).toBe(true))
      act(() => observer.intersect(end))
      expect(await screen.findByText('Đang hiện 40 / 45 bài')).toBeInTheDocument()
      expect(rowsOfTable()).toHaveLength(40)
      expect(calls.filter((call) => call.path.endsWith('/grading-jobs/search')).map((call) => call.query.get('cursor'))).toEqual([null, 'queue-20'])
      await waitFor(() => expect(observer.isObserved(end)).toBe(true))

      act(() => observer.intersect(end))
      expect(await screen.findByText('Đang hiện 45 / 45 bài')).toBeInTheDocument()
      expect(rowsOfTable()).toHaveLength(45)
      expect(screen.getByText('Đã hiện tất cả 45 bài.')).toBeInTheDocument()
      expect(calls.filter((call) => call.path.endsWith('/grading-jobs/search')).map((call) => call.query.get('cursor'))).toEqual([null, 'queue-20', 'queue-40'])
    } finally {
      observer.reset()
    }
  })

  it('has no pause control: the daily limit is enforced when a learner picks the examiner', async () => {
    queueServer()
    show()
    expect(await screen.findByText('Chưa có bài Writing nào chờ bạn chấm')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tạm dừng' })).not.toBeInTheDocument()
    expect(calls.some((call) => call.path.startsWith('/api/users/examiners/'))).toBe(false)
  })

  it('says so when nothing waits, and when the list cannot be loaded', async () => {
    queueServer()
    const { unmount } = show()
    expect(await screen.findByText('Chưa có bài Writing nào chờ bạn chấm')).toBeInTheDocument()
    unmount()

    backend(() => json({ message: 'Dịch vụ chấm bài đang bận' }, 503))
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent('Dịch vụ chấm bài đang bận')
    expect(screen.getByText(/Không tải được số liệu/)).toBeInTheDocument()
  })

  it('shows no banner for a grading finished elsewhere: the toast is raised where the grading is completed', async () => {
    queueServer()
    show('/examiner/grading/writing', { completed: true })

    await screen.findByRole('status', { name: 'Số liệu hàng đợi' })
    expect(screen.queryByText(/Đã hoàn tất chấm bài/)).not.toBeInTheDocument()
  })
})

describe('GradedReviewPage', () => {
  beforeEach(setup)
  afterEach(teardown)
  const open = () => show(`/examiner/grading/writing/${jobId}/review`)

  it('shows what the examiner gave, the marked errors and the essay, read-only and without any learner identity', async () => {
    backend(({ path }) => (path === `/api/assessments/examiners/me/completed/${jobId}` ? json(gradedReview()) : json({}, 404)))
    open()

    const result = await screen.findByRole('region', { name: 'Kết quả bạn đã chấm' })
    expect(result).toHaveTextContent('6.5')
    expect(result).toHaveTextContent('Task Response / Achievement')
    expect(result).toHaveTextContent('Trả lời đủ ý.')
    expect(result).toHaveTextContent('Bài khá, cần chia động từ.')
    expect(screen.getByRole('region', { name: 'Đề bài' })).toHaveTextContent('Some people think cities should plant trees.')
    expect(screen.getByRole('region', { name: 'Bài viết của học viên' }).querySelector('mark')).toHaveTextContent('have rose')
    const errors = screen.getByRole('region', { name: 'Các lỗi đã ghi nhận' })
    expect(errors).toHaveTextContent('have rose')
    expect(errors).toHaveTextContent('have risen')
    expect(errors).toHaveTextContent('VERB_FORM')
    expect(screen.getByRole('link', { name: /Về danh sách đã chấm/ })).toHaveAttribute('href', '/examiner/grading/writing?tab=done')
    expect(screen.queryByRole('button', { name: /Hoàn tất|Lưu nháp/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Học viên:/)).not.toBeInTheDocument()
    expect(calls.every((call) => call.method === 'GET')).toBe(true)
  })

  it('shows the chart of a Task 1 prompt under the prompt', async () => {
    backend(() => json(gradedReview({ images: [{ url: 'https://cdn.example/chart.png', altText: 'Bar chart of sales' }] })))
    open()

    const prompt = await screen.findByRole('region', { name: 'Đề bài' })
    expect(within(prompt).getByRole('img', { name: 'Bar chart of sales' })).toHaveAttribute('src', 'https://cdn.example/chart.png')
  })

  it('leaves out the error list when nothing was marked', async () => {
    backend(() => json(gradedReview({ annotations: null, errorCodes: [] })))
    open()

    await screen.findByRole('region', { name: 'Kết quả bạn đã chấm' })
    expect(screen.queryByRole('region', { name: 'Các lỗi đã ghi nhận' })).not.toBeInTheDocument()
  })

  it('says so when the review is not the examiner’s or is not finished', async () => {
    backend(() => json({ message: 'Graded review not found' }, 404))
    open()

    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})

describe('GradingJobRedirect: where a notice about one job leads', () => {
  beforeEach(setup)
  afterEach(teardown)

  it('opens the Speaking queue for a Speaking job and the Writing queue for a Writing job', async () => {
    queueServer({ queued: [entry({ skill: 'SPEAKING', task: null }), entry({ id: otherJob })] })
    show(`/examiner/grading/job/${jobId}`)

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/examiner/grading/speaking'))
    expect(screen.getByRole('heading', { name: 'Chấm Speaking' })).toBeInTheDocument()
    cleanup()

    queueServer({ queued: [entry({ skill: 'SPEAKING', task: null }), entry({ id: otherJob })] })
    show(`/examiner/grading/job/${otherJob}`)

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/examiner/grading/writing'))
    expect(screen.getByRole('heading', { name: 'Hàng đợi chấm bài' })).toBeInTheDocument()
  })

  it('leads to the examiner home when the job is no longer open', async () => {
    queueServer({ queued: [entry({ id: otherJob })] })
    show(`/examiner/grading/job/${thirdJob}`)

    expect(await screen.findByText('Trang chủ giám khảo')).toBeInTheDocument()
  })

  it('says so, with a way to try again, when the jobs cannot be read', async () => {
    backend(() => json({ message: 'down' }, 503))
    show(`/examiner/grading/job/${jobId}`)

    expect(await screen.findByRole('button', { name: /Thử lại/ })).toBeInTheDocument()
  })
})

describe('SpeakingQueuePage', () => {
  beforeEach(setup)
  afterEach(teardown)

  it('lists only the Speaking jobs and opens each on the Speaking grading screen', async () => {
    queueServer({ queued: [entry({ skill: 'SPEAKING', task: null }), entry({ id: otherJob })] })
    show('/examiner/grading/speaking')

    expect(await screen.findByRole('link', { name: 'Chấm bài' })).toHaveAttribute('href', `/examiner/grading/speaking/${jobId}`)
    const rows = rowsOfTable()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent('Speaking')
    expect(rows[0]).not.toHaveTextContent('Writing')
  })

  it('says there is nothing to grade yet', async () => {
    queueServer()
    show('/examiner/grading/speaking')

    expect(await screen.findByText('Chưa có bài Speaking nào chờ bạn chấm')).toBeInTheDocument()
  })
})

describe('SpeakingGradingPage', () => {
  beforeEach(setup)
  afterEach(teardown)

  const speakingJob = (overrides = {}) => ({
    jobId, attemptId: null, attemptItemId: null, prompt: 'Part 1: Hometown', essay: null, task: null, rubric: null, source: 'PRACTICE', skill: 'SPEAKING',
    recordings: [{ index: 0, partNo: 1, questionNo: 1, question: 'Do you work or study?', durationMs: 12000 }], ...overrides,
  })
  /** A lesson's answer by default: only it has the list of errors heard, free practice of the four skills does not. */
  function speakingServer({ draft = null as unknown, complete = () => json(null, 204), source = 'LESSON' }: { draft?: unknown; complete?: () => Response; source?: string } = {}) {
    backend(({ path, method, query }) => {
      if (path.endsWith('/claim')) return json(entry({ status: 'PROCESSING', skill: 'SPEAKING' }))
      if (path.endsWith('/essay')) return json(speakingJob({ source }))
      if (path.endsWith('/draft') && method === 'GET') return draft ? json({ payload: draft, savedAt: '2026-12-02T09:00:00Z' }) : json(null, 204)
      if (path.endsWith('/draft')) return json(null, 204)
      if (path.endsWith('/recordings/0/url')) return json({ url: 'https://signed.example/a.wav', expiresInSeconds: 900 })
      if (path.endsWith('/model-answers') && method === 'POST') return json({ mediaReference: MODEL_KEY, contentType: 'audio/webm', sizeBytes: 1 }, 201)
      if (path.endsWith('/model-answer-url')) return json({ url: 'https://signed.example/model.webm', expiresInSeconds: 900 })
      if (path.endsWith('/human-review') && method === 'POST') return complete()
      if (path === '/api/content/admin/error-types/search') return errorCatalog(query)
      return json({})
    })
  }

  /** The player at a moment, since jsdom plays nothing. */
  function playerAt(seconds: number) {
    Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { configurable: true, get: () => seconds, set: () => undefined })
    HTMLMediaElement.prototype.pause = vi.fn()
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined)
  }

  async function gradeFourCriteria() {
    for (const label of ['Fluency & Coherence', 'Lexical Resource', 'Grammatical Range & Accuracy', 'Pronunciation']) {
      fireEvent.change(screen.getByLabelText(`Band ${label}`), { target: { value: '6.5' } })
      fireEvent.change(screen.getByLabelText(`Nhận xét ${label}`), { target: { value: 'Ổn.' } })
    }
  }

  function writeSummary() {
    fireEvent.change(screen.getByLabelText('Điểm mạnh'), { target: { value: 'Tự tin.' } })
    fireEvent.change(screen.getByLabelText('Việc cần sửa trước 1'), { target: { value: 'Mở rộng câu trả lời' } })
    fireEvent.change(screen.getByLabelText('Để lên band kế tiếp'), { target: { value: 'Thêm lý do và ví dụ.' } })
  }

  const posted = () => calls.find((call) => call.method === 'POST' && call.path.endsWith('/human-review'))!.body as {
    band: number; feedback: string; criteria: { criterion: string }[]; annotations: unknown[]; errorCodes: unknown[]
    speakingDetail: { notes: { recordingIndex: number; atMs: number; category: string; note: string; suggestion?: string }[]
      questions: { recordingIndex: number; comment?: string; modelAnswerAudio?: string }[]
      summary: { strengths: string; fixFirst: string[]; nextBand: string } }
  }

  it('shows the questions, plays an answer from a signed address and grades the four Speaking criteria with a summary', async () => {
    speakingServer()
    show(`/examiner/grading/speaking/${jobId}`)

    expect(await screen.findByText('Do you work or study?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Nghe bản ghi/ }))
    await waitFor(() => expect(screen.getByLabelText('Bản ghi Part 1, câu 1')).toHaveAttribute('src', 'https://signed.example/a.wav'))
    expect(screen.getByRole('button', { name: 'Hoàn tất chấm' })).toBeDisabled()
    await gradeFourCriteria()
    // The summary is what the learner reads first: without it the review cannot be completed.
    expect(screen.getByRole('button', { name: 'Hoàn tất chấm' })).toBeDisabled()
    writeSummary()

    expect(screen.getByLabelText('Band tổng')).toHaveTextContent('6.5')
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất chấm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn tất' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'POST' && call.path.endsWith('/human-review'))).toBe(true))
    const body = posted()
    expect(body.band).toBe(6.5)
    expect(body.criteria.map((item) => item.criterion)).toEqual(['FC', 'LR', 'GRA', 'PR'])
    expect(body.annotations).toEqual([])
    expect(body.errorCodes).toEqual([])
    expect(body.speakingDetail.summary).toEqual({ strengths: 'Tự tin.', fixFirst: ['Mở rộng câu trả lời'], nextBand: 'Thêm lý do và ví dụ.' })
    // The general feedback of the contract is written from the summary.
    expect(body.feedback).toContain('Điểm mạnh\nTự tin.')
    expect(body.feedback).toContain('1. Mở rộng câu trả lời')
  })

  it('pins a note to the moment the player is at, lists it, and sends it with the comment and the recorded model answer of the question', async () => {
    speakingServer()
    playerAt(12.5)
    show(`/examiner/grading/speaking/${jobId}`)
    await screen.findByText('Do you work or study?')
    expect(screen.getByRole('button', { name: /Ghi chú tại mốc hiện tại/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /Nghe bản ghi/ }))
    await screen.findByLabelText('Bản ghi Part 1, câu 1')

    fireEvent.click(screen.getByRole('button', { name: /Ghi chú tại mốc hiện tại/ }))
    expect(within(screen.getByRole('group', { name: 'Ghi chú mới' })).getByText('0:12')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Thêm ghi chú' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Hãy viết ghi chú')
    fireEvent.click(screen.getByRole('button', { name: 'Ngữ pháp' }))
    fireEvent.change(screen.getByLabelText('Lỗi hoặc điểm cần lưu ý'), { target: { value: 'Thiếu chủ ngữ.' } })
    fireEvent.change(screen.getByLabelText('Gợi ý sửa'), { target: { value: 'I work at a bank.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm ghi chú' }))

    expect(await screen.findByText(/Thiếu chủ ngữ./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ngữ pháp lúc 0:12/ })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Nhận xét câu này'), { target: { value: 'Câu trả lời quá ngắn.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thu giọng mẫu' }))
    expect(await screen.findByLabelText('Giọng mẫu đã thu')).toBeInTheDocument()
    await gradeFourCriteria()
    writeSummary()
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất chấm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn tất' }))

    
    await waitFor(() => expect(calls.some((call) => call.method === 'POST' && call.path.endsWith('/human-review'))).toBe(true))
    const detail = posted().speakingDetail
    expect(detail.notes).toEqual([{ recordingIndex: 0, atMs: 12500, category: 'GRAMMAR', note: 'Thiếu chủ ngữ.', suggestion: 'I work at a bank.' }])
    expect(detail.questions).toEqual([{ recordingIndex: 0, comment: 'Câu trả lời quá ngắn.', modelAnswerAudio: MODEL_KEY }])
    const upload = calls.find((call) => call.method === 'POST' && call.path.endsWith('/model-answers'))!
    expect(upload.body).toBeInstanceOf(FormData)
  })

  it('moves the answer back or forward by five seconds, never before the start', async () => {
    speakingServer()
    let now = 12
    const moves: number[] = []
    Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { configurable: true, get: () => now, set: (value: number) => { now = value; moves.push(value) } })
    Object.defineProperty(HTMLMediaElement.prototype, 'duration', { configurable: true, get: () => 15 })
    HTMLMediaElement.prototype.pause = vi.fn()
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined)
    show(`/examiner/grading/speaking/${jobId}`)
    await screen.findByText('Do you work or study?')
    expect(screen.queryByRole('button', { name: 'Tiến 5 giây' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Nghe bản ghi/ }))
    await screen.findByLabelText('Bản ghi Part 1, câu 1')

    fireEvent.click(screen.getByRole('button', { name: 'Lùi 5 giây' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lùi 5 giây' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lùi 5 giây' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tiến 5 giây' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tiến 5 giây' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tiến 5 giây' }))
    expect(moves).toEqual([7, 2, 0, 5, 10, 15])
  })

  it('removes a note, and saves the notes and summary in the draft', async () => {
    speakingServer()
    playerAt(3)
    show(`/examiner/grading/speaking/${jobId}`)
    await screen.findByText('Do you work or study?')
    fireEvent.click(screen.getByRole('button', { name: /Nghe bản ghi/ }))
    await screen.findByLabelText('Bản ghi Part 1, câu 1')
    fireEvent.click(screen.getByRole('button', { name: /Ghi chú tại mốc hiện tại/ }))
    fireEvent.change(screen.getByLabelText('Lỗi hoặc điểm cần lưu ý'), { target: { value: 'Ngập ngừng.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm ghi chú' }))
    expect(await screen.findByText('Ngập ngừng.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xóa ghi chú lúc 0:03' }))
    expect(screen.queryByText('Ngập ngừng.')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Ghi chú tại mốc hiện tại/ }))
    fireEvent.change(screen.getByLabelText('Lỗi hoặc điểm cần lưu ý'), { target: { value: 'Phát âm âm cuối.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm ghi chú' }))
    fireEvent.change(screen.getByLabelText('Điểm mạnh'), { target: { value: 'Tự tin.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'PUT' && call.path.endsWith('/draft'))).toBe(true))
    const saved = calls.find((call) => call.method === 'PUT' && call.path.endsWith('/draft'))!.body as { speakingDetail: { notes: { note: string; category: string }[]; summary: { strengths: string } } }
    expect(saved.speakingDetail.notes).toEqual([expect.objectContaining({ note: 'Phát âm âm cuối.', category: 'PRONUNCIATION' })])
    expect(saved.speakingDetail.summary.strengths).toBe('Tự tin.')
  })

  it('brings back the notes, the comments and the summary of a saved draft', async () => {
    speakingServer({
      draft: {
        band: null, criteria: [], feedback: '', annotations: [],
        speakingDetail: {
          notes: [{ recordingIndex: 0, atMs: 5000, category: 'VOCABULARY', note: 'Lặp từ nice.' }],
          questions: [{ recordingIndex: 0, comment: 'Nháp nhận xét.', modelAnswerAudio: MODEL_KEY }],
          summary: { strengths: 'Nháp điểm mạnh.', fixFirst: ['Nháp việc 1'], nextBand: 'Nháp band.' },
        },
      },
    })
    show(`/examiner/grading/speaking/${jobId}`)

    expect(await screen.findByText('Lặp từ nice.')).toBeInTheDocument()
    expect(screen.getByLabelText('Nhận xét câu này')).toHaveValue('Nháp nhận xét.')
    // The take of the draft was made before the reload: it plays from a signed address, and can be recorded again or deleted.
    expect(screen.getByRole('button', { name: 'Thu lại' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Nghe giọng mẫu' }))
    await waitFor(() => expect(screen.getByLabelText('Giọng mẫu đã thu')).toHaveAttribute('src', 'https://signed.example/model.webm'))
    expect(calls.find((call) => call.path.endsWith('/model-answer-url'))!.query.get('key')).toBe(MODEL_KEY)
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bản thu' }))
    expect(screen.getByRole('button', { name: 'Thu giọng mẫu' })).toBeInTheDocument()
    expect(screen.getByLabelText('Điểm mạnh')).toHaveValue('Nháp điểm mạnh.')
    expect(screen.getByLabelText('Việc cần sửa trước 1')).toHaveValue('Nháp việc 1')
    expect(screen.getByLabelText('Để lên band kế tiếp')).toHaveValue('Nháp band.')
  })

  it('offers only the active Speaking codes and sends the ones the examiner heard with the grade', async () => {
    speakingServer()
    show(`/examiner/grading/speaking/${jobId}`)
    await screen.findByText('Do you work or study?')

    const picker = screen.getByRole('region', { name: 'Lỗi nghe thấy trong bài nói' })
    await within(picker).findByRole('checkbox', { name: /SPK_WORD_CHOICE/ })
    expect(within(picker).getAllByRole('checkbox').map((box) => box.closest('label')?.textContent))
      .toEqual(['Sai thì của động từ · SPK_TENSE_ERROR', 'Chọn từ sai nghĩa · SPK_WORD_CHOICE'])
    expect(within(picker).getByText('Chưa chọn lỗi nào.')).toBeInTheDocument()
    // Choosing none is allowed; each choice can be taken back.
    fireEvent.click(within(picker).getByRole('checkbox', { name: /Chọn từ sai nghĩa/ }))
    fireEvent.click(within(picker).getByRole('checkbox', { name: /Sai thì của động từ/ }))
    fireEvent.click(within(picker).getByRole('checkbox', { name: /Chọn từ sai nghĩa/ }))
    fireEvent.click(within(picker).getByRole('checkbox', { name: /Chọn từ sai nghĩa/ }))
    expect(within(picker).getByText('Đã chọn 2 lỗi.')).toBeInTheDocument()

    await gradeFourCriteria()
    writeSummary()
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất chấm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn tất' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'POST' && call.path.endsWith('/human-review'))).toBe(true))
    expect(posted().errorCodes).toEqual(['SPK_TENSE_ERROR', 'SPK_WORD_CHOICE'])
    expect(posted().annotations).toEqual([])
  })

  it('has no list of errors heard for free practice of the four skills, and sends none', async () => {
    speakingServer({ source: 'PRACTICE' })
    show(`/examiner/grading/speaking/${jobId}`)
    await screen.findByText('Do you work or study?')

    expect(screen.queryByRole('region', { name: 'Lỗi nghe thấy trong bài nói' })).not.toBeInTheDocument()

    await gradeFourCriteria()
    writeSummary()
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất chấm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn tất' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'POST' && call.path.endsWith('/human-review'))).toBe(true))
    expect(posted().errorCodes).toEqual([])
  })

  it('keeps the chosen codes in the draft and brings back only those still offered', async () => {
    speakingServer({
      draft: { band: null, criteria: [], feedback: '', annotations: [], errorCodes: ['SPK_WORD_CHOICE', 'SPK_RETIRED', 'VERB_FORM'] },
    })
    show(`/examiner/grading/speaking/${jobId}`)
    await screen.findByText('Do you work or study?')

    const picker = screen.getByRole('region', { name: 'Lỗi nghe thấy trong bài nói' })
    expect(await within(picker).findByRole('checkbox', { name: /Chọn từ sai nghĩa/ })).toBeChecked()
    expect(calls.some((call) => call.path.endsWith('/error-types/search') && call.query.get('codes') === 'SPK_WORD_CHOICE,SPK_RETIRED,VERB_FORM' && call.query.get('skill') === 'SPEAKING')).toBe(true)
    expect(within(picker).getByRole('checkbox', { name: /Sai thì của động từ/ })).not.toBeChecked()
    expect(within(picker).getByText('Đã chọn 1 lỗi.')).toBeInTheDocument()

    fireEvent.click(within(picker).getByRole('checkbox', { name: /Sai thì của động từ/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT' && call.path.endsWith('/draft'))).toBe(true))
    const saved = calls.find((call) => call.method === 'PUT' && call.path.endsWith('/draft'))!.body as { errorCodes: string[] }
    expect(saved.errorCodes).toEqual(['SPK_WORD_CHOICE', 'SPK_TENSE_ERROR'])
  })

  it('rounds the overall band to the nearest half band', async () => {
    speakingServer()
    show(`/examiner/grading/speaking/${jobId}`)
    await screen.findByText('Do you work or study?')
    const bands: Record<string, string> = { 'Fluency & Coherence': '6', 'Lexical Resource': '6', 'Grammatical Range & Accuracy': '6.5', Pronunciation: '7' }
    for (const [label, value] of Object.entries(bands)) fireEvent.change(screen.getByLabelText(`Band ${label}`), { target: { value } })

    expect(screen.getByLabelText('Band tổng')).toHaveTextContent('6.5')
  })
})

describe('WritingGradingPage', () => {
  beforeEach(setup)
  afterEach(teardown)

  const open = async () => { show(`/examiner/grading/writing/${jobId}`); await screen.findByText(/dramatically/); await screen.findByRole('radio', { name: /Verb form/ }) }
  const band = (label: string, value: string) => fireEvent.change(screen.getByLabelText(`Band ${label}`), { target: { value } })
  const comment = (label: string, value: string) => fireEvent.change(screen.getByLabelText(`Nhận xét ${label}`), { target: { value } })
  const CRITERIA_LABELS = ['Task Response / Achievement', 'Coherence and Cohesion', 'Lexical Resource', 'Grammatical Range and Accuracy']
  const gradeEverything = () => {
    CRITERIA_LABELS.forEach((label, index) => { band(label, ['6', '6.5', '7', '6.5'][index]); comment(label, `Nhận xét ${index + 1}`) })
    fireEvent.change(screen.getByLabelText('Nhận xét chung'), { target: { value: 'Bài khá, cần chia động từ.' } })
  }
  const taskPoints = [{ code: '50000000-0000-4000-8000-000000000001', criterion: 'Nêu rõ quan điểm' },
    { code: '50000000-0000-4000-8000-000000000002', criterion: 'Dẫn chứng cho quan điểm' }]

  it('requires every task point, focuses the missing judgment and submits bands alongside the judgments', async () => {
    workspaceServer({ essayBody: essay({ taskPoints }) })
    await open()
    gradeEverything()
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất chấm' }))
    const block = screen.getByRole('region', { name: 'KP của đề' })
    expect(within(block).getByRole('alert')).toHaveTextContent('Hãy chọn Đạt hoặc Chưa đạt cho mọi KP của đề.')
    expect(within(block).getAllByRole('radio')[0]).toHaveFocus()
    fireEvent.click(within(screen.getByRole('group', { name: 'Nêu rõ quan điểm' })).getByRole('radio', { name: 'Đạt' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Dẫn chứng cho quan điểm' })).getByRole('radio', { name: 'Chưa đạt' }))
    expect(within(block).queryByRole('alert')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT')).toBe(true))
    expect(calls.find((call) => call.method === 'PUT')?.body).toMatchObject({ taskPoints: [
      { code: taskPoints[0].code, judgment: 'PASS' }, { code: taskPoints[1].code, judgment: 'FAIL' },
    ] })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Hoàn tất chấm' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất chấm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn tất' }))
    await waitFor(() => expect(calls.some((call) => call.path.endsWith('/human-review') && call.method === 'POST')).toBe(true))
    expect(calls.find((call) => call.path.endsWith('/human-review') && call.method === 'POST')?.body).toMatchObject({
      band: 6.5, taskPoints: [{ code: taskPoints[0].code, judgment: 'PASS' }, { code: taskPoints[1].code, judgment: 'FAIL' }],
    })
  })

  it('restores only valid task point judgments from a saved draft', async () => {
    workspaceServer({ essayBody: essay({ taskPoints }), draft: { savedAt: '2026-12-09T00:00:00Z', payload: {
      taskPoints: [{ code: taskPoints[0].code, judgment: 'FAIL' }, { code: taskPoints[1].code, judgment: 'MAYBE' }, { code: 'old', judgment: 'PASS' }],
    } } })
    await open()
    expect(within(screen.getByRole('group', { name: 'Nêu rõ quan điểm' })).getByRole('radio', { name: 'Chưa đạt' })).toBeChecked()
    expect(within(screen.getByRole('group', { name: 'Dẫn chứng cho quan điểm' })).getAllByRole('radio').every((radio) => !(radio as HTMLInputElement).checked)).toBe(true)
  })
  const markError = (excerpt = 'have rose') => {
    fireEvent.change(screen.getByLabelText(/Đoạn có lỗi/), { target: { value: excerpt } })
    fireEvent.click(screen.getByRole('radio', { name: /Verb form · VERB_FORM/ }))
    fireEvent.change(screen.getByLabelText('Gợi ý sửa'), { target: { value: 'have risen' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm lỗi' }))
  }

  it('shows the chart the learner saw under the prompt, and enlarges it in a dialog', async () => {
    workspaceServer({ essayBody: essay({ task: 'TASK_1', images: [{ url: 'https://cdn.example/chart.png', altText: null }] }) })
    await open()

    const prompt = screen.getByRole('region', { name: 'Đề bài' })
    expect(within(prompt).getByRole('img', { name: 'Biểu đồ của đề bài' })).toHaveAttribute('src', 'https://cdn.example/chart.png')

    // Large view in a dialog, not a link: a `data:` chart cannot be opened as a page.
    expect(within(prompt).queryByRole('link')).not.toBeInTheDocument()
    fireEvent.click(within(prompt).getByRole('button', { name: /Phóng to biểu đồ/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('img', { name: 'Biểu đồ của đề bài' })).toHaveAttribute('src', 'https://cdn.example/chart.png')
  })

  it('takes the job first, then shows the prompt and the essay without any learner identity', async () => {
    workspaceServer()
    await open()

    expect(calls[0].method).toBe('POST')
    expect(calls[0].path).toBe(`/api/assessments/grading-jobs/${jobId}/claim`)
    expect(calls.map((call) => call.path)).toEqual(expect.arrayContaining([`/api/assessments/grading-jobs/${jobId}/essay`, `/api/assessments/grading-jobs/${jobId}/human-review/draft`, '/api/content/admin/error-types/search']))
    expect(screen.getByText('Some people think cities should plant trees.')).toBeInTheDocument()
    expect(screen.getByText(/Bạn không thấy tên học viên/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Bài viết của học viên' })).toHaveTextContent(ESSAY)
    expect(screen.queryByText(/Học viên:/)).not.toBeInTheDocument()
  })

  it('offers only the active error kinds that apply to an essay, grouped by kind', async () => {
    workspaceServer()
    await open()

    const picker = screen.getByRole('group', { name: 'Các mã lỗi phù hợp' })
    const kinds = within(picker).getAllByRole('radio').map((option) => option.closest('label')?.textContent)
    expect(kinds).toEqual(['Verb form · VERB_FORM', 'Linker misuse · LINKER_MISUSE'])
    fireEvent.change(screen.getByLabelText('Nhóm lỗi'), { target: { value: 'COHERENCE' } })
    await waitFor(() => expect(within(picker).getAllByRole('radio').map((option) => option.closest('label')?.textContent)).toEqual(['Linker misuse · LINKER_MISUSE']))
    expect(calls.filter((call) => call.path.endsWith('/error-types/search')).at(-1)?.query.get('category')).toBe('COHERENCE')
  })

  it('marks an error from a typed quote: it is highlighted, numbered and listed with its correction', async () => {
    workspaceServer()
    await open()

    markError()

    expect(screen.getByText(/Lỗi đã ghi nhận \(1\)/)).toBeInTheDocument()
    const region = screen.getByRole('region', { name: 'Bài viết của học viên' })
    expect(region.querySelector('mark')).toHaveTextContent('have rose')
    expect(screen.getByText('have risen')).toBeInTheDocument()
    expect(screen.getByText('Verb form')).toBeInTheDocument()
    expect(screen.getByLabelText(/Đoạn có lỗi/)).toHaveValue('')
    fireEvent.click(screen.getByRole('button', { name: 'Xóa lỗi 1' }))
    expect(screen.getByText('Chưa ghi nhận lỗi nào.')).toBeInTheDocument()
    expect(region.querySelector('mark')).toBeNull()
  })

  it('shows why an error cannot be marked and keeps what was typed', async () => {
    workspaceServer()
    await open()

    fireEvent.change(screen.getByLabelText(/Đoạn có lỗi/), { target: { value: 'not in the essay' } })
    fireEvent.click(screen.getByRole('radio', { name: /Verb form · VERB_FORM/ }))
    fireEvent.change(screen.getByLabelText('Gợi ý sửa'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm lỗi' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy đoạn này trong bài viết.')
    expect(screen.getByLabelText(/Đoạn có lỗi/)).toHaveValue('not in the essay')
  })

  it('fills the quote from the text the examiner selected in the essay', async () => {
    workspaceServer()
    await open()
    const region = screen.getByRole('region', { name: 'Bài viết của học viên' })
    const text = region.querySelector('span')!.firstChild!
    vi.spyOn(window, 'getSelection').mockReturnValue({
      isCollapsed: false, rangeCount: 1, removeAllRanges: vi.fn(),
      getRangeAt: () => ({ commonAncestorContainer: text, startContainer: text, startOffset: 4, endContainer: text, endOffset: 10 }),
    } as unknown as Selection)

    fireEvent.mouseUp(region)

    expect(screen.getByLabelText(/Đoạn có lỗi/)).toHaveValue('figure')
  })

  it('works the overall band out from the four criteria, with no way to type or pick it, and only allows finishing when ready', async () => {
    workspaceServer()
    await open()
    const finish = screen.getByRole('button', { name: 'Hoàn tất chấm' })
    expect(finish).toBeDisabled()
    expect(screen.getByLabelText('Band tổng')).toHaveTextContent('—')
    expect(screen.getByText(/Chấm đủ 4 tiêu chí, band tổng sẽ tự hiện/)).toBeInTheDocument()

    gradeEverything()

    // The overall band is shown, not an input: nothing to type in, no plus or minus, no quick picks for it.
    const overall = screen.getByLabelText('Band tổng')
    expect(overall).toHaveTextContent('6.5')
    expect(overall.tagName).toBe('OUTPUT')
    expect(screen.queryByRole('textbox', { name: 'Band tổng' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Tăng Band tổng|Giảm Band tổng/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Chọn nhanh Band tổng' })).not.toBeInTheDocument()
    // The working is on screen, so the examiner can check it: (6.0 + 6.5 + 7.0 + 6.5) ÷ 4 = 6.5.
    expect(screen.getByText('(6.0 + 6.5 + 7.0 + 6.5) ÷ 4 = 6.5, làm tròn thành 6.5.')).toBeInTheDocument()
    expect(finish).toBeEnabled()
  })

  it('follows the criteria: change one and the overall band changes with it, rounded to the nearest half band', async () => {
    workspaceServer()
    await open()
    gradeEverything()
    expect(screen.getByLabelText('Band tổng')).toHaveTextContent('6.5')

    // Lexical 7.0 → 5.5: (6.0 + 6.5 + 5.5 + 6.5) ÷ 4 = 6.125, which rounds down to 6.0.
    const lexical = screen.getByLabelText('Band Lexical Resource')
    fireEvent.change(lexical, { target: { value: '5.5' } })
    fireEvent.blur(lexical)

    expect(screen.getByLabelText('Band tổng')).toHaveTextContent('6.0')
    expect(screen.getByText('(6.0 + 6.5 + 5.5 + 6.5) ÷ 4 = 6.125, làm tròn thành 6.0.')).toBeInTheDocument()
  })
  it('scores a criterion with the plus and minus buttons, half a band at a time', async () => {
    workspaceServer()
    await open()
    const field = () => screen.getByLabelText('Band Lexical Resource')

    // Nothing is filled in: the box is empty, and the first press is half a band.
    expect(field()).toHaveValue('')
    fireEvent.click(screen.getByRole('button', { name: 'Tăng Band Lexical Resource' }))
    expect(field()).toHaveValue('0.5')

    // A usual band is one click away, then the buttons move from there.
    fireEvent.click(within(screen.getByRole('group', { name: 'Chọn nhanh Band Lexical Resource' })).getByRole('button', { name: '6.0' }))
    expect(field()).toHaveValue('6.0')
    fireEvent.click(screen.getByRole('button', { name: 'Tăng Band Lexical Resource' }))
    expect(field()).toHaveValue('6.5')
    fireEvent.click(screen.getByRole('button', { name: 'Giảm Band Lexical Resource' }))
    fireEvent.click(screen.getByRole('button', { name: 'Giảm Band Lexical Resource' }))
    expect(field()).toHaveValue('5.5')
  })

  it('adds a usual sentence to a comment with one click, and does not add it twice', async () => {
    workspaceServer()
    await open()
    const box = () => screen.getByLabelText('Nhận xét Grammatical Range and Accuracy')
    const group = screen.getByRole('group', { name: 'Gợi ý cho Nhận xét Grammatical Range and Accuracy' })

    fireEvent.click(within(group).getByRole('button', { name: /Còn lỗi chia động từ và thì/ }))
    fireEvent.click(within(group).getByRole('button', { name: /Hay sai mạo từ/ }))
    fireEvent.click(within(group).getByRole('button', { name: /Còn lỗi chia động từ và thì/ }))

    expect(box()).toHaveValue('Còn lỗi chia động từ và thì. Hay sai mạo từ và số ít, số nhiều.')
  })

  it('puts the essay and the scoring side by side with a bar to resize them', async () => {
    workspaceServer()
    await open()

    const bar = screen.getByRole('separator', { name: 'Kéo để đổi độ rộng hai cột' })
    expect(bar).toHaveAttribute('aria-valuenow', '58')
    fireEvent.keyDown(bar, { key: 'ArrowRight' })
    expect(bar).toHaveAttribute('aria-valuenow', '60')
    fireEvent.click(screen.getByRole('button', { name: 'Mở rộng chấm điểm' }))
    expect(bar).toHaveAttribute('aria-valuenow', '36')
    expect(screen.getByRole('region', { name: 'Chấm điểm' })).toBeInTheDocument()
  })

  it('saves a draft with what is filled in so far and says so in a toast', async () => {
    workspaceServer()
    await open()
    band('Task Response / Achievement', '6')
    markError()

    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }))

    expect(await screen.findByText('Đã lưu nháp.')).toBeInTheDocument()
    const put = calls.find((call) => call.method === 'PUT')!
    expect(put.path).toBe(`/api/assessments/grading-jobs/${jobId}/human-review/draft`)
    expect(put.body).toMatchObject({
      band: null, feedback: '', errorCodes: ['VERB_FORM'],
      criteria: [{ criterion: 'taskResponse', band: 6, comment: '' }, { criterion: 'coherence', band: null, comment: '' }, { criterion: 'lexical', band: null, comment: '' }, { criterion: 'grammar', band: null, comment: '' }],
      annotations: [{ excerpt: 'have rose', start: 11, end: 20, errorCode: 'VERB_FORM', suggestion: 'have risen' }],
    })
  })

  it('brings back a saved draft', async () => {
    workspaceServer({ draft: { savedAt: '2026-10-21T13:41:00Z', payload: {
      band: 6.5, feedback: 'Bài khá.',
      criteria: [{ criterion: 'taskResponse', band: 6, comment: 'Trả lời đủ ý.' }, { criterion: 'coherence', band: 6.5, comment: 'Mạch lạc.' }],
      annotations: [{ excerpt: 'have rose', start: 11, end: 20, errorCode: 'VERB_FORM', suggestion: 'have risen' }, { excerpt: 'gone', start: 0, end: 4, errorCode: 'X', suggestion: 'y' }],
    } } })
    await open()

    expect(screen.getByLabelText('Band Task Response / Achievement')).toHaveValue('6.0')
    expect(screen.getByLabelText('Nhận xét Task Response / Achievement')).toHaveValue('Trả lời đủ ý.')
    expect(screen.getByLabelText('Nhận xét chung')).toHaveValue('Bài khá.')
    expect(screen.getByText(/Lỗi đã ghi nhận \(1\)/)).toBeInTheDocument()
  })

  it('asks for confirmation, then sends the contract body and returns to the queue', async () => {
    workspaceServer()
    await open()
    markError()
    gradeEverything()

    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất chấm' }))
    expect(calls.some((call) => call.path.endsWith('/human-review') && call.method === 'POST')).toBe(false)
    fireEvent.click(within(screen.getByRole('group', { name: 'Xác nhận hoàn tất' })).getByRole('button', { name: 'Xác nhận hoàn tất' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/examiner/grading/writing'))
    expect(await screen.findByText(/Đã hoàn tất chấm bài/)).toBeInTheDocument()
    const post = calls.find((call) => call.method === 'POST' && call.path.endsWith('/human-review'))!
    expect(post.path).toBe(`/api/assessments/grading-jobs/${jobId}/human-review`)
    expect(post.body).toEqual({
      band: 6.5,
      criteria: [
        { criterion: 'taskResponse', band: 6, comment: 'Nhận xét 1' }, { criterion: 'coherence', band: 6.5, comment: 'Nhận xét 2' },
        { criterion: 'lexical', band: 7, comment: 'Nhận xét 3' }, { criterion: 'grammar', band: 6.5, comment: 'Nhận xét 4' },
      ],
      errorCodes: ['VERB_FORM'],
      feedback: 'Bài khá, cần chia động từ.',
      annotations: [{ excerpt: 'have rose', start: 11, end: 20, errorCode: 'VERB_FORM', suggestion: 'have risen' }],
    })
  })

  it('goes back to grading when the examiner does not confirm', async () => {
    workspaceServer()
    await open()
    gradeEverything()

    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất chấm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại chấm' }))

    expect(screen.getByRole('button', { name: 'Hoàn tất chấm' })).toBeEnabled()
    expect(screen.queryByRole('group', { name: 'Xác nhận hoàn tất' })).not.toBeInTheDocument()
  })

  it('shows the reason the server refused and keeps everything that was filled in', async () => {
    workspaceServer({ complete: () => json({ message: 'Mã lỗi không có trong danh mục' }, 422) })
    await open()
    markError()
    gradeEverything()

    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất chấm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn tất' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Mã lỗi không có trong danh mục')
    expect(screen.getByLabelText('Nhận xét chung')).toHaveValue('Bài khá, cần chia động từ.')
    expect(screen.getByText(/Lỗi đã ghi nhận \(1\)/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hoàn tất chấm' })).toBeEnabled()
    expect(screen.getByTestId('location')).toHaveTextContent(`/examiner/grading/writing/${jobId}`)
  })

  it('stops with the reason when the job cannot be taken, and does not read the essay', async () => {
    workspaceServer({ claim: () => json({ message: 'Bài này đã có giám khảo khác' }, 409) })
    show(`/examiner/grading/writing/${jobId}`)

    expect(await screen.findByRole('alert')).toHaveTextContent('Bài này đã có giám khảo khác')
    expect(calls.some((call) => call.path.endsWith('/essay'))).toBe(false)
  })

  it('explains that work belonging to an exam attempt cannot be graded here, and shows no form', async () => {
    workspaceServer({ essayBody: essay({ attemptId: otherJob, attemptItemId: otherJob, source: 'MOCK' }) })
    show(`/examiner/grading/writing/${jobId}`)

    expect(await screen.findByRole('alert')).toHaveTextContent('chưa chấm được trên màn hình này')
    expect(screen.queryByRole('button', { name: 'Hoàn tất chấm' })).not.toBeInTheDocument()
  })

  it('rejects an id that is not a UUID without calling the API', () => {
    workspaceServer()
    show('/examiner/grading/writing/not-a-uuid')

    expect(screen.getByRole('alert')).toHaveTextContent('ID bài chấm không hợp lệ.')
    expect(calls).toHaveLength(0)
  })
})

describe('WritingGradingPage: short writing', () => {
  beforeEach(setup)
  afterEach(teardown)

  const CHECKLIST = [{ code: 'OV_TREND', criterion: 'States the overall trend' }, { code: 'DATA_FIG', criterion: 'Quotes a figure' }]
  const SHORT_ESSAY = 'Sales rose sharply to 40 percent.'
  const shortEssay = (overrides = {}) => essay({ task: 'SHORT', prompt: 'Describe the main trend.', essay: SHORT_ESSAY, checklist: CHECKLIST, ...overrides })
  const open = async () => { show(`/examiner/grading/writing/${jobId}`); await screen.findByText(/Sales rose sharply/); await screen.findByRole('radio', { name: /Verb form/ }) }
  const judge = (criterion: string, label: 'Đạt' | 'Chưa đạt') =>
    fireEvent.click(within(screen.getByRole('group', { name: criterion })).getByRole('radio', { name: label }))
  const judgeAll = () => { judge('States the overall trend', 'Đạt'); judge('Quotes a figure', 'Chưa đạt') }
  const finish = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất chấm' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Xác nhận hoàn tất' })).getByRole('button', { name: 'Xác nhận hoàn tất' }))
  }
  const posted = () => calls.find((call) => call.method === 'POST' && call.path.endsWith('/human-review'))!

  it('shows the checklist with a choice per item and no band, criterion or overall band to fill in', async () => {
    workspaceServer({ essayBody: shortEssay() })
    await open()

    expect(screen.getByText(/Viết ngắn · Luyện tập/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Danh sách kiểm tra' })).toBeInTheDocument()
    for (const item of CHECKLIST) {
      const group = screen.getByRole('group', { name: item.criterion })
      expect(within(group).getAllByRole('radio').map((radio) => (radio as HTMLInputElement).checked)).toEqual([false, false])
    }
    expect(screen.getByText('Đã chấm 0 / 2 mục')).toBeInTheDocument()
    expect(screen.queryByLabelText('Band tổng')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/^Band /)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/^Nhận xét Task Response/)).not.toBeInTheDocument()
    expect(screen.getByText(/Chấm Đạt hoặc Chưa đạt cho từng mục/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hoàn tất chấm' })).toBeDisabled()
  })

  it('opens "Hoàn tất chấm" only once every item is judged', async () => {
    workspaceServer({ essayBody: shortEssay() })
    await open()

    judge('States the overall trend', 'Đạt')
    expect(screen.getByText('Đã chấm 1 / 2 mục')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hoàn tất chấm' })).toBeDisabled()

    judge('Quotes a figure', 'Chưa đạt')
    expect(screen.getByText('Đã chấm 2 / 2 mục')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hoàn tất chấm' })).toBeEnabled()

    // Changing a verdict keeps the item judged.
    judge('Quotes a figure', 'Đạt')
    expect(screen.getByText('Đã chấm 2 / 2 mục')).toBeInTheDocument()
  })

  it('sends the judgment of every item and the marked errors, with no band, criteria or comment, then returns to the queue', async () => {
    workspaceServer({ essayBody: shortEssay() })
    await open()
    fireEvent.change(screen.getByLabelText(/Đoạn có lỗi/), { target: { value: 'rose sharply' } })
    fireEvent.click(screen.getByRole('radio', { name: /Verb form · VERB_FORM/ }))
    fireEvent.change(screen.getByLabelText('Gợi ý sửa'), { target: { value: 'increased sharply' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm lỗi' }))
    judgeAll()
    finish()

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/examiner/grading/writing'))
    expect(await screen.findByText(/Đã hoàn tất chấm bài/)).toBeInTheDocument()
    expect(posted().path).toBe(`/api/assessments/grading-jobs/${jobId}/human-review`)
    expect(posted().body).toEqual({
      checklist: [{ code: 'OV_TREND', judgment: 'PASS' }, { code: 'DATA_FIG', judgment: 'FAIL' }],
      errorCodes: ['VERB_FORM'],
      annotations: [{ excerpt: 'rose sharply', start: 6, end: 18, errorCode: 'VERB_FORM', suggestion: 'increased sharply' }],
    })
  })

  it('adds the optional comment when one is written', async () => {
    workspaceServer({ essayBody: shortEssay() })
    await open()
    fireEvent.change(screen.getByLabelText('Nhận xét thêm'), { target: { value: 'Cần dẫn số liệu.' } })
    judgeAll()
    finish()

    await waitFor(() => expect(posted()).toBeDefined())
    expect(posted().body).toMatchObject({ feedback: 'Cần dẫn số liệu.' })
  })

  it('shows the reason the server gave when the checklist is not judged as it expects, and keeps every verdict', async () => {
    const message = 'Cần chấm đạt hoặc chưa đạt cho tất cả các mục của danh sách kiểm tra, mỗi mục một lần.'
    workspaceServer({
      essayBody: shortEssay(),
      complete: () => json({ message, code: 'CHECKLIST_INCOMPLETE', details: { expectedCodes: 'OV_TREND,DATA_FIG' } }, 422),
    })
    await open()
    judgeAll()
    finish()

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(within(screen.getByRole('group', { name: 'States the overall trend' })).getByRole('radio', { name: 'Đạt' })).toBeChecked()
    expect(within(screen.getByRole('group', { name: 'Quotes a figure' })).getByRole('radio', { name: 'Chưa đạt' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Hoàn tất chấm' })).toBeEnabled()
    expect(screen.getByTestId('location')).toHaveTextContent(`/examiner/grading/writing/${jobId}`)
  })

  it('saves a draft with the verdicts so far, an item not judged yet as null', async () => {
    workspaceServer({ essayBody: shortEssay() })
    await open()
    judge('States the overall trend', 'Chưa đạt')
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }))

    expect(await screen.findByText('Đã lưu nháp.')).toBeInTheDocument()
    const put = calls.find((call) => call.method === 'PUT')!
    expect(put.body).toEqual({
      checklist: [{ code: 'OV_TREND', judgment: 'FAIL' }, { code: 'DATA_FIG', judgment: null }],
      feedback: '', annotations: [], errorCodes: [],
    })
  })

  it('brings back the verdicts and the comment of a saved draft', async () => {
    workspaceServer({
      essayBody: shortEssay(),
      draft: { savedAt: '2026-12-07T09:00:00Z', payload: { checklist: [{ code: 'DATA_FIG', judgment: 'FAIL' }, { code: 'OV_TREND', judgment: null }], feedback: 'Nháp.' } },
    })
    await open()

    expect(within(screen.getByRole('group', { name: 'Quotes a figure' })).getByRole('radio', { name: 'Chưa đạt' })).toBeChecked()
    expect(within(screen.getByRole('group', { name: 'States the overall trend' })).getByRole('radio', { name: 'Đạt' })).not.toBeChecked()
    expect(screen.getByLabelText('Nhận xét thêm')).toHaveValue('Nháp.')
    expect(screen.getByText('Đã chấm 1 / 2 mục')).toBeInTheDocument()
  })

  it('does not offer a form for a short answer that came without a checklist', async () => {
    workspaceServer({ essayBody: shortEssay({ checklist: null }) })
    show(`/examiner/grading/writing/${jobId}`)

    expect(await screen.findByRole('alert')).toHaveTextContent('không có danh sách kiểm tra')
    expect(screen.queryByRole('button', { name: 'Hoàn tất chấm' })).not.toBeInTheDocument()
  })
})
