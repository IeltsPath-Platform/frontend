import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAccessToken, setAccessToken } from '@/lib/httpClient'
import { WritingResultPage } from './WritingResultPage'
import { storeResultContext } from './writingText'

vi.mock('@/components/SiteNavbar', () => ({ SiteNavbar: () => null }))

const submissionId = '30000000-0000-4000-8000-000000000001'
const examinerId = '20000000-0000-4000-8000-000000000001'
const ESSAY = 'The figure have rose dramatically. Business led in 2010.'
const submission = { submissionId, status: 'AWAITING_EXAMINER', task: 'TASK_1', wordCount: 8, essayText: ESSAY }
const profile = { id: examinerId, displayName: 'Ms Lan Phương', avatarUrl: null, bio: null, ieltsBand: 8.5, certificates: [{ name: 'CELTA', issuer: 'Cambridge', year: 2018, score: null }], acceptingSubmissions: true }
const pending = { reviewSubmissionId: '40000000-0000-4000-8000-000000000001', examinerId, status: 'PENDING' }
const done = {
  ...pending, status: 'DONE', band: 6.5, errorCodes: ['VERB_FORM'], feedback: 'Bài khá, cần chia động từ.',
  criteria: [
    { criterion: 'taskResponse', band: 6, comment: 'Trả lời đủ ý.' }, { criterion: 'coherence', band: 6.5, comment: 'Mạch lạc.' },
    { criterion: 'lexical', band: 7, comment: 'Từ vựng tốt.' }, { criterion: 'grammar', band: 6.5, comment: 'Cần chia động từ.' },
  ],
  annotations: [{ excerpt: 'have rose', start: 11, end: 20, errorCode: 'VERB_FORM', suggestion: 'have risen' }],
}

type Call = { path: string }
const calls: Call[] = []
const fetchMock = vi.fn<typeof fetch>()
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
function server(review: () => Response) {
  fetchMock.mockImplementation(async (input) => {
    const path = new URL(String(input)).pathname
    calls.push({ path })
    if (path === `/api/learning/writing-submissions/${submissionId}`) return json(submission)
    if (path === `/api/learning/writing-submissions/${submissionId}/human-review`) return review()
    if (path === `/api/users/examiners/${examinerId}`) return json(profile)
    return json({}, 404)
  })
}
const show = () => render(<MemoryRouter initialEntries={[`/practice/writing/submissions/${submissionId}/result`]}><Routes>
  <Route path="/practice/writing/submissions/:submissionId/result" element={<WritingResultPage />} />
</Routes></MemoryRouter>)

