import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SpeakingExaminerResult } from './SpeakingExaminerResult'
import type { SpeakingSubmission } from './speakingPracticeApi'

const api = vi.hoisted(() => ({ getSpeakingHumanReview: vi.fn(), getSpeakingRecordingUrl: vi.fn(), getModelAnswerUrl: vi.fn() }))
const examiners = vi.hoisted(() => ({ getExaminer: vi.fn() }))
const jobs = vi.hoisted(() => ({ findJobOfReview: vi.fn() }))

vi.mock('./speakingPracticeApi', () => api)
vi.mock('../writing/examinerApi', () => examiners)
vi.mock('../writing/gradingJobApi', () => jobs)

const REVIEW = '30000000-0000-4000-8000-000000000001'
const EXAMINER = '30000000-0000-4000-8000-000000000002'

const submission: SpeakingSubmission = {
  id: '30000000-0000-4000-8000-000000000003', packageVersionId: 'pv', scope: 'PART', status: 'AWAITING_EXAMINER', pointCost: 0,
  failureCode: null, createdAt: '2026-12-02T08:49:00Z',
  recordings: [
    { questionVersionId: '30000000-0000-4000-8000-0000000000a1', sectionId: 's', partNo: 1, questionNo: 1, uploaded: true, durationMs: 12000, question: 'Do you work or study?' },
    { questionVersionId: '30000000-0000-4000-8000-0000000000a2', sectionId: 's', partNo: 1, questionNo: 2, uploaded: true, durationMs: 18000 },
  ],
}

const examiner = {
  id: EXAMINER, displayName: 'Ms Lan Phương', avatarUrl: null, bio: '10 năm luyện thi IELTS.', ieltsBand: 8.5,
  certificates: [{ name: 'CELTA', issuer: 'Cambridge', year: 2016, score: null }], acceptingSubmissions: true,
}

const show = () => render(<MemoryRouter><SpeakingExaminerResult submission={submission} /></MemoryRouter>)

