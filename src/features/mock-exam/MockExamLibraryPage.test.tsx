import { render, screen, waitFor } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { MockExamLibraryPage } from './MockExamLibraryPage'

const api = vi.hoisted(() => ({ getMockExamCatalog: vi.fn(), startMockExam: vi.fn() }))
vi.mock('./mockExamApi', () => api)
vi.mock('@/components/SiteNavbar', () => ({ SiteNavbar: () => null }))

const exams = [
  { packageId: 'p1', packageVersionId: 'v1', code: 'MOCK-1', title: 'Đề thi thử 1', premiumOnly: false },
  { packageId: 'p2', packageVersionId: 'v2', code: 'MOCK-2', title: 'Đề thi thử Premium', premiumOnly: true },
]

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/mock-exams']}>
      <Routes>
        <Route element={<MockExamLibraryPage />} path="/mock-exams" />
        <Route element={<p>Đang ở bài thi</p>} path="/mock-exams/attempts/:attemptId" />
      </Routes>
    </MemoryRouter>,
  )
}

describe('MockExamLibraryPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('says what a free learner pays and locks Premium exams', async () => {
    api.getMockExamCatalog.mockResolvedValue({ premium: false, pointCost: 12, exams })
    renderPage()

    expect(await screen.findByText(/tốn 12 điểm, tối đa 1 lượt trong 24 giờ/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cần Premium' })).toBeDisabled()
    expect(screen.getByText('Đề này chỉ dành cho tài khoản Premium.')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Bắt đầu' })).toHaveLength(1)
  })

  it('shows a Premium learner the free allowance', async () => {
    api.getMockExamCatalog.mockResolvedValue({ premium: true, pointCost: 0, exams })
    renderPage()

    expect(await screen.findByText(/thi thử miễn phí, tối đa 3 lượt/)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Bắt đầu' })).toHaveLength(2)
  })

  it('confirms the cost, then opens the exam it started', async () => {
    api.getMockExamCatalog.mockResolvedValue({ premium: false, pointCost: 12, exams })
    api.startMockExam.mockResolvedValue({ attemptId: 'attempt-9', alreadyOpen: false, pointsCharged: 12 })
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Bắt đầu' }))
    expect(await screen.findByText(/Bạn sẽ bị trừ 12 điểm/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Vào thi' }))

    expect(await screen.findByText('Đang ở bài thi')).toBeInTheDocument()
    expect(api.startMockExam).toHaveBeenCalledWith('v1', expect.any(String))
  })

  it('keeps the request key after a server fault but renews it after a refusal', async () => {
    api.getMockExamCatalog.mockResolvedValue({ premium: false, pointCost: 12, exams })
    const busy = () => new HttpError(503, 'Máy chủ bận.', { message: 'Máy chủ bận.' })
    const limit = () => new HttpError(409, 'Bạn đã hết lượt thi thử.', { code: 'MOCK_LIMIT_REACHED', message: 'Bạn đã hết lượt thi thử.' })
    api.startMockExam
      .mockRejectedValueOnce(busy()).mockRejectedValueOnce(busy())
      .mockRejectedValueOnce(limit()).mockRejectedValueOnce(limit())
    renderPage()

    // A failed start leaves the dialog open with the message in it, so the learner can try again from there.
    const tryStart = async () => {
      const before = api.startMockExam.mock.calls.length
      await userEvent.click(await screen.findByRole('button', { name: 'Vào thi' }))
      await waitFor(() => expect(api.startMockExam.mock.calls.length).toBe(before + 1))
      await waitFor(() => expect(screen.getByRole('button', { name: 'Vào thi' })).toBeEnabled())
    }
    await userEvent.click(await screen.findByRole('button', { name: 'Bắt đầu' }))
    await tryStart()
    await tryStart()
    const [first, second] = api.startMockExam.mock.calls.map((call) => call[1])
    expect(second).toBe(first)

    await tryStart()
    await tryStart()
    const [, , third, fourth] = api.startMockExam.mock.calls.map((call) => call[1])
    expect(fourth).not.toBe(third)
    expect(screen.getByRole('alert')).toHaveTextContent('Bạn đã hết lượt thi thử.')
  })
})
