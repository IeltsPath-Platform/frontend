import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { SpeakingResultDetail, SpeakingSubmissionResultPage } from './SpeakingSubmissionResultPage'
import { parseSpeakingResult } from './speakingResultView'
import type { SpeakingSubmission } from './speakingPracticeApi'

const api = vi.hoisted(() => ({ getSpeakingSubmission: vi.fn(), settleSpeakingSubmission: vi.fn() }))
const wallet = vi.hoisted(() => ({ checkAccess: vi.fn() }))
vi.mock('./speakingPracticeApi', () => api)
vi.mock('@/features/ai-result-report/ReportAiResult', () => ({
  ReportAiResult: ({ subjectType, subjectId, gradedAt }: { subjectType: string; subjectId: string; gradedAt?: string | null }) => (
    <button data-graded-at={gradedAt ?? undefined} type="button">Báo cáo {subjectType} {subjectId}</button>
  ),
}))
vi.mock('@/features/practice/writing/useWritingWallet', () => ({
  useWritingWallet: () => ({ client: undefined, isLoggedIn: true, checkAccess: wallet.checkAccess, onActivated: vi.fn() }),
}))

const display = {
  label: 'Điểm ước lượng để luyện tập',
  overallBand: null,
  summary: 'Bạn trả lời đúng ý nhưng câu còn ngắn.',
  focus: ['Nói câu dài hơn với một lý do'],
  criteria: [
    { code: 'FC', name: 'Fluency and coherence', band: 4.5, comment: 'Hay bị ngắt quãng.', strengths: ['Giữ được mạch chính'], weaknesses: [], evidence: [{ quote: 'I sleep and I spend time', note: 'Ý đơn giản' }] },
    { code: 'LR', name: 'Lexical resource', band: 5.0, comment: 'Từ vựng cơ bản.', strengths: [], weaknesses: [], evidence: [] },
    { code: 'GRA', name: 'Grammatical range and accuracy', band: 4.0, comment: 'Chủ yếu câu đơn. Cần thêm mệnh đề phụ.', strengths: [], weaknesses: ['Chưa dùng câu phức'], evidence: [{ quote: 'But I would like to exercise', note: 'Câu bắt đầu bằng But' }] },
    { code: 'PR', name: 'Pronunciation', band: 6.0, comment: 'Phát âm dễ hiểu.', strengths: [], weaknesses: [], evidence: [] },
  ],
  errors: [{ code: 'SPK_NO_LINKER', name: 'Thiếu từ nối', partNo: 1, excerpt: 'I sleep and I spend time', suggestion: 'Thêm because để nêu lý do.' }],
  pronunciation: {
    accuracy: 83, fluency: 90, pronunciation: 84,
    weakWords: [{ word: 'family', accuracy: 40, sounds: [{ symbol: 'f', accuracy: 30, heardAs: 'p' }], tip: 'Chạm răng trên vào môi dưới.' }],
    weakSounds: [{ symbol: 'f', count: 2, accuracy: 35, heardAs: 'p', words: ['family', 'fine'], tip: 'Đặt răng trên lên môi dưới rồi thổi hơi.' }],
  },
  rhythm: { wordsPerMinute: 120, longPauses: 3 },
  transcripts: [{
    partNo: 1, questionNo: 1, question: 'Do you work?', transcript: 'I am a student.',
    words: [
      { text: 'I', accuracy: 97, errorType: null, sounds: [{ symbol: 'aɪ', accuracy: 97, heardAs: null }] },
      { text: 'family', accuracy: 40, errorType: 'Mispronunciation', sounds: [{ symbol: 'f', accuracy: 30, heardAs: 'p' }, { symbol: 'æ', accuracy: 85, heardAs: null }] },
    ],
  }],
  transcriptQuality: { level: 'HIGH', warning: false, message: '' },
  bandLimits: [],
  partNotes: [],
  personalFeedback: { note: 'Hãy luyện câu có lý do.', studyPlan: ['Luyện 10 phút mỗi ngày'] },
}

