import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAccessToken, setAccessToken } from '@/lib/httpClient'
import { cursorPage } from '@/test/cursor-fixtures'
import { WorkQueuePage } from './WorkQueuePage'

const REPORT = '40000000-0000-4000-8000-000000000001'
const ITEM = '10000000-0000-4000-8000-000000000009'
const OTHER_ITEM = '10000000-0000-4000-8000-000000000010'
const OTHER_REPORT = '40000000-0000-4000-8000-000000000002'

const queueItem = (overrides: Record<string, unknown> = {}) => ({
  id: ITEM, queue: 'EXAMINER', kind: 'AI_RESULT_REPORT', subjectRef: REPORT, detail: null, status: 'OPEN',
  createdAt: '2026-12-02T01:00:00Z', subject: null, ...overrides,
})
const detail = (overrides: Record<string, unknown> = {}) => ({
  id: REPORT, subjectType: 'WRITING_SUBMISSION', subjectId: '5b0f6c1e-2222-4a2b-9c3d-000000000001', learnerId: '6c000000-0000-4000-8000-000000000001',
  reason: 'WRONG_SCORE', note: 'Band Task 2 quá thấp', status: 'PENDING', fault: null, resolutionNote: null, refundedPoints: 0,
  createdAt: '2026-12-02T01:00:00Z', resolvedAt: null,
  question: 'Some people think cities should limit their growth. Discuss.', overallBand: 5.5,
  text: 'Some people believe that cities are growing too fast.',
  result: {
    overallBand: 5.5, summary: 'Bài viết đạt yêu cầu cơ bản.',
    criteria: [{ code: 'TR', band: 5, strengths: ['Nêu rõ quan điểm'], improvements: ['Phát triển ý chưa đủ'] }, { code: 'GRA', band: 6, comment: 'Ít lỗi ngữ pháp' }],
  },
  ...overrides,
})

type Call = { path: string; query: URLSearchParams; method: string; body: Record<string, unknown> | null }
const calls: Call[] = []
const fetchMock = vi.fn<typeof fetch>()
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function backend(items: unknown[], options: { report?: () => Response; resolve?: () => Response } = {}) {
  fetchMock.mockImplementation(async (input, init = {}) => {
    const url = new URL(String(input))
    const method = init.method ?? 'GET'
    calls.push({ path: url.pathname, query: url.searchParams, method, body: typeof init.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : null })
    if (url.pathname.endsWith('/resolution')) return (options.resolve ?? (() => json(detail({ status: 'ACCEPTED' }))))()
    if (url.pathname.startsWith('/api/learning/admin/ai-result-reports/')) return (options.report ?? (() => json(detail())))()
    return json(cursorPage(items, { size: 25 }))
  })
}

const show = () => render(<MemoryRouter><WorkQueuePage queue="EXAMINER" /></MemoryRouter>)
async function openReport(subject = 'Bài Writing') {
  fireEvent.click(await screen.findByRole('button', { name: `Hành động cho ${subject}` }))
  const menu = await screen.findByRole('menu', { name: `Hành động cho ${subject}` })
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Xem báo cáo' }))
  return screen.findByRole('dialog', { name: 'Báo cáo kết quả AI' })
}

