import { fireEvent, render, screen, waitFor } from '@/test/render'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import type { Badge } from '~types/learningPath'
import { BadgeGrid } from './BadgeGrid'

const { shareMock } = vi.hoisted(() => ({ shareMock: vi.fn() }))
vi.mock('@/features/community/api/communityApi', () => ({ communityApi: { share: shareMock } }))

const awarded: Badge = { code: 'STREAK_30', name: 'Chuỗi 30 ngày', description: 'Học 30 ngày liên tiếp', rewardPoints: 10, awarded: true, awardedAt: '2026-11-30T08:00:00Z', progress: null }
const locked: Badge = { code: 'STREAK_100', name: 'Chuỗi 100 ngày', description: 'Học 100 ngày liên tiếp', rewardPoints: 0, awarded: false, awardedAt: null, progress: { current: 30, target: 100 } }

describe('BadgeGrid sharing', () => {
  beforeEach(() => shareMock.mockReset())

  it('offers sharing only for an awarded badge', () => {
    render(<BadgeGrid badges={[awarded, locked]} />)
    expect(screen.getAllByRole('button', { name: /Chia sẻ huy hiệu/ })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Chia sẻ huy hiệu Chuỗi 30 ngày lên bảng tin' })).toBeInTheDocument()
  })

  it('sends the badge code and then shows it as shared', async () => {
    shareMock.mockResolvedValue({ id: 'post-1' })
    render(<BadgeGrid badges={[awarded]} />)

    fireEvent.click(screen.getByRole('button', { name: /Chia sẻ huy hiệu/ }))

    await waitFor(() => expect(shareMock).toHaveBeenCalledWith({ type: 'BADGE', code: 'STREAK_30' }))
    expect(await screen.findByText('Đã chia sẻ')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Chia sẻ huy hiệu/ })).not.toBeInTheDocument()
  })

  it('shows the backend message in a toast and keeps the button when sharing fails', async () => {
    shareMock.mockRejectedValueOnce(new HttpError(403, 'Bạn chưa đạt thành tích này.', { details: { code: 'ACHIEVEMENT_NOT_EARNED' } }))
    render(<BadgeGrid badges={[awarded]} />)

    fireEvent.click(screen.getByRole('button', { name: /Chia sẻ huy hiệu/ }))

    expect(await screen.findByText('Bạn chưa đạt thành tích này.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Chia sẻ huy hiệu/ })).toBeEnabled()
    expect(screen.queryByText('Đã chia sẻ')).not.toBeInTheDocument()
  })
})
