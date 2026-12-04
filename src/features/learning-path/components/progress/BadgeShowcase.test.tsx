import { fireEvent, render, screen } from '@/test/render'
import { describe, expect, it } from 'vitest'
import type { Badge } from '~types/learningPath'
import { BadgeShowcase } from './BadgeShowcase'

const badge = (code: string, name: string, awarded = true): Badge => ({
  code, name, description: `Mô tả ${name}`, rewardPoints: 0, awarded, awardedAt: awarded ? '2026-11-30T08:00:00Z' : null, progress: null,
})

const title = () => screen.getByText((_, el) => el?.classList.contains('bsc__title') ?? false).textContent?.trim()

describe('BadgeShowcase', () => {
  it('opens on the highest tier badge held and leaves out the ones not earned', () => {
    render(<BadgeShowcase badges={[badge('STREAK_3', 'Chuỗi 3 ngày'), badge('STREAK_365', 'Chuỗi 365 ngày'), badge('LEVEL_50', 'Cấp 50', false)]} />)
    expect(title()).toBe('Chuỗi 365 ngày')
    expect(screen.getByText('Huyền thoại · Chuỗi ngày học')).toBeInTheDocument()
  })

  it('moves along the arc with the arrows and wraps around', () => {
    render(<BadgeShowcase badges={[badge('STREAK_3', 'Chuỗi 3 ngày'), badge('STREAK_365', 'Chuỗi 365 ngày')]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Huy hiệu tiếp theo' }))
    expect(title()).toBe('Chuỗi 3 ngày')
    fireEvent.click(screen.getByRole('button', { name: 'Huy hiệu tiếp theo' }))
    expect(title()).toBe('Chuỗi 365 ngày')
    fireEvent.keyDown(screen.getByRole('region', { name: 'Huy hiệu đã nhận' }), { key: 'ArrowLeft' })
    expect(title()).toBe('Chuỗi 3 ngày')
  })

  it('flips the middle badge to its details and back', () => {
    render(<BadgeShowcase badges={[badge('COURSE_PASSED', 'Hoàn thành khóa')]} />)
    const card = screen.getByRole('button', { name: 'Lật huy hiệu Hoàn thành khóa để xem chi tiết' })
    fireEvent.click(card)
    expect(card).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Mô tả Hoàn thành khóa')).toBeInTheDocument()
    fireEvent.click(card)
    expect(card).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('button', { name: 'Huy hiệu tiếp theo' })).not.toBeInTheDocument()
  })
})
