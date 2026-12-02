import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAccessToken, setAccessToken } from '@/lib/httpClient'
import { ReportAiResult } from './ReportAiResult'

const SUBJECT = '5b0f6c1e-2222-4a2b-9c3d-000000000001'
const REPORT_ID = '9d3f0a52-3333-4b6c-8d1e-000000000002'

const report = (overrides: Record<string, unknown> = {}) => ({
  id: REPORT_ID, subjectType: 'WRITING_SUBMISSION', subjectId: SUBJECT, reason: 'WRONG_SCORE', note: null, status: 'PENDING',
  fault: null, resolutionNote: null, refundedPoints: 0, createdAt: '2026-12-02T01:00:00Z', resolvedAt: null, ...overrides,
})

type Call = { path: string; query: URLSearchParams; method: string; body: Record<string, unknown> | null }
const calls: Call[] = []
const fetchMock = vi.fn<typeof fetch>()
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const notFound = () => json({ message: 'Chưa có báo cáo.', details: { code: 'AI_RESULT_REPORT_NOT_FOUND' } }, 404)

/** Answers the reads with `existing` (a 404 when null) and the sending with `post`. */
function backend(existing: unknown, post: () => Response = () => json(report(), 201)) {
  fetchMock.mockImplementation(async (input, options = {}) => {
    const url = new URL(String(input))
    const method = options.method ?? 'GET'
    calls.push({ path: url.pathname, query: url.searchParams, method, body: typeof options.body === 'string' ? JSON.parse(options.body) as Record<string, unknown> : null })
    if (method === 'POST') return post()
    return existing ? json(existing) : notFound()
  })
}

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
const show = (subjectType: 'WRITING_SUBMISSION' | 'SPEAKING_SUBMISSION' | 'ASSESSMENT_ESSAY' = 'WRITING_SUBMISSION', gradedAt?: string) =>
  render(<ReportAiResult gradedAt={gradedAt} subjectId={SUBJECT} subjectType={subjectType} />)
const openDialog = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Báo cáo kết quả AI' }))
  return screen.findByRole('dialog', { name: 'Báo cáo kết quả AI' })
}