function submission(status: SpeakingSubmission['status'], result: SpeakingSubmission['result'] = null): SpeakingSubmission {
  return { id: 'sub-1', packageVersionId: 'pv', scope: 'PART', status, pointCost: 5, failureCode: null, createdAt: '2026-11-04T10:00:00Z', recordings: [], result }
}

function renderPage() {
  return render(<MemoryRouter initialEntries={['/practice/speaking/submissions/sub-1/result']}>
    <Routes><Route path="/practice/speaking/submissions/:submissionId/result" element={<SpeakingSubmissionResultPage />} /></Routes>
  </MemoryRouter>)
}

describe('SpeakingSubmissionResultPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    wallet.checkAccess.mockResolvedValue({ balance: 0, subscription: null })
  })

  it('shows the band, every criterion, the errors and the transcript of a graded submission', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', display))
    renderPage()

    expect(await screen.findByText('Đã chấm xong')).toBeInTheDocument()
    // No overall band for one part: the average of the four criteria, rounded to the nearest half band like an IELTS
    // overall band (4.875 shows as 5.0, never 4.9), is shown and said to be an average.
    expect(within(screen.getByRole('region', { name: 'Band Speaking' })).getByText('5.0')).toBeInTheDocument()
    expect(screen.getByText(/Trung bình các tiêu chí/)).toBeInTheDocument()
    // The weakest criterion is marked in the score panel and again on its own bar.
    expect(screen.getAllByText('Cần cải thiện nhất')).toHaveLength(2)
    expect(screen.getByRole('region', { name: 'Lỗi nên sửa' })).toHaveTextContent('Thiếu từ nối')
    // The word the speech service scored weakest is shown in the word-by-word view, with its sounds and the model's tip.
    const breakdown = screen.getByRole('region', { name: 'Phát âm từng từ, từng âm' })
    expect(within(breakdown).getByRole('button', { name: 'family' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(breakdown).getByRole('list', { name: 'Các âm của từ family' })).toHaveTextContent('/f/')
    expect(within(breakdown).getByText(/Chạm răng trên vào môi dưới/)).toBeInTheDocument()
    expect(screen.getAllByText('family').length).toBeGreaterThan(0)
    // The two lists of next steps each say what they are, so they never read as one list numbered twice.
    expect(screen.getByText('Trọng tâm cải thiện')).toBeInTheDocument()
    expect(screen.getByText('Kế hoạch luyện tập')).toBeInTheDocument()
    expect(screen.getByText('I am a student.')).toBeInTheDocument()
    expect(api.settleSpeakingSubmission).not.toHaveBeenCalled()
  })

  it('tells the learner the speech was not English instead of showing words and scores that are only guesses', async () => {
    const notEnglish = { ...display, bandLimits: [{ reason: 'NOT_ENGLISH', cap: 2, message: 'Bài nói có đoạn không phải tiếng Anh nên band bị giới hạn.' }] }
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', notEnglish))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Bài nói này không phải tiếng Anh')
    expect(screen.getByText(/ghi âm lại và trả lời bằng tiếng Anh/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Band Speaking' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Phát âm từng từ, từng âm' })).not.toBeInTheDocument()
    expect(screen.queryByText('I am a student.')).not.toBeInTheDocument()
    // The learner can still report the result.
    expect(screen.getByRole('button', { name: 'Báo cáo SPEAKING_SUBMISSION sub-1' })).toBeInTheDocument()
  })

  it('lets the learner report the AI result of a graded Speaking submission', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', display))
    renderPage()

    const report = await screen.findByRole('button', { name: 'Báo cáo SPEAKING_SUBMISSION sub-1' })
    // The date the submission already carries is all the screen knows of the grade: no request is made for another.
    expect(report).toHaveAttribute('data-graded-at', '2026-11-04T10:00:00Z')
  })

  it('never talks about payment on the result page', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', display))
    const { container } = renderPage()
    await screen.findByText('Đã chấm xong')

    expect(container.textContent).not.toMatch(/thanh toán|nạp thêm/i)
  })

  it('releases a graded submission by itself and then shows it', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('PAYMENT_PENDING'))
    api.settleSpeakingSubmission.mockResolvedValue(submission('GRADED', display))
    const { container } = renderPage()

    expect(await screen.findByText('Đã chấm xong')).toBeInTheDocument()
    expect(api.settleSpeakingSubmission).toHaveBeenCalledWith('sub-1')
    expect(container.textContent).not.toMatch(/thanh toán/i)
  })

  it('keeps the grade and offers a retry when the balance has fallen short', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('PAYMENT_PENDING'))
    api.settleSpeakingSubmission.mockRejectedValueOnce(new HttpError(402, 'Not enough points', null, 'INSUFFICIENT_POINTS'))
    renderPage()

    expect(await screen.findByText('Chưa nhận được kết quả')).toBeInTheDocument()
    api.settleSpeakingSubmission.mockResolvedValue(submission('GRADED', display))
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))

    expect(await screen.findByText('Đã chấm xong')).toBeInTheDocument()
    expect(api.settleSpeakingSubmission).toHaveBeenCalledTimes(2)
  })

  it('says the grader is down, not that an examiner will look, and that the learner was not charged', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('NEEDS_EXAMINER'))
    renderPage()

    expect(await screen.findByText('Hệ thống chấm đang lỗi')).toBeInTheDocument()
    expect(screen.getByText(/vui lòng thử lại sau/)).toBeInTheDocument()
    expect(screen.getByText(/không bị trừ point/)).toBeInTheDocument()
    expect(screen.queryByText(/giám khảo|giáo viên/i)).not.toBeInTheDocument()
  })

  it('shows a calm waiting message while the submission is being graded', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADING'))
    renderPage()

    expect(await screen.findByText('Đang chấm bài')).toBeInTheDocument()
    await waitFor(() => expect(api.getSpeakingSubmission).toHaveBeenCalledTimes(1))
  })

  it('says the AI marks are for reference only and points to the Premium plans for a teacher', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', display))
    renderPage()

    const note = await screen.findByRole('note')
    expect(note).toHaveTextContent('Kết quả do AI chấm, chỉ mang tính tham khảo.')
    expect(await screen.findByRole('button', { name: 'Xem gói Premium' })).toBeInTheDocument()
    expect(note).toHaveTextContent('chọn giáo viên chấm khi gửi bài luyện')
  })

  it('tells a Premium learner to choose a teacher next time instead of offering the plan they have', async () => {
    wallet.checkAccess.mockResolvedValue({ balance: 0, subscription: { status: 'ACTIVE', endsAt: null, remainingCredits: 4 } })
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', display))
    renderPage()

    const note = await screen.findByRole('note')
    await waitFor(() => expect(note).toHaveTextContent('lần gửi bài sau hãy chọn giáo viên chấm'))
    expect(screen.queryByRole('button', { name: 'Xem gói Premium' })).not.toBeInTheDocument()
  })

  it('offers no teacher on a test result, where the learner cannot choose one', () => {
    render(<MemoryRouter><SpeakingResultDetail teacherChoice={false} view={parseSpeakingResult(display)} /></MemoryRouter>)

    expect(screen.getByRole('note')).toHaveTextContent('Kết quả do AI chấm, chỉ mang tính tham khảo.')
    expect(screen.getByRole('note')).not.toHaveTextContent(/giáo viên|Premium/)
    expect(wallet.checkAccess).not.toHaveBeenCalled()
  })

  it('opens the Premium plans in a popup on the same page, then the key dialog for the chosen plan', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', display))
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Xem gói Premium' }))
    const plans = await screen.findByRole('dialog')
    expect(within(plans).getByText('Premium 30 Ngày')).toBeInTheDocument()
    expect(within(plans).getByText('Premium 90 Ngày')).toBeInTheDocument()
    expect(within(plans).getByText('Phổ biến nhất')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Kết quả chấm bài', hidden: true })).toBeInTheDocument() // still on the result page

    await userEvent.click(within(plans).getByRole('radio', { name: /Premium 30 Ngày/ }))
    await userEvent.click(within(plans).getByRole('button', { name: /Kích hoạt bằng Mã Key — Premium 30 Ngày/ }))

    const key = await screen.findByRole('dialog', { name: /Nhập mã kích hoạt/ })
    expect(key).toHaveTextContent('Premium 30 Ngày')
  })

  it('adds a line about hard-to-recognise speech only when the recording was hard to recognise', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', { ...display, transcriptQuality: { level: 'LOW', warning: true, message: 'x' } }))
    renderPage()

    expect(await screen.findByRole('note')).toHaveTextContent('khó nhận dạng')
  })

  it('opens the weakest criterion on arrival and keeps the others as one-line bars', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', display))
    renderPage()

    expect(await screen.findByText('Bấm vào từng tiêu chí để xem chi tiết')).toBeInTheDocument()
    const weakest = screen.getByRole('button', { name: /Grammatical range and accuracy/ })
    const fluency = screen.getByRole('button', { name: /Fluency and coherence/ })
    expect(weakest).toHaveAttribute('aria-expanded', 'true')
    expect(fluency).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('Chưa dùng câu phức')).toBeInTheDocument()
    // A closed bar still says the main thing in one line (the first sentence of the comment).
    expect(within(fluency).getByText('Hay bị ngắt quãng.')).toBeInTheDocument()
  })

  it('opens one criterion at a time', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', display))
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: /Fluency and coherence/ }))

    expect(screen.getByRole('button', { name: /Fluency and coherence/ })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: /Grammatical range and accuracy/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('Giữ được mạch chính')).toBeInTheDocument()
    expect(screen.queryByText('Chưa dùng câu phức')).not.toBeInTheDocument()
  })

  it('brings the pressed criterion to the top of the screen, and does not scroll on arrival', async () => {
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', display))
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: /Fluency and coherence/ }))

    expect(scrolled).toHaveBeenCalledTimes(1)
    expect(scrolled.mock.contexts[0]).toBe(screen.getByRole('button', { name: /Fluency and coherence/ }))
    expect(scrolled).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }))
  })

  it('opens only the first of several weaknesses that have a fix, and shows the fix and the rule when opened', async () => {
    const weak = (name: string) => `${name} ở 2 chỗ: "he live", "he work". Sửa: "he lives", "he works". Quy tắc: thêm -s.`
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', {
      ...display,
      criteria: display.criteria.map((item: { code: string }) => (item.code === 'GRA' ? { ...item, weaknesses: [weak('Thiếu -s'), weak('Sai thì')] } : item)),
    }))
    renderPage()

    const list = await screen.findByRole('list', { name: 'Cần cải thiện' })
    const [first, second] = Array.from(list.querySelectorAll('details'))
    expect(first).toHaveAttribute('open')
    expect(second).not.toHaveAttribute('open')
    expect(within(list).getByText('Sửa trước')).toBeInTheDocument()

    await userEvent.click(within(second as HTMLElement).getByText(/^Sai thì/))
    expect(second).toHaveAttribute('open')
  })

  it('shows the three speech scores on the closed Pronunciation bar', async () => {
    api.getSpeakingSubmission.mockResolvedValue(submission('GRADED', display))
    renderPage()

    const pronunciation = await screen.findByRole('button', { name: /Pronunciation/ })
    expect(pronunciation).toHaveAttribute('aria-expanded', 'false')
    expect(within(pronunciation).getByText('83')).toBeInTheDocument()
    expect(within(pronunciation).getByText('90')).toBeInTheDocument()
    expect(within(pronunciation).getByText('84')).toBeInTheDocument()
  })})