describe('SpeakingExaminerResult', () => {
  beforeEach(() => {
    Object.values({ ...api, ...examiners, ...jobs }).forEach((mock) => mock.mockReset())
    examiners.getExaminer.mockResolvedValue(examiner)
    jobs.findJobOfReview.mockResolvedValue(null)
  })

  it('says the answer was sent, names the teacher and what was sent, and offers something to do while waiting', async () => {
    api.getSpeakingHumanReview.mockResolvedValue({ reviewSubmissionId: REVIEW, examinerId: EXAMINER, status: 'PENDING' })

    show()

    expect(await screen.findByText('Bài nói của bạn đã được gửi cho giáo viên')).toBeInTheDocument()
    expect(await screen.findByText('Ms Lan Phương')).toBeInTheDocument()
    expect(screen.getByText('IELTS 8.5')).toBeInTheDocument()
    expect(screen.getByText('2 câu · 00:30')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Tiến trình chấm bài' })).toHaveTextContent('Giáo viên đang chấm')
    expect(screen.getByRole('link', { name: /Luyện thêm Speaking/ })).toHaveAttribute('href', '/practice-tests?skill=speaking')
    expect(screen.getByRole('link', { name: 'Xem lịch sử bài Speaking' })).toHaveAttribute('href', '/submission-history?tab=practice&skill=speaking')
  })

  it('keeps the teacher card with a general line when the profile of the teacher cannot be read', async () => {
    api.getSpeakingHumanReview.mockResolvedValue({ reviewSubmissionId: REVIEW, examinerId: EXAMINER, status: 'PENDING' })
    examiners.getExaminer.mockRejectedValue(new Error('gone'))

    show()

    expect(await screen.findByText('Giáo viên bạn đã chọn')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Bài đã gửi' })).toBeInTheDocument()
  })

  it('shows the deadline of the job when Assessment knows it', async () => {
    api.getSpeakingHumanReview.mockResolvedValue({ reviewSubmissionId: REVIEW, examinerId: EXAMINER, status: 'PENDING' })
    jobs.findJobOfReview.mockResolvedValue({ requestedAt: '2026-12-02T08:49:00Z', deadline: '2099-01-01T00:00:00Z' })

    show()

    expect(await screen.findByText(/Hạn chấm: /)).toBeInTheDocument()
    expect(await screen.findByText('Còn khoảng 2 ngày')).toBeInTheDocument()
  })

  it('shows the band, the four criteria with their comments and the feedback once the teacher has graded', async () => {
    api.getSpeakingHumanReview.mockResolvedValue({
      reviewSubmissionId: REVIEW, examinerId: EXAMINER, status: 'DONE', band: 6.5, feedback: 'Điểm mạnh\nTự tin khi trả lời.\nCố gắng thêm.',
      criteria: [{ criterion: 'FC', band: 6.5, comment: 'Khá liền mạch.' }, { criterion: 'PR', band: 6, comment: 'Âm cuối còn thiếu.' }],
    })

    show()

    expect(await screen.findByText(/Giáo viên đã chấm xong/)).toBeInTheDocument()
    expect(screen.getByLabelText('Band tổng')).toHaveTextContent('6.5')
    expect(screen.getByText('Fluency & Coherence')).toBeInTheDocument()
    expect(screen.getByText('Âm cuối còn thiếu.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 4, name: 'Điểm mạnh' })).toBeInTheDocument()
    expect(screen.getByText('Tự tin khi trả lời.')).toBeInTheDocument()
  })

  it('puts the learner\'s own recordings between the band and the criteria, and plays one from a signed address', async () => {
    api.getSpeakingHumanReview.mockResolvedValue({
      reviewSubmissionId: REVIEW, examinerId: EXAMINER, status: 'DONE', band: 6.5, feedback: 'Tốt.',
      criteria: [{ criterion: 'FC', band: 6.5, comment: 'Khá liền mạch.' }],
    })
    api.getSpeakingRecordingUrl.mockResolvedValue({ url: 'https://signed.example/a.wav', expiresInSeconds: 900 })

    show()

    const recordings = await screen.findByRole('region', { name: 'Bài nói của bạn' })
    const criteria = screen.getByRole('region', { name: 'Điểm từng tiêu chí' })
    expect(recordings.compareDocumentPosition(criteria) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('Do you work or study?')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: /Nghe lại/ })[0])

    await waitFor(() => expect(screen.getByLabelText('Bản ghi Part 1 · Câu 1')).toHaveAttribute('src', 'https://signed.example/a.wav'))
    expect(api.getSpeakingRecordingUrl).toHaveBeenCalledWith(submission.id, '30000000-0000-4000-8000-0000000000a1')
  })

  const DETAIL = {
    notes: [
      { recordingIndex: 0, atMs: 4200, category: 'PRONUNCIATION', note: 'Âm cuối bị nuốt.', suggestion: 'Đọc rõ /d/.' },
      { recordingIndex: 0, atMs: 9000, category: 'GRAMMAR', note: 'Thiếu chủ ngữ.' },
    ],
    questions: [{ recordingIndex: 0, comment: 'Câu trả lời ngắn.', modelAnswerAudio: 'model-answer/e/6f1c2b9e-3a4d-4e5f-8a7b-9c0d1e2f3a4b.webm' }],
    summary: { strengths: 'Tự tin khi nói.', fixFirst: ['Mở rộng câu', 'Đọc rõ âm cuối'], nextBand: 'Thêm lý do và ví dụ.' },
  }
  const gradedWith = (detail: unknown) => ({
    reviewSubmissionId: REVIEW, examinerId: EXAMINER, status: 'DONE', band: 6, feedback: 'Điểm mạnh\nTự tin khi nói.', speakingDetail: detail,
    criteria: [{ criterion: 'FC', band: 6, comment: 'Ổn.' }],
  })

  it('shows the summary as three blocks: what went well, what to fix first, and the way to the next band', async () => {
    api.getSpeakingHumanReview.mockResolvedValue(gradedWith(DETAIL))

    show()

    const summary = await screen.findByRole('region', { name: 'Tổng kết của giáo viên' })
    expect(summary).toHaveTextContent('Điểm mạnh')
    expect(summary).toHaveTextContent('Tự tin khi nói.')
    expect(summary).toHaveTextContent('Cần sửa trước')
    expect(summary).toHaveTextContent('Mở rộng câu')
    expect(summary).toHaveTextContent('Đọc rõ âm cuối')
    expect(summary).toHaveTextContent('Để lên band kế tiếp')
    // The general feedback is not repeated when the summary is there.
    expect(screen.queryByRole('region', { name: 'Nhận xét chung' })).not.toBeInTheDocument()
  })

  it('counts the notes by category in the summary card', async () => {
    api.getSpeakingHumanReview.mockResolvedValue(gradedWith(DETAIL))

    show()

    const counts = await screen.findByLabelText('Các ghi chú của giáo viên')
    expect(counts).toHaveTextContent('2 ghi chú trên bản ghi')
    expect(counts).toHaveTextContent('Phát âm 1')
    expect(counts).toHaveTextContent('Ngữ pháp 1')
  })

  it('lists the notes and the comment under the recording they belong to, with the spoken model answer of the teacher to play', async () => {
    api.getSpeakingHumanReview.mockResolvedValue(gradedWith(DETAIL))
    api.getModelAnswerUrl.mockResolvedValue({ url: 'https://signed.example/model.webm', expiresInSeconds: 900 })

    show()

    expect(await screen.findByText(/Âm cuối bị nuốt./)).toBeInTheDocument()
    expect(screen.getByText('→ Đọc rõ /d/.')).toBeInTheDocument()
    expect(screen.getByText('Câu trả lời ngắn.')).toBeInTheDocument()
    // The model answer is heard, not read: nothing is asked for until the learner presses play, and only the question that has one shows it.
    expect(api.getModelAnswerUrl).not.toHaveBeenCalled()
    expect(screen.getAllByText('Bạn có thể nói thế này')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /Nghe giáo viên nói mẫu/ }))
    await waitFor(() => expect(screen.getByLabelText('Giáo viên nói mẫu')).toHaveAttribute('src', 'https://signed.example/model.webm'))
    expect(api.getModelAnswerUrl).toHaveBeenCalledWith(submission.id, 0)
    // The second recording has nothing pinned to it.
    expect(screen.getAllByText(/Âm cuối bị nuốt/)).toHaveLength(1)
  })

  it('plays the recording from the moment of a note, loading it first when it was not played yet', async () => {
    api.getSpeakingHumanReview.mockResolvedValue(gradedWith(DETAIL))
    api.getSpeakingRecordingUrl.mockResolvedValue({ url: 'https://signed.example/a.wav', expiresInSeconds: 900 })
    const moments: number[] = []
    Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { configurable: true, get: () => 0, set: (value: number) => { moments.push(value) } })
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined)

    show()
    fireEvent.click(await screen.findByRole('button', { name: '0:04' }))

    const player = await screen.findByLabelText('Bản ghi Part 1 · Câu 1')
    fireEvent(player, new Event('loadedmetadata'))
    expect(moments).toContain(4.2)
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled()
  })

  it('still shows the general feedback of a review without the structured summary', async () => {
    api.getSpeakingHumanReview.mockResolvedValue(gradedWith(null))

    show()

    expect(await screen.findByRole('region', { name: 'Nhận xét chung' })).toHaveTextContent('Tự tin khi nói.')
    expect(screen.queryByRole('region', { name: 'Tổng kết của giáo viên' })).not.toBeInTheDocument()
  })

  it('says so when a recording cannot be loaded, and lets the learner try again', async () => {
    api.getSpeakingHumanReview.mockResolvedValue({ reviewSubmissionId: REVIEW, examinerId: EXAMINER, status: 'PENDING' })
    api.getSpeakingRecordingUrl.mockRejectedValue(new Error('down'))

    show()
    fireEvent.click((await screen.findAllByRole('button', { name: /Nghe lại/ }))[0])

    expect(await screen.findByText('Chưa tải được bản ghi này. Hãy thử lại.')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Nghe lại/ })).toHaveLength(2)
  })

  it('says the request was cancelled and the credit given back', async () => {
    api.getSpeakingHumanReview.mockResolvedValue({ reviewSubmissionId: REVIEW, examinerId: EXAMINER, status: 'CANCELLED' })

    show()

    expect(await screen.findByText('Yêu cầu chấm đã bị hủy')).toBeInTheDocument()
  })
})