describe('ReportAiResult', () => {
  beforeEach(() => { calls.length = 0; fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); setAccessToken('test-access-token') })
  afterEach(() => { clearAccessToken(); vi.unstubAllGlobals() })

  it('reads the report of the result it sits on and offers the button when there is none', async () => {
    backend(null)
    show('SPEAKING_SUBMISSION')

    expect(await screen.findByRole('button', { name: 'Báo cáo kết quả AI' })).toBeInTheDocument()
    expect(calls[0].path).toBe('/api/learning/ai-result-reports')
    expect(calls[0].query.get('subjectType')).toBe('SPEAKING_SUBMISSION')
    expect(calls[0].query.get('subjectId')).toBe(SUBJECT)
  })

  it('offers the four reasons in the form', async () => {
    backend(null)
    show()
    const dialog = await openDialog()

    for (const name of ['Nội dung không phù hợp', 'Điểm chưa đúng', 'Nhận xét chưa đúng', 'Khác']) {
      expect(within(dialog).getByRole('radio', { name })).toBeInTheDocument()
    }
  })

  it('shows what is missing in red under the field, without sending and without a toast', async () => {
    backend(null)
    show()
    const dialog = await openDialog()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))
    expect(await within(dialog).findByText('Chọn lý do báo cáo.')).toHaveAttribute('role', 'alert')
    expect(calls.some((call) => call.method === 'POST')).toBe(false)

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Khác' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))
    expect(await within(dialog).findByText('Ghi chú không được để trống khi chọn lý do Khác.')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Ghi chú')).toHaveAccessibleDescription('Ghi chú không được để trống khi chọn lý do Khác.')
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
    expect(document.querySelector('.toast-region')).toBeEmptyDOMElement()
  })

  it('refuses a note over 1000 characters', async () => {
    backend(null)
    show()
    const dialog = await openDialog()

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Điểm chưa đúng' }))
    fireEvent.change(within(dialog).getByLabelText('Ghi chú'), { target: { value: 'a'.repeat(1001) } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))

    expect(await within(dialog).findByText('Ghi chú tối đa 1000 ký tự.')).toBeInTheDocument()
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
    expect(within(dialog).getByLabelText('Ghi chú')).toHaveAccessibleDescription('Ghi chú tối đa 1000 ký tự.')
    expect(document.querySelector('.toast-region')).toBeEmptyDOMElement()
  })

  it('sends the subject, the reason and the trimmed note, then confirms in place with the status', async () => {
    backend(null, () => json(report({ reason: 'OTHER', note: 'Sai đề' }), 201))
    show('ASSESSMENT_ESSAY')
    const dialog = await openDialog()

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Khác' }))
    fireEvent.change(within(dialog).getByLabelText('Ghi chú'), { target: { value: '  Sai đề  ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))

    expect(await screen.findByText('Đã gửi báo cáo. Giám khảo sẽ xem xét.')).toBeInTheDocument()
    const sent = calls.find((call) => call.method === 'POST')!
    expect(sent.path).toBe('/api/learning/ai-result-reports')
    expect(sent.body).toEqual({ subjectType: 'ASSESSMENT_ESSAY', subjectId: SUBJECT, reason: 'OTHER', note: 'Sai đề' })
    expect(screen.getByRole('status')).toHaveTextContent('Chờ xử lý')
    expect(screen.queryByRole('button', { name: 'Báo cáo kết quả AI' })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('leaves the note out when the learner wrote none', async () => {
    backend(null)
    show()
    const dialog = await openDialog()

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Nhận xét chưa đúng' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'POST')).toBe(true))
    expect(calls.find((call) => call.method === 'POST')!.body).toEqual({ subjectType: 'WRITING_SUBMISSION', subjectId: SUBJECT, reason: 'WRONG_FEEDBACK' })
  })

  it('replaces the button with the status of a report that is waiting', async () => {
    backend(report())
    show()

    expect(await screen.findByRole('status')).toHaveTextContent('Chờ xử lý')
    expect(screen.queryByRole('button', { name: 'Báo cáo kết quả AI' })).not.toBeInTheDocument()
    expect(screen.queryByText('Đã gửi báo cáo. Giám khảo sẽ xem xét.')).not.toBeInTheDocument()
  })

  it('tells a waiting report when the examiner will answer, under "Chờ xử lý", when the server sent a date', async () => {
    backend(report({ dueAt: '2026-12-05T05:30:00Z' }))
    show()

    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('Chờ xử lý')
    expect(status).toHaveTextContent(/Giám khảo sẽ phản hồi trước \d{2}:\d{2}, \d{1,2}\/\d{1,2}\/2026/)
  })

  it('shows no deadline line without a date, for an unreadable date, or once the report is answered', async () => {
    backend(report())
    const none = show()
    expect(await screen.findByRole('status')).not.toHaveTextContent('phản hồi trước')
    none.unmount()

    backend(report({ dueAt: 'not a date' }))
    const unreadable = show()
    expect(await screen.findByRole('status')).not.toHaveTextContent('phản hồi trước')
    unreadable.unmount()

    backend(report({ status: 'DISMISSED', dueAt: '2026-12-05T05:30:00Z', resolutionNote: 'Điểm đúng.' }))
    show()
    const answered = await screen.findByRole('status')
    expect(answered).toHaveTextContent('Không chấp nhận')
    expect(answered).not.toHaveTextContent('phản hồi trước')
  })

  it('says an accepted report was a wrong score: the points returned, the result no longer counted, and the examiner note', async () => {
    backend(report({ status: 'ACCEPTED', fault: 'SCORE', refundedPoints: 3, resolutionNote: 'Đã kiểm tra, điểm Task 2 chấm thấp.' }))
    show()

    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('Đã ghi nhận: AI chấm sai điểm')
    expect(status).toHaveTextContent('Đã hoàn 3 point')
    expect(status).toHaveTextContent('Kết quả bài này không còn được tính vào tiến độ học.')
    expect(status).toHaveTextContent('Đã kiểm tra, điểm Task 2 chấm thấp.')
    expect(status).not.toHaveTextContent('Điểm của bài vẫn giữ nguyên.')
  })

  it('says an accepted report was only the feedback: the points returned and the score kept', async () => {
    backend(report({ status: 'ACCEPTED', fault: 'FEEDBACK', refundedPoints: 2, resolutionNote: 'Nhận xét chưa sát bài.' }))
    show()

    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('Đã ghi nhận: nhận xét của AI chưa phù hợp')
    expect(status).toHaveTextContent('Đã hoàn 2 point')
    expect(status).toHaveTextContent('Điểm của bài vẫn giữ nguyên.')
    expect(status).toHaveTextContent('Nhận xét chưa sát bài.')
    expect(status).not.toHaveTextContent('không còn được tính vào tiến độ học')
  })

  it('leaves out the refund line when nothing was charged, for either fault', async () => {
    backend(report({ status: 'ACCEPTED', fault: 'FEEDBACK', refundedPoints: 0 }))
    const feedback = show()
    expect(await screen.findByRole('status')).toHaveTextContent('Điểm của bài vẫn giữ nguyên.')
    expect(screen.getByRole('status')).not.toHaveTextContent('Đã hoàn')
    feedback.unmount()

    backend(report({ status: 'ACCEPTED', fault: 'SCORE', refundedPoints: null }))
    show()
    expect(await screen.findByRole('status')).toHaveTextContent('Kết quả bài này không còn được tính vào tiến độ học.')
    expect(screen.getByRole('status')).not.toHaveTextContent('Đã hoàn')
  })

  it('shows an accepted report that names no fault by its status alone, with no claim about the result', async () => {
    backend(report({ status: 'ACCEPTED', fault: null, refundedPoints: 1 }))
    show()

    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('Đã ghi nhận')
    expect(status).toHaveTextContent('Đã hoàn 1 point')
    expect(status).not.toHaveTextContent(/Điểm của bài vẫn giữ nguyên|không còn được tính/)
  })

  it('shows no refund line when nothing was charged, and a dismissed report as not accepted', async () => {
    backend(report({ status: 'ACCEPTED', fault: 'SCORE', refundedPoints: 0, resolutionNote: 'Đã ghi nhận.' }))
    const accepted = show()
    expect(await screen.findByRole('status')).not.toHaveTextContent('Đã hoàn')
    accepted.unmount()

    backend(report({ status: 'DISMISSED', resolutionNote: 'Điểm chấm đúng với band descriptor.' }))
    show()
    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('Không chấp nhận')
    expect(status).toHaveTextContent('Điểm chấm đúng với band descriptor.')
  })

  it('still offers the button when the report cannot be read', async () => {
    fetchMock.mockImplementation(async () => json({ message: 'Lỗi máy chủ.' }, 500))
    show()

    expect(await screen.findByRole('button', { name: 'Báo cáo kết quả AI' })).toBeInTheDocument()
  })

  it('reads the report again when the result was already reported, and shows no error', async () => {
    let reads = 0
    fetchMock.mockImplementation(async (input, options = {}) => {
      const url = new URL(String(input))
      calls.push({ path: url.pathname, query: url.searchParams, method: options.method ?? 'GET', body: null })
      if (options.method === 'POST') {
        return json({ message: 'Kết quả này đã được báo cáo.', details: { code: 'AI_RESULT_ALREADY_REPORTED', reportId: REPORT_ID } }, 409)
      }
      reads += 1
      return reads === 1 ? notFound() : json(report({ status: 'ACCEPTED', refundedPoints: 2, resolutionNote: 'Đã hoàn point.' }))
    })
    show()
    const dialog = await openDialog()

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Điểm chưa đúng' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Đã ghi nhận')
    expect(screen.queryByText('Kết quả này đã được báo cáo.')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.each([
    [429, 'AI_RESULT_REPORT_LIMIT', 'Bạn đã gửi tối đa 5 báo cáo trong 24 giờ qua. Hãy thử lại sau.'],
    [409, 'AI_RESULT_TOO_OLD', 'Kết quả này đã được chấm quá 30 ngày nên không báo cáo được nữa.'],
  ])('shows the backend message of a %i %s as it is and keeps what the learner typed', async (status, code, message) => {
    backend(null, () => json({ message, details: { code } }, status))
    show()
    const dialog = await openDialog()

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Khác' }))
    fireEvent.change(within(dialog).getByLabelText('Ghi chú'), { target: { value: 'Điểm Task 2 thấp hơn bài tương tự' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
    const open = screen.getByRole('dialog', { name: 'Báo cáo kết quả AI' })
    expect(within(open).getByRole('radio', { name: 'Khác' })).toBeChecked()
    expect(within(open).getByLabelText('Ghi chú')).toHaveValue('Điểm Task 2 thấp hơn bài tương tự')
    expect(within(open).getByRole('button', { name: 'Gửi báo cáo' })).toBeEnabled()
    expect(calls.filter((call) => call.method === 'GET')).toHaveLength(1)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('can send again after a refusal, with the same input', async () => {
    let attempts = 0
    backend(null, () => {
      attempts += 1
      return attempts === 1
        ? json({ message: 'Bạn đã gửi tối đa 5 báo cáo trong 24 giờ qua. Hãy thử lại sau.', details: { code: 'AI_RESULT_REPORT_LIMIT' } }, 429)
        : json(report({ reason: 'WRONG_FEEDBACK' }), 201)
    })
    show()
    const dialog = await openDialog()

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Nhận xét chưa đúng' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))
    await screen.findByText('Bạn đã gửi tối đa 5 báo cáo trong 24 giờ qua. Hãy thử lại sau.')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Gửi báo cáo' }))

    expect(await screen.findByText('Đã gửi báo cáo. Giám khảo sẽ xem xét.')).toBeInTheDocument()
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(2)
  })

  it('hides the button of a result past the 30-day window, and shows it for one inside', async () => {
    backend(null)
    // Both are on screen together: once the recent one has its button, the old one has settled too.
    render(<>
      <section aria-label="Cũ"><ReportAiResult gradedAt={daysAgo(31)} subjectId="30000000-0000-4000-8000-0000000000aa" subjectType="SPEAKING_SUBMISSION" /></section>
      <section aria-label="Mới"><ReportAiResult gradedAt={daysAgo(29)} subjectId="30000000-0000-4000-8000-0000000000bb" subjectType="SPEAKING_SUBMISSION" /></section>
    </>)

    expect(await within(await screen.findByRole('region', { name: 'Mới' })).findByRole('button', { name: 'Báo cáo kết quả AI' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Cũ' })).queryByRole('button')).not.toBeInTheDocument()
    expect(calls).toHaveLength(2)
  })

  it('still shows the status of a report filed earlier on a result past the window, and never asks for the date', async () => {
    backend(report({ status: 'DISMISSED', resolutionNote: 'Điểm chấm đúng.' }))
    show('SPEAKING_SUBMISSION', daysAgo(90))

    expect(await screen.findByRole('status')).toHaveTextContent('Không chấp nhận')
    expect(calls.every((call) => call.path === '/api/learning/ai-result-reports')).toBe(true)
    expect(calls).toHaveLength(1)
  })

  it('leaves the server to decide when the screen has no usable date', async () => {
    backend(null)
    const none = show('WRITING_SUBMISSION', undefined)
    expect(await screen.findByRole('button', { name: 'Báo cáo kết quả AI' })).toBeInTheDocument()
    none.unmount()

    show('WRITING_SUBMISSION', 'not a date')
    expect(await screen.findByRole('button', { name: 'Báo cáo kết quả AI' })).toBeInTheDocument()
  })

  it('shows the backend message as it is and keeps the form when sending fails', async () => {
    backend(null, () => json({ message: 'Bài này chưa được AI chấm xong.', details: { code: 'AI_RESULT_NOT_REPORTABLE' } }, 409))
    show()
    const dialog = await openDialog()

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Điểm chưa đúng' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))

    expect(await screen.findByText('Bài này chưa được AI chấm xong.')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Báo cáo kết quả AI' })).toBeInTheDocument()
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Gửi báo cáo' })).toBeEnabled()
  })
})
