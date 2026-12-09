import { fireEvent, render, screen, waitFor } from '@/test/render'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ExaminerFallbackActions } from './ExaminerFallbackActions'

const request = vi.hoisted(() => vi.fn())
vi.mock('@/lib/httpClient', async (original) => ({ ...await original<typeof import('@/lib/httpClient')>(), apiRequest: request }))

describe('sending an unsuccessful answer to an examiner', () => {
  beforeEach(() => { request.mockReset() })
  it('requires explicit permission before sending the recordings and reports remaining places', async () => {
    request.mockResolvedValue({ remainingToday: 1 })
    const sent = vi.fn()
    render(<ExaminerFallbackActions submissionId="recording" skill="SPEAKING" onSent={sent} />)
    fireEvent.click(screen.getByRole('button', { name: 'Gửi giáo viên chấm' }))
    expect(screen.getByRole('button', { name: 'Gửi bài' })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Gửi bài' }))
    await waitFor(() => expect(sent).toHaveBeenCalledOnce())
    expect(request).toHaveBeenCalledWith('/api/learning/speaking-practice/submissions/recording/examiner-fallback',
      { method: 'POST', auth: true, body: { consent: true } })
    expect(screen.getByText('Đã gửi giáo viên. Hôm nay còn 1 lượt miễn phí.')).toBeInTheDocument()
  })
  it('explains the practice-set restriction and preserves the dialog after a server refusal', async () => {
    request.mockRejectedValue(new Error('Hôm nay bạn đã gửi hết 2 bài miễn phí cho giáo viên.'))
    const sent = vi.fn()
    render(<ExaminerFallbackActions submissionId="essay" skill="WRITING" inPractice onSent={sent} />)
    fireEvent.click(screen.getByRole('button', { name: 'Gửi giáo viên chấm' }))
    expect(screen.getByText(/chỉ nộp được bộ luyện khi giáo viên chấm xong/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Gửi bài' }))
    expect(await screen.findByText('Hôm nay bạn đã gửi hết 2 bài miễn phí cho giáo viên.')).toBeInTheDocument()
    expect(sent).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
