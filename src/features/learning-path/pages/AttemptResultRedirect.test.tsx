import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, learningApi } from '../api'
import { AttemptResultRedirect } from './AttemptResultRedirect'

vi.mock('../api', async () => ({
  ...await import('../api/apiError'),
  learningApi: { getPlacementResult: vi.fn() },
}))

const ATTEMPT = '80000000-0000-4000-8000-000000000001'

function show(path = `/learn/results/${ATTEMPT}`) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/learn/results/:attemptId" element={<AttemptResultRedirect />} />
        <Route path="/learn/results" element={<AttemptResultRedirect />} />
        <Route path="/learn/placement/results/:attemptId" element={<p>Báo cáo thi đầu vào</p>} />
        <Route path="/learn/tests/:attemptId/result" element={<p>Kết quả bài thi</p>} />
        <Route path="/submission-history" element={<p>Báo cáo kết quả AI của tôi</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AttemptResultRedirect', () => {
  beforeEach(() => { vi.resetAllMocks() })

  it('opens the placement report when the attempt is a placement test', async () => {
    vi.mocked(learningApi.getPlacementResult).mockResolvedValue({} as never)
    show()

    expect(screen.getByText('Đang mở kết quả…')).toBeInTheDocument()
    expect(await screen.findByText('Báo cáo thi đầu vào')).toBeInTheDocument()
    expect(learningApi.getPlacementResult).toHaveBeenCalledWith(ATTEMPT)
  })

  it('opens the test result when the server says the attempt is not a placement test', async () => {
    vi.mocked(learningApi.getPlacementResult).mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Không tìm thấy bài thi đầu vào.'))
    show()

    expect(await screen.findByText('Kết quả bài thi')).toBeInTheDocument()
  })

  it('opens the list of reports rather than guessing when the server cannot tell', async () => {
    vi.mocked(learningApi.getPlacementResult).mockRejectedValue(new ApiError(503, 'SERVER_ERROR', 'Máy chủ đang bận.'))
    show()

    expect(await screen.findByText('Báo cáo kết quả AI của tôi')).toBeInTheDocument()
  })

  it('opens the list of reports when the address names no attempt, without asking the server', async () => {
    show('/learn/results')

    expect(await screen.findByText('Báo cáo kết quả AI của tôi')).toBeInTheDocument()
    expect(learningApi.getPlacementResult).not.toHaveBeenCalled()
  })
})