describe('the result of an essay sent to a teacher', () => {
  beforeEach(() => { calls.length = 0; fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); setAccessToken('test-access-token') })
  afterEach(() => { clearAccessToken(); vi.unstubAllGlobals() })

  it('shows task point judgments with their wording while keeping the long essay band', async () => {
    server(() => json({ ...done, taskPoints: [
      { code: '50000000-0000-4000-8000-000000000001', criterion: 'Nêu rõ quan điểm', judgment: 'PASS' },
      { code: '50000000-0000-4000-8000-000000000002', criterion: 'Dẫn chứng cho quan điểm', judgment: 'FAIL' },
    ] }))
    show()
    const points = await screen.findByRole('region', { name: 'KP của đề' })
    expect(points).toHaveTextContent('Nêu rõ quan điểm')
    expect(points).toHaveTextContent('Dẫn chứng cho quan điểm')
    expect(points).toHaveTextContent('Chưa đạt')
    expect(screen.getByLabelText('Band Score')).toHaveTextContent('6.5')
    expect(screen.queryByRole('region', { name: 'Kết quả chấm bài viết ngắn' })).not.toBeInTheDocument()
  })

  it('says the teacher is still grading, shows who they are and the essay, with no buttons: it checks again by itself', async () => {
    server(() => json(pending))
    show()

    const waiting = await screen.findByRole('region', { name: 'Đang chờ giáo viên chấm' })
    expect(await screen.findByRole('region', { name: 'Giáo viên chấm bài' })).toHaveTextContent('Ms Lan Phương')
    expect(screen.getByRole('region', { name: 'Giáo viên chấm bài' })).toHaveTextContent('IELTS 8.5')
    expect(screen.getByRole('region', { name: 'Bài viết' })).toHaveTextContent(ESSAY)
    expect(screen.queryByLabelText('Band Score')).not.toBeInTheDocument()

    expect(within(waiting).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Kiểm tra lại/ })).not.toBeInTheDocument()
    expect(within(waiting).queryByRole('link', { name: 'Về danh mục Writing' })).not.toBeInTheDocument()
    // The trail leaves for the home page and for the learner's list of essays sent to teachers, with no back button.
    expect(screen.getByRole('link', { name: 'Lịch sử nộp bài' })).toHaveAttribute('href', '/submission-history')
    expect(screen.getByRole('link', { name: 'Trang chủ' })).toHaveAttribute('href', '/home')
    expect(screen.queryByRole('link', { name: /Quay lại/ })).not.toBeInTheDocument()
  })

  it('does not say the chosen teacher is grading before they have taken the essay', async () => {
    server(() => json(pending))
    const respond = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (input, options) => new URL(String(input)).pathname === '/api/assessments/grading-jobs/mine'
      ? json([{ id: '50000000-0000-4000-8000-000000000001', reviewSubmissionId: pending.reviewSubmissionId, skill: 'WRITING', source: 'PRACTICE', state: 'WAITING', examinerId, claimedAt: null, requestedAt: '2026-10-21T01:00:00Z', deadline: '2026-10-23T01:00:00Z', canChoose: false, changesLeft: 2, createdAt: '2026-10-21T00:59:00Z' }])
      : respond(input, options))
    show()

    const waiting = await screen.findByRole('region', { name: 'Đang chờ giáo viên chấm' })
    await waitFor(() => expect(waiting).toHaveTextContent('Đang chờ giáo viên bạn chọn nhận bài'))
    expect(waiting).toHaveTextContent('Chờ nhận bài')
    expect(waiting).toHaveTextContent('Hạn chấm:')
    expect(within(waiting).getAllByRole('listitem')[1]).toHaveAttribute('aria-current', 'step')
  })

  it('tells where the essay stands in three steps: sent, being graded, review ready', async () => {
    server(() => json(pending))
    show()

    const steps = within(await screen.findByRole('region', { name: 'Đang chờ giáo viên chấm' })).getAllByRole('listitem')
    expect(steps.map((step) => step.querySelector('strong')?.textContent)).toEqual(['Đã gửi bài', 'Giáo viên đang chấm', 'Có kết quả'])
    expect(steps[1]).toHaveAttribute('aria-current', 'step')
    expect(screen.getByRole('region', { name: 'Bài viết' })).toBeInTheDocument()
    expect(screen.getByText(`${ESSAY.split(/\s+/).length} từ`)).toBeInTheDocument()
  })

  it('says the request was cancelled and the credit is back, keeps the essay, and does not keep asking the server', async () => {
    server(() => json({ ...pending, status: 'CANCELLED' }))
    show()

    const cancelled = await screen.findByRole('region', { name: 'Đã hủy yêu cầu chấm bài' })
    expect(cancelled).toHaveTextContent('Bạn được cộng lại một lượt bù')
    expect(screen.getByRole('region', { name: 'Bài viết' })).toHaveTextContent(ESSAY)
    expect(screen.queryByRole('region', { name: 'Đang chờ giáo viên chấm' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Band Score')).not.toBeInTheDocument()
  })

  it("shows the teacher's band, the four criteria with their comments, the feedback and the essay marked up", async () => {
    server(() => json(done))
    show()

    const band = await screen.findByLabelText('Band Score')
    expect(band).toHaveTextContent('6.5')
    const result = screen.getByRole('region', { name: 'Kết quả chấm bài' })
    expect(result).toHaveTextContent('Task Response / Achievement')
    expect(result).toHaveTextContent('Trả lời đủ ý.')
    expect(result).toHaveTextContent('Grammatical Range & Accuracy')
    expect(within(result).getByLabelText('Nhận xét chung')).toHaveTextContent('Bài khá, cần chia động từ.')
    expect(within(result).getByLabelText('Loại lỗi giáo viên ghi nhận')).toHaveTextContent('VERB_FORM')

    const essay = screen.getByRole('region', { name: 'Bài viết' })
    expect(essay.querySelector('mark')).toHaveTextContent('have rose')
    expect(essay).toHaveTextContent('The figure have rose1 dramatically. Business led in 2010.')
    const fixes = screen.getByRole('region', { name: 'Các lỗi giáo viên ghi nhận' })
    expect(fixes).toHaveTextContent('have rose')
    expect(fixes).toHaveTextContent('have risen')
    expect(screen.queryByRole('region', { name: 'Đang chờ giáo viên chấm' })).not.toBeInTheDocument()
  })

  it('explains each kind of error by its name and how to fix it, and links to the list of graded essays', async () => {
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input)).pathname
      if (path === `/api/learning/writing-submissions/${submissionId}`) return json(submission)
      if (path === `/api/learning/writing-submissions/${submissionId}/human-review`) return json(done)
      if (path === '/api/content/error-types/approved') {
        return json([{ code: 'VERB_FORM', name: 'Dạng của động từ', category: 'GRAMMAR', fixHint: 'Chia động từ theo thì và chủ ngữ.' }])
      }
      return json({}, 404)
    })
    show()

    const glossary = await screen.findByRole('region', { name: 'Các loại lỗi trong bài' })
    expect(glossary).toHaveTextContent('Dạng của động từ')
    expect(glossary).toHaveTextContent('Chia động từ theo thì và chủ ngữ.')
    const fixes = screen.getByRole('region', { name: 'Các lỗi giáo viên ghi nhận' })
    expect(fixes).toHaveTextContent('Dạng của động từ')
    expect(fixes).toHaveTextContent('Cách sửa: Chia động từ theo thì và chủ ngữ.')
    expect(within(screen.getByRole('region', { name: 'Kết quả chấm bài' })).getByLabelText('Loại lỗi giáo viên ghi nhận')).toHaveTextContent('Dạng của động từ')
    expect(screen.getByRole('link', { name: 'Lịch sử nộp bài' })).toHaveAttribute('href', '/submission-history')
  })

  it('falls back to the code when the error types cannot be read, with no glossary', async () => {
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input)).pathname
      if (path === `/api/learning/writing-submissions/${submissionId}`) return json(submission)
      if (path === `/api/learning/writing-submissions/${submissionId}/human-review`) return json(done)
      return json({ message: 'down' }, 503)
    })
    show()

    expect(await screen.findByLabelText('Band Score')).toHaveTextContent('6.5')
    expect(screen.getByRole('region', { name: 'Các lỗi giáo viên ghi nhận' })).toHaveTextContent('VERB_FORM')
    expect(screen.queryByRole('region', { name: 'Các loại lỗi trong bài' })).not.toBeInTheDocument()
  })

  it('puts the essay beside its errors in the first screen, and the teacher\'s comments below', async () => {
    server(() => json(done))
    show()

    expect(await screen.findByLabelText('Band Score')).toHaveTextContent('6.5')
    const strip = screen.getByRole('list', { name: 'Band từng tiêu chí' })
    expect(within(strip).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['TR6.0', 'CC6.5', 'LR7.0', 'GRA6.5'])
    const essay = screen.getByRole('region', { name: 'Bài viết' })
    const fixes = screen.getByRole('region', { name: 'Các lỗi giáo viên ghi nhận' })
    const comments = screen.getByRole('region', { name: 'Kết quả chấm bài' })
    // The essay and the errors share the first screen; the comments come after both.
    expect(essay.closest('.we-split')).toBe(fixes.closest('.we-split'))
    expect(comments.closest('.we-split')).toBeNull()
    expect(essay.compareDocumentPosition(comments) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(within(comments).getByLabelText('Nhận xét chung')).toBeInTheDocument()
    expect(within(comments).getAllByRole('article')).toHaveLength(4)
  })

  it('folds the empty lines of a comment so the text is not stretched', async () => {
    server(() => json({ ...done, feedback: 'Dòng một.\n\n\n\nDòng hai.', criteria: [{ criterion: 'taskResponse', band: 6, comment: 'Ý một.\n\n\n\nÝ hai.' }] }))
    show()

    const comments = await screen.findByRole('region', { name: 'Kết quả chấm bài' })
    expect(within(comments).getByLabelText('Nhận xét chung').textContent).toBe('Dòng một.\nDòng hai.')
    expect(within(comments).getByText(/Ý một\./).textContent).toBe('Ý một.\nÝ hai.')
  })

  it('opens the error of a marked piece of the essay, and marks the same error on both sides', async () => {
    server(() => json(done))
    show()
    const essay = await screen.findByRole('region', { name: 'Bài viết' })
    const piece = essay.querySelector('mark') as HTMLElement

    fireEvent.click(piece)

    const fixes = screen.getByRole('region', { name: 'Các lỗi giáo viên ghi nhận' })
    expect(fixes.querySelector('li')).toHaveClass('is-active')
    expect(piece).toHaveClass('is-active')
  })

  it('lists no errors and shows the essay alone when the teacher marked nothing', async () => {
    server(() => json({ ...done, annotations: null, errorCodes: [] }))
    show()

    expect(await screen.findByRole('region', { name: 'Bài viết' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Các lỗi giáo viên ghi nhận' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Kết quả chấm bài' })).toBeInTheDocument()
  })
  describe('when the teacher is late', () => {
    const other = '20000000-0000-4000-8000-000000000002'
    const otherProfile = { ...profile, id: other, displayName: 'Mr Minh Quân', ieltsBand: 8 }
    const job = (overrides = {}) => ({
      id: '50000000-0000-4000-8000-000000000001', reviewSubmissionId: pending.reviewSubmissionId, skill: 'WRITING', source: 'PRACTICE',
      state: 'OVERDUE', examinerId, requestedAt: '2026-10-21T01:00:00Z', deadline: '2026-10-23T01:00:00Z', canChoose: true, changesLeft: 2,
      createdAt: '2026-10-21T00:59:00Z', ...overrides,
    })
    const changes: unknown[] = []
    const keeps: string[] = []
    let keepFails = false

    /** The learner's job, the review, and the examiners to pick from; changing the examiner makes the job wait again. */
    function lateServer({ current = job(), change = (): Response => json(job({ state: 'WAITING', examinerId: other, changesLeft: 1, canChoose: false })) } = {}) {
      let jobBody: unknown = current
      let reviewBody: unknown = pending
      fetchMock.mockImplementation(async (input, options = {}) => {
        const path = new URL(String(input)).pathname
        calls.push({ path })
        if (path === `/api/learning/writing-submissions/${submissionId}`) return json(submission)
        if (path === `/api/learning/writing-submissions/${submissionId}/human-review`) return json(reviewBody)
        if (path === '/api/assessments/grading-jobs/mine') return json([jobBody])
        if (path === `/api/users/examiners/${examinerId}`) return json(profile)
        if (path === `/api/users/examiners/${other}`) return json(otherProfile)
        if (path === '/api/users/examiners') return json([profile, otherProfile])
        if (path === '/api/assessments/examiners/availability') return json([])
        if (path === `/api/assessments/grading-jobs/${job().id}/keep-waiting` && options.method === 'POST') {
          keeps.push(path)
          if (keepFails) return json({ message: 'down' }, 503)
          jobBody = { ...(jobBody as object), keptWaiting: true, cancelAt: null }
          return json(jobBody)
        }
        if (path === `/api/assessments/grading-jobs/${job().id}/examiner` && options.method === 'POST') {
          changes.push(JSON.parse(String(options.body)))
          const answer = change()
          if (answer.ok) { jobBody = await answer.clone().json(); reviewBody = { ...pending, examinerId: other } }
          return answer
        }
        return json({}, 404)
      })
    }
    beforeEach(() => { changes.length = 0; keeps.length = 0; keepFails = false })

    it('offers to keep waiting or to change the teacher, and says no more is charged', async () => {
      lateServer()
      show()

      const notice = await screen.findByRole('region', { name: 'Giáo viên chưa chấm bài' })
      expect(notice).toHaveTextContent('Giáo viên chưa chấm xong trong 48 giờ')
      expect(within(notice).getByRole('button', { name: 'Tiếp tục chờ Ms Lan Phương' })).toBeInTheDocument()
      expect(within(notice).getByRole('button', { name: 'Yêu cầu đổi giáo viên' })).toBeInTheDocument()
      expect(notice).toHaveTextContent('Còn 2 lần đổi')
      expect(notice).toHaveTextContent('không mất thêm lượt chấm')
    })

    it('tells the learner when the request will cancel itself if nobody grades it, so doing nothing is a known choice', async () => {
      lateServer({ current: job({ cancelAt: '2026-10-30T01:00:00Z' }) })
      show()

      const notice = await screen.findByRole('region', { name: 'Giáo viên chưa chấm bài' })
      expect(notice).toHaveTextContent(`đến ${new Date('2026-10-30T01:00:00Z').toLocaleString('vi-VN')} yêu cầu sẽ tự hủy`)
      expect(notice).toHaveTextContent('bạn được cộng lại một lượt bù, dùng đến hết gói Premium')
    })

    it('shows nothing while the teacher still has time', async () => {
      lateServer({ current: job({ state: 'WAITING', canChoose: false }) })
      show()

      await screen.findByRole('region', { name: 'Đang chờ giáo viên chấm' })
      await waitFor(() => expect(calls.some((call) => call.path === '/api/assessments/grading-jobs/mine')).toBe(true))
      expect(screen.queryByRole('region', { name: 'Giáo viên chưa chấm bài' })).not.toBeInTheDocument()
    })

    it('keeps waiting for the same teacher by telling the server, takes both buttons and the cancel date away, and holds after a reload', async () => {
      lateServer({ current: job({ cancelAt: '2026-10-30T01:00:00Z' }) })
      const first = show()
      fireEvent.click(await screen.findByRole('button', { name: 'Tiếp tục chờ Ms Lan Phương' }))

      expect(await screen.findByText(/Bạn đang tiếp tục chờ Ms Lan Phương/)).toBeInTheDocument()
      const notice = screen.getByRole('region', { name: 'Giáo viên chưa chấm bài' })
      expect(within(notice).queryByRole('button')).not.toBeInTheDocument()
      expect(notice).not.toHaveTextContent('lần đổi')
      expect(notice).not.toHaveTextContent('tự hủy')
      expect(keeps).toHaveLength(1)
      expect(changes).toHaveLength(0)

      first.unmount()
      show()
      expect(await screen.findByText(/Bạn đang tiếp tục chờ/)).toBeInTheDocument()
      expect(within(screen.getByRole('region', { name: 'Giáo viên chưa chấm bài' })).queryByRole('button')).not.toBeInTheDocument()
    })

    it('keeps both buttons and says so when the server could not save the choice to keep waiting', async () => {
      keepFails = true
      lateServer()
      show()
      fireEvent.click(await screen.findByRole('button', { name: 'Tiếp tục chờ Ms Lan Phương' }))

      expect(await screen.findByText('Chưa lưu được lựa chọn của bạn. Hãy thử lại.')).toBeInTheDocument()
      const notice = screen.getByRole('region', { name: 'Giáo viên chưa chấm bài' })
      expect(within(notice).getByRole('button', { name: 'Tiếp tục chờ Ms Lan Phương' })).toBeEnabled()
      expect(within(notice).getByRole('button', { name: 'Yêu cầu đổi giáo viên' })).toBeInTheDocument()
    })

    it('changes the teacher to another one, never offering the late one, and shows the new teacher', async () => {
      lateServer()
      show()
      fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu đổi giáo viên' }))

      const dialog = await screen.findByRole('dialog')
      const choices = await within(dialog).findByRole('radiogroup', { name: 'Giáo viên' })
      expect(choices).toHaveTextContent('Mr Minh Quân')
      expect(choices).not.toHaveTextContent('Ms Lan Phương')
      fireEvent.click(within(dialog).getByRole('radio'))
      fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi bài' }))

      await waitFor(() => expect(changes).toEqual([{ examinerId: other }]))
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Giáo viên chưa chấm bài' })).not.toBeInTheDocument())
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(await screen.findByRole('region', { name: 'Giáo viên chấm bài' })).toHaveTextContent('Mr Minh Quân')
    })

    it('tells the learner why a change was refused and lets them choose again', async () => {
      lateServer({ change: () => json({ code: 'EXAMINER_UNAVAILABLE', message: 'full', details: { reason: 'FULL' } }, 409) })
      show()
      fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu đổi giáo viên' }))
      const dialog = await screen.findByRole('dialog')
      await within(dialog).findByRole('radiogroup', { name: 'Giáo viên' })
      fireEvent.click(within(dialog).getByRole('radio'))
      fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi bài' }))

      expect(await within(dialog).findByText(/vừa đủ bài hôm nay, đang tắt nhận bài hoặc tạm chưa nhận bài mới/)).toBeInTheDocument()
      // The dialog is modal, so the page behind it is hidden from the accessibility tree while it is open.
      expect(screen.getByRole('region', { name: 'Giáo viên chưa chấm bài', hidden: true })).toBeInTheDocument()
      // The choice stays, so the learner can send it again or pick someone else.
      await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Gửi bài' })).toBeEnabled())
    })

    it('offers no change once both changes were used', async () => {
      lateServer({ current: job({ canChoose: false, changesLeft: 0 }) })
      show()

      const notice = await screen.findByRole('region', { name: 'Giáo viên chưa chấm bài' })
      expect(notice).toHaveTextContent('Bạn đã dùng hết 2 lần đổi giáo viên')
      expect(within(notice).queryByRole('button', { name: 'Yêu cầu đổi giáo viên' })).not.toBeInTheDocument()
      expect(within(notice).getByRole('button', { name: 'Tiếp tục chờ Ms Lan Phương' })).toBeInTheDocument()
    })
  })

  it('shows the review even when the teacher profile cannot be read', async () => {
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input)).pathname
      if (path.endsWith('/human-review')) return json(done)
      if (path.startsWith('/api/users/examiners/')) return json({ message: 'down' }, 503)
      return json(submission)
    })
    show()

    expect(await screen.findByLabelText('Band Score')).toHaveTextContent('6.5')
    expect(screen.queryByRole('region', { name: 'Giáo viên chấm bài' })).not.toBeInTheDocument()
  })

  it('lists what to study after the grade: the review made for a marked error, and practice on a weak criterion', async () => {
    const reviewItemId = '60000000-0000-4000-8000-000000000001'
    const point = '70000000-0000-4000-8000-000000000001'
    server(() => json({
      ...done,
      studyPoints: [
        { kind: 'ERROR_CODE', errorCode: 'LINKER_MISUSE', count: 2, knowledgePointId: point, code: 'DEMO_WRITING_LINKING', name: 'Từ nối và mạch lạc', reviewItemId },
        { kind: 'CRITERION', criterionCode: 'CC', band: 5, knowledgePointId: point, practiceKnowledgePointId: point, name: 'Mạch lạc và liên kết' },
        { kind: 'CRITERION', criterionCode: 'GRA', band: 5, knowledgePointId: 'not-a-guid' },
      ],
    }))
    show()

    const study = await screen.findByRole('region', { name: 'Cần ôn' })
    expect(within(study).getByText('Từ nối và mạch lạc')).toBeInTheDocument()
    expect(within(study).getByText('Lỗi giáo viên đánh dấu ×2')).toBeInTheDocument()
    expect(within(study).getByRole('link', { name: 'Ôn ngay' })).toHaveAttribute('href', `/learn/reviews/${reviewItemId}`)
    expect(within(study).getByText('Mạch lạc và liên kết')).toBeInTheDocument()
    expect(within(study).getByRole('button', { name: 'Luyện tập Mạch lạc và liên kết' })).toBeInTheDocument()
    expect(within(study).getAllByRole('listitem')).toHaveLength(2)
  })

  it('shows no study block when the review produced no points', async () => {
    server(() => json({ ...done, studyPoints: [] }))
    show()

    expect(await screen.findByLabelText('Band Score')).toHaveTextContent('6.5')
    expect(screen.queryByRole('region', { name: 'Cần ôn' })).not.toBeInTheDocument()
  })

  describe('a short answer the teacher judged item by item', () => {
    const point = '70000000-0000-4000-8000-000000000002'
    const items = [{ code: 'C1', criterion: 'Dùng đúng cấu trúc There are' }, { code: 'C2', criterion: 'Giữ nguyên nghĩa câu gốc' }]
    const shortDone = (overrides = {}) => ({
      ...pending, status: 'DONE', errorCodes: [], feedback: 'Cần dùng There are.', annotations: [], studyPoints: [],
      checklist: [{ code: 'C1', judgment: 'FAIL' }, { code: 'C2', judgment: 'PASS' }], ...overrides,
    })
    const remember = () => storeResultContext(submissionId, {
      seconds: 0, timeLimitSeconds: null, title: 'Viết ngắn · Viết lại câu', mode: 'practice', retryPath: '/learn', checklist: items,
    })
    beforeEach(() => window.sessionStorage.clear())
    afterEach(() => window.sessionStorage.clear())

    it('lists each item with its verdict and no band, using the wording kept by the lesson that sent it', async () => {
      remember()
      server(() => json(shortDone()))
      show()

      const list = await screen.findByRole('list', { name: 'Kết quả theo từng mục kiểm tra' })
      const rows = within(list).getAllByRole('listitem')
      expect(rows).toHaveLength(2)
      expect(rows[0]).toHaveTextContent('Dùng đúng cấu trúc There are')
      expect(rows[0]).toHaveTextContent('Chưa đạt')
      expect(rows[1]).toHaveTextContent('Giữ nguyên nghĩa câu gốc')
      expect(rows[1]).toHaveTextContent('Đạt')
      expect(within(screen.getByRole('region', { name: 'Kết quả chấm bài viết ngắn' })).getByRole('status')).toHaveTextContent('Chưa đạt: còn mục cần sửa')
      expect(screen.queryByLabelText('Band Score')).not.toBeInTheDocument()
      expect(screen.queryByRole('list', { name: 'Band từng tiêu chí' })).not.toBeInTheDocument()
      expect(screen.queryByText('Nhận xét theo từng tiêu chí')).not.toBeInTheDocument()
      expect(within(screen.getByRole('region', { name: 'Kết quả chấm bài' })).getByLabelText('Nhận xét chung')).toHaveTextContent('Cần dùng There are.')
      expect(screen.getByRole('heading', { level: 1, name: 'Viết ngắn · Viết lại câu' })).toBeInTheDocument()
    })

    it('says the answer passed only when every item passed', async () => {
      remember()
      server(() => json(shortDone({ checklist: [{ code: 'C1', judgment: 'PASS' }, { code: 'C2', judgment: 'PASS' }] })))
      show()

      const result = await screen.findByRole('region', { name: 'Kết quả chấm bài viết ngắn' })
      expect(within(result).getByRole('status')).toHaveTextContent('Đạt: giáo viên đánh giá mọi mục bắt buộc đều đạt.')
    })

    it('shows the code of an item when its wording was not kept, and still shows every verdict', async () => {
      server(() => json(shortDone()))
      show()

      const rows = within(await screen.findByRole('list', { name: 'Kết quả theo từng mục kiểm tra' })).getAllByRole('listitem')
      expect(rows[0]).toHaveTextContent('C1')
      expect(rows[0]).toHaveTextContent('Chưa đạt')
      expect(rows[1]).toHaveTextContent('C2')
    })

    it('reads the wording the server gives for an item before the one kept in the browser', async () => {
      remember()
      server(() => json(shortDone({ checklist: [{ code: 'C1', judgment: 'FAIL', criterion: 'Từ server' }, { code: 'C2', judgment: 'PASS' }] })))
      show()

      const rows = within(await screen.findByRole('list', { name: 'Kết quả theo từng mục kiểm tra' })).getAllByRole('listitem')
      expect(rows[0]).toHaveTextContent('Từ server')
      expect(rows[1]).toHaveTextContent('Giữ nguyên nghĩa câu gốc')
    })

    it('lists the knowledge point of a failed item among what to study', async () => {
      remember()
      server(() => json(shortDone({
        studyPoints: [{ kind: 'KNOWLEDGE_POINT', knowledgePointId: point, practiceKnowledgePointId: point, name: 'Cấu trúc There are' }],
      })))
      show()

      const study = await screen.findByRole('region', { name: 'Cần ôn' })
      expect(within(study).getByText('Cấu trúc There are')).toBeInTheDocument()
      expect(within(study).getByText('Có mục chưa đạt trong danh sách kiểm tra')).toBeInTheDocument()
      expect(within(study).getByRole('button', { name: 'Luyện tập Cấu trúc There are' })).toBeInTheDocument()
    })
  })
})