describe('WorkQueuePage for the examiner queue', () => {
  beforeEach(() => { calls.length = 0; fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); setAccessToken('test-access-token') })
  afterEach(() => { clearAccessToken(); vi.unstubAllGlobals() })

  it('loads report items in the shape Learning sends them, with the report as subject and its deadline', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T00:00:00Z'))
    const subject = (id: string, subjectType: string, dueAt: string | null) => ({ type: 'AI_RESULT_REPORT', id, subjectType, reason: 'WRONG_SCORE', dueAt })
    backend([
      queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION","reason":"WRONG_SCORE"}', subject: subject(REPORT, 'WRITING_SUBMISSION', '2026-12-04T23:00:00Z') }),
      queueItem({ id: OTHER_ITEM, subjectRef: OTHER_REPORT, detail: '{"subjectType":"SPEAKING_SUBMISSION","reason":"OFFENSIVE"}',
        subject: subject(OTHER_REPORT, 'SPEAKING_SUBMISSION', '2026-12-05T05:30:00Z') }),
      queueItem({ id: '10000000-0000-4000-8000-000000000011', subjectRef: '40000000-0000-4000-8000-000000000003',
        detail: '{"subjectType":"ASSESSMENT_ESSAY","reason":"OTHER"}', subject: subject('40000000-0000-4000-8000-000000000003', 'ASSESSMENT_ESSAY', '2026-12-07T00:00:00Z') }),
      queueItem({ id: '10000000-0000-4000-8000-000000000012', subjectRef: '40000000-0000-4000-8000-000000000004', status: 'DONE',
        detail: '{"subjectType":"WRITING_SUBMISSION","reason":"OTHER"}', subject: subject('40000000-0000-4000-8000-000000000004', 'WRITING_SUBMISSION', '2026-12-01T00:00:00Z') }),
    ])
    show()

    await screen.findByText('Quá hạn')
    const rows = screen.getAllByRole('row').map((row) => row.textContent ?? '').filter((row) => row.includes('Báo cáo kết quả AI'))
    vi.useRealTimers()
    expect(rows.find((row) => row.includes('Điểm chưa đúng'))).toContain('Quá hạn')
    expect(rows.find((row) => row.includes('Nội dung không phù hợp'))).toContain('Còn 6 giờ')
    // Far from its deadline, or already decided: no tag.
    const later = rows.filter((row) => row.includes('Khác'))
    expect(later.length).toBeGreaterThan(0)
    expect(screen.getAllByText('Quá hạn')).toHaveLength(1)
    for (const row of later) {
      expect(row).not.toContain('Còn ')
      expect(row).not.toContain('Quá hạn')
    }
  })

  it('reads the deadline from the item detail when the subject has none, and shows nothing without one', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T00:00:00Z'))
    backend([
      queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION","reason":"WRONG_SCORE","dueAt":"2026-12-05T10:00:00Z"}' }),
      queueItem({ id: OTHER_ITEM, subjectRef: OTHER_REPORT, detail: '{"subjectType":"SPEAKING_SUBMISSION","reason":"OFFENSIVE"}',
        subject: { type: 'AI_RESULT_REPORT', id: OTHER_REPORT, subjectType: 'SPEAKING_SUBMISSION', reason: 'OFFENSIVE', dueAt: null } }),
    ])
    show()

    expect(await screen.findByText('Còn 10 giờ')).toBeInTheDocument()
    vi.useRealTimers()
    expect(screen.queryByText('Quá hạn')).not.toBeInTheDocument()
    expect(screen.getAllByText(/^Còn /)).toHaveLength(1)
  })

  it('lists the examiner queue for the report kind, with no kind filter and no explanation line', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION","reason":"WRONG_SCORE"}' })])
    show()

    const row = (await screen.findByText('Bài Writing')).closest('tr')!
    expect(calls[0].query.get('queue')).toBe('EXAMINER')
    expect(calls[0].query.get('kind')).toBe('AI_RESULT_REPORT')
    expect(calls[0].query.get('status')).toBe('ACTIVE')
    expect(within(row).getByText('Báo cáo kết quả AI')).toBeInTheDocument()
    expect(within(row).getByText('Điểm chưa đúng')).toBeInTheDocument()
    expect(screen.queryByLabelText('Loại việc')).not.toBeInTheDocument()
    expect(screen.queryByText(/Việc hệ thống tự phát hiện/)).not.toBeInTheDocument()
  })

  it('names a report whose detail says nothing by its kind instead of an id', async () => {
    backend([queueItem()])
    show()

    expect(await screen.findByRole('button', { name: 'Hành động cho Báo cáo kết quả AI' })).toBeInTheDocument()
    expect(screen.queryByText(/Không tải được tên/)).not.toBeInTheDocument()
  })

  it('opens the report of the item in a centred modal with the learner note, the work and the AI result', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })])
    show()
    const dialog = await openReport()

    expect(calls.some((call) => call.path === `/api/learning/admin/ai-result-reports/${REPORT}`)).toBe(true)
    expect(await within(dialog).findByText('Band Task 2 quá thấp')).toBeInTheDocument()
    expect(within(dialog).getByText('Điểm chưa đúng')).toBeInTheDocument()
    expect(within(dialog).getByText('Some people believe that cities are growing too fast.')).toBeInTheDocument()
    expect(within(dialog).getByText('Band 5.5')).toBeInTheDocument()
    expect(within(dialog).getByText('Bài viết đạt yêu cầu cơ bản.')).toBeInTheDocument()
    const table = within(dialog).getByRole('table', { name: 'Điểm từng tiêu chí' })
    expect(within(table).getByText('Nêu rõ quan điểm', { exact: false })).toBeInTheDocument()
    expect(within(table).getByText('Ít lỗi ngữ pháp')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Ghi nhận' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Bỏ qua' })).toBeInTheDocument()
  })

  it('asks what was wrong as two choices with a red star, and puts no explanation under them', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })])
    show()
    const dialog = await openReport()

    const choices = await within(dialog).findByRole('group', { name: 'Kết luận' })
    expect(choices.querySelector('.adm-required')).not.toBeNull()
    expect(within(choices).getAllByRole('radio').map((radio) => radio.parentElement?.textContent)).toEqual([
      'Điểm AI chấm sai',
      'Chỉ nhận xét sai hoặc không phù hợp, điểm đúng',
    ])
    expect(within(choices).getAllByRole('radio').every((radio) => !(radio as HTMLInputElement).checked)).toBe(true)
    expect(choices.querySelector('small')).toBeNull()
    expect(within(choices).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('will not accept without a conclusion: the message under the choices, the note kept, nothing sent', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })])
    show()
    const dialog = await openReport()

    fireEvent.change(await within(dialog).findByLabelText('Ghi chú gửi học viên'), { target: { value: 'Đã kiểm tra.' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận' }))

    const choices = within(dialog).getByRole('group', { name: 'Kết luận' })
    expect(await within(choices).findByRole('alert')).toHaveTextContent('Chọn kết luận.')
    expect(within(dialog).getByLabelText('Ghi chú gửi học viên')).toHaveValue('Đã kiểm tra.')
    expect(calls.some((call) => call.method === 'POST')).toBe(false)

    fireEvent.click(within(choices).getByRole('radio', { name: 'Điểm AI chấm sai' }))
    await waitFor(() => expect(within(choices).queryByRole('alert')).not.toBeInTheDocument())
  })

  it('shows both messages when the conclusion and the note are both missing', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })])
    show()
    const dialog = await openReport()

    fireEvent.click(await within(dialog).findByRole('button', { name: 'Ghi nhận' }))

    expect(await within(dialog).findByText('Chọn kết luận.')).toBeInTheDocument()
    expect(within(dialog).getByText('Ghi chú gửi học viên không được để trống.')).toBeInTheDocument()
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
  })

  it('shows a Speaking report with its transcript', async () => {
    backend([queueItem({ detail: '{"subjectType":"SPEAKING_SUBMISSION"}' })], {
      report: () => json(detail({ subjectType: 'SPEAKING_SUBMISSION', text: 'I live in a small town near the sea.' })),
    })
    show()
    const dialog = await openReport('Bài Speaking')

    expect(await within(dialog).findByRole('region', { name: 'Bản chép lời của học viên' })).toHaveTextContent('I live in a small town near the sea.')
  })

  it('reads the fields the backend sends: the question, the text, and the overall band when the stored result has none', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })], {
      report: () => json(detail({ overallBand: 6.5, result: { summary: 'Thiếu ví dụ.', criteria: [] } })),
    })
    show()
    const dialog = await openReport()

    expect(await within(dialog).findByRole('region', { name: 'Đề bài' })).toHaveTextContent('Some people think cities should limit their growth.')
    expect(within(dialog).getByRole('region', { name: 'Bài viết của học viên' })).toHaveTextContent('Some people believe that cities are growing too fast.')
    expect(within(dialog).getByRole('region', { name: 'Kết quả của AI' })).toHaveTextContent('Band 6.5')
  })

  it('keeps the report readable when the AI result is stored in a shape it does not know', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })], { report: () => json(detail({ overallBand: null, result: { verdict: 'unknown shape' } })) })
    show()
    const dialog = await openReport()

    expect(await within(dialog).findByText(/unknown shape/)).toBeInTheDocument()
    expect(within(dialog).getByText('Band Task 2 quá thấp')).toBeInTheDocument()
  })

  it('shows the checklist of a short writing result in place of the band and the criteria', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })], {
      report: () => json(detail({
        overallBand: null,
        result: {
          overallBand: null,
          summary: 'Bài viết ngắn nêu được xu hướng.',
          checklist: [
            { code: 'OV_TREND', judgment: 'PASS', excerpt: 'sales rose sharply', reason: 'Nêu đúng xu hướng tăng.' },
            { code: 'OV_COMPARE', judgment: 'FAIL', excerpt: null, reason: 'Chưa so sánh hai mốc.' },
            { code: 'OV_DATA', judgment: 'NOT_ASSESSED', excerpt: null, reason: null },
          ],
        },
      })),
    })
    show()
    const dialog = await openReport()

    const table = await within(dialog).findByRole('table', { name: 'Checklist viết ngắn' })
    const rows = within(table).getAllByRole('row').slice(1).map((row) => row.textContent)
    expect(rows).toEqual([
      'OV_TRENDĐạtsales rose sharplyNêu đúng xu hướng tăng.',
      'OV_COMPAREChưa đạt—Chưa so sánh hai mốc.',
      'OV_DATAChưa xác định——',
    ])
    expect(within(dialog).getByText('Bài viết ngắn nêu được xu hướng.')).toBeInTheDocument()
    expect(within(dialog).queryByText(/^Band \d/)).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('table', { name: 'Điểm từng tiêu chí' })).not.toBeInTheDocument()
  })

  it('needs a note: the red star, the message under the field, and nothing sent', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })])
    show()
    const dialog = await openReport()
    const note = await within(dialog).findByLabelText('Ghi chú gửi học viên')

    expect(note).toBeRequired()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận' }))

    expect(await within(dialog).findByText('Ghi chú gửi học viên không được để trống.')).toHaveAttribute('role', 'alert')
    expect(note).toHaveAccessibleDescription('Ghi chú gửi học viên không được để trống.')
    expect(calls.some((call) => call.method === 'POST')).toBe(false)

    fireEvent.change(note, { target: { value: 'a'.repeat(1001) } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ qua' }))
    expect(await within(dialog).findByText('Ghi chú gửi học viên tối đa 1000 ký tự.')).toBeInTheDocument()
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
  })

  it('accepts with the note, then closes and loads the queue again', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })])
    show()
    const dialog = await openReport()

    fireEvent.click(await within(dialog).findByRole('radio', { name: 'Điểm AI chấm sai' }))
    fireEvent.change(within(dialog).getByLabelText('Ghi chú gửi học viên'), { target: { value: '  Đã kiểm tra, điểm Task 2 chấm thấp.  ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'POST')).toBe(true))
    const sent = calls.find((call) => call.method === 'POST')!
    expect(sent.path).toBe(`/api/learning/admin/ai-result-reports/${REPORT}/resolution`)
    expect(sent.body).toEqual({ decision: 'ACCEPT', fault: 'SCORE', note: 'Đã kiểm tra, điểm Task 2 chấm thấp.' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(calls.filter((call) => call.path === '/api/learning/admin/work-items/search').length).toBeGreaterThan(1))
  })

  it('accepts a wrong feedback with the score kept', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })])
    show()
    const dialog = await openReport()

    fireEvent.click(await within(dialog).findByRole('radio', { name: 'Chỉ nhận xét sai hoặc không phù hợp, điểm đúng' }))
    fireEvent.change(within(dialog).getByLabelText('Ghi chú gửi học viên'), { target: { value: 'Nhận xét chưa sát bài.' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'POST')).toBe(true))
    expect(calls.find((call) => call.method === 'POST')!.body).toEqual({ decision: 'ACCEPT', fault: 'FEEDBACK', note: 'Nhận xét chưa sát bài.' })
  })

  it('dismisses with the note alone: no conclusion is needed', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })])
    show()
    const dialog = await openReport()

    fireEvent.change(await within(dialog).findByLabelText('Ghi chú gửi học viên'), { target: { value: 'Điểm đúng với band descriptor.' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ qua' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'POST')).toBe(true))
    expect(calls.find((call) => call.method === 'POST')!.body).toEqual({ decision: 'DISMISS', note: 'Điểm đúng với band descriptor.' })
  })

  it('sends no conclusion with a dismissal even when one was picked first', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })])
    show()
    const dialog = await openReport()

    fireEvent.click(await within(dialog).findByRole('radio', { name: 'Điểm AI chấm sai' }))
    fireEvent.change(within(dialog).getByLabelText('Ghi chú gửi học viên'), { target: { value: 'Điểm đúng.' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ qua' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'POST')).toBe(true))
    expect(calls.find((call) => call.method === 'POST')!.body).toEqual({ decision: 'DISMISS', note: 'Điểm đúng.' })
  })

  it('does not show the missing conclusion once the examiner turns to dismissing', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })])
    show()
    const dialog = await openReport()

    fireEvent.click(await within(dialog).findByRole('button', { name: 'Ghi nhận' }))
    expect(await within(dialog).findByText('Chọn kết luận.')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ qua' }))
    await waitFor(() => expect(within(dialog).queryByText('Chọn kết luận.')).not.toBeInTheDocument())
    expect(within(dialog).getByText('Ghi chú gửi học viên không được để trống.')).toBeInTheDocument()
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
  })

  it('shows the backend message and reads the report again when it was already resolved', async () => {
    let reads = 0
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })], {
      report: () => { reads += 1; return json(reads === 1 ? detail() : detail({ status: 'DISMISSED', resolutionNote: 'Giám khảo khác đã xử lý.', resolvedAt: '2026-12-02T02:00:00Z' })) },
      resolve: () => json({ message: 'Báo cáo này đã được xử lý.', details: { code: 'AI_RESULT_REPORT_RESOLVED' } }, 409),
    })
    show()
    const dialog = await openReport()

    fireEvent.click(await within(dialog).findByRole('radio', { name: 'Điểm AI chấm sai' }))
    fireEvent.change(within(dialog).getByLabelText('Ghi chú gửi học viên'), { target: { value: 'Ghi nhận' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận' }))

    expect(await screen.findByText('Báo cáo này đã được xử lý.')).toBeInTheDocument()
    expect(await within(screen.getByRole('dialog')).findByText('Giám khảo khác đã xử lý.')).toBeInTheDocument()
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: 'Ghi nhận' })).not.toBeInTheDocument()
  })

  it('shows a resolved report with its note and the points returned, and no decision buttons', async () => {
    backend([queueItem({ status: 'DONE', detail: '{"subjectType":"WRITING_SUBMISSION"}' })], {
      report: () => json(detail({ status: 'ACCEPTED', fault: 'FEEDBACK', refundedPoints: 3, resolutionNote: 'Đã hoàn point.', resolvedAt: '2026-12-02T02:00:00Z' })),
    })
    show()
    fireEvent.change(await screen.findByLabelText('Trạng thái'), { target: { value: 'DONE' } })
    const dialog = await openReport()

    expect(await within(dialog).findByText('Đã hoàn point.')).toBeInTheDocument()
    expect(within(dialog).getByText('3 point')).toBeInTheDocument()
    expect(within(dialog).getByText('Chỉ nhận xét sai hoặc không phù hợp, điểm đúng')).toBeInTheDocument()
    expect(within(dialog).queryByRole('group', { name: 'Kết luận' })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Ghi nhận' })).not.toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Ghi chú gửi học viên')).not.toBeInTheDocument()
  })

  it('keeps answered reports findable: the open reports first, "Đã xử lý" for the answered ones, "Tất cả" for both', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })])
    show()
    const filter = await screen.findByLabelText('Trạng thái')

    expect(within(filter).getAllByRole('option').map((option) => option.textContent)).toEqual(['Đang mở và đang làm', 'Đã xử lý', 'Tất cả'])
    expect(calls.at(-1)!.query.get('status')).toBe('ACTIVE')

    backend([queueItem({ status: 'DONE', detail: '{"subjectType":"SPEAKING_SUBMISSION"}' })])
    fireEvent.change(filter, { target: { value: 'DONE' } })
    const row = (await screen.findByText('Bài Speaking')).closest('tr')!
    const done = calls.at(-1)!
    expect(done.query.get('queue')).toBe('EXAMINER')
    expect(done.query.get('kind')).toBe('AI_RESULT_REPORT')
    expect(done.query.get('status')).toBe('DONE')
    expect(within(row).getByText('Đã xử lý')).toBeInTheDocument()
    expect(within(row).queryByText('Đã xong')).not.toBeInTheDocument()

    fireEvent.change(filter, { target: { value: 'ALL' } })
    await waitFor(() => expect(calls.at(-1)!.query.has('status')).toBe(false))
    expect(calls.at(-1)!.query.get('queue')).toBe('EXAMINER')
  })

  it('reads an answered report without any way to answer it again: the decision, what was wrong, the note and the points', async () => {
    backend([queueItem({ status: 'DONE', detail: '{"subjectType":"WRITING_SUBMISSION"}' })], {
      report: () => json(detail({ status: 'ACCEPTED', fault: 'SCORE', refundedPoints: 2, resolutionNote: 'Điểm Task 2 chấm thấp hơn thực tế.', resolvedAt: '2026-12-02T02:00:00Z' })),
    })
    show()
    fireEvent.change(await screen.findByLabelText('Trạng thái'), { target: { value: 'DONE' } })
    const dialog = await openReport()

    expect(await within(dialog).findByText('Điểm Task 2 chấm thấp hơn thực tế.')).toBeInTheDocument()
    const facts = within(dialog)
    expect(facts.getByText('Quyết định').closest('div')).toHaveTextContent('Đã ghi nhận')
    expect(facts.getByText('Kết luận').closest('div')).toHaveTextContent('Điểm AI chấm sai')
    expect(facts.getByText('Đã hoàn').closest('div')).toHaveTextContent('2 point')
    expect(facts.getByText('Some people believe that cities are growing too fast.')).toBeInTheDocument()
    expect(facts.queryByRole('button', { name: 'Ghi nhận' })).not.toBeInTheDocument()
    expect(facts.queryByRole('button', { name: 'Bỏ qua' })).not.toBeInTheDocument()
    expect(facts.queryByRole('radio')).not.toBeInTheDocument()
    expect(facts.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('reads a dismissed report with its decision and note, and no conclusion or refund', async () => {
    backend([queueItem({ status: 'DONE', detail: '{"subjectType":"WRITING_SUBMISSION"}' })], {
      report: () => json(detail({ status: 'DISMISSED', fault: null, resolutionNote: 'Điểm đúng với band descriptor.', resolvedAt: '2026-12-02T02:00:00Z' })),
    })
    show()
    fireEvent.change(await screen.findByLabelText('Trạng thái'), { target: { value: 'DONE' } })
    const dialog = await openReport()

    expect(await within(dialog).findByText('Điểm đúng với band descriptor.')).toBeInTheDocument()
    expect(within(dialog).getByText('Quyết định').closest('div')).toHaveTextContent('Không chấp nhận')
    expect(within(dialog).queryByText('Kết luận')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('Đã hoàn')).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Ghi nhận' })).not.toBeInTheDocument()
  })

  it('shows the load error with a retry when the report cannot be read', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })], { report: () => json({ message: 'Không tìm thấy báo cáo.' }, 404) })
    show()
    const dialog = await openReport()

    expect(await within(dialog).findByText('Không tìm thấy báo cáo.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Thử lại' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Ghi nhận' })).not.toBeInTheDocument()
  })

  it('has no finish action on a report: deciding it finishes the item', async () => {
    backend([queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' })])
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Hành động cho Bài Writing' }))
    const menu = await screen.findByRole('menu', { name: 'Hành động cho Bài Writing' })

    expect(within(menu).getByRole('menuitem', { name: 'Nhận' })).toBeInTheDocument()
    expect(within(menu).queryByRole('menuitem', { name: 'Xong' })).not.toBeInTheDocument()
  })

  it('opens the right report when several are listed', async () => {
    backend([
      queueItem({ detail: '{"subjectType":"WRITING_SUBMISSION"}' }),
      queueItem({ id: OTHER_ITEM, subjectRef: OTHER_REPORT, detail: '{"subjectType":"SPEAKING_SUBMISSION"}' }),
    ])
    show()
    await openReport('Bài Speaking')

    await waitFor(() => expect(calls.some((call) => call.path === `/api/learning/admin/ai-result-reports/${OTHER_REPORT}`)).toBe(true))
    expect(calls.some((call) => call.path === `/api/learning/admin/ai-result-reports/${REPORT}`)).toBe(false)
  })
})
