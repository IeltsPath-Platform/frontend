import { render, screen } from '@/test/render'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemOverviewPage } from './SystemOverviewPage'

const { fetchServiceSnapshot, fetchActivityStats, fetchUserStats } = vi.hoisted(() => ({
  fetchServiceSnapshot: vi.fn(), fetchActivityStats: vi.fn(), fetchUserStats: vi.fn(),
}))
vi.mock('../api/systemAdminApi', () => ({ fetchServiceSnapshot, fetchActivityStats }))
vi.mock('../../users/api/userAdminApi', () => ({ fetchUserStats }))

const userStats = { total: 3, byStatus: { ACTIVE: 2, LOCKED: 1 }, byRole: { ADMIN: 1, CUSTOMER: 2 } }

describe('SystemOverviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchServiceSnapshot.mockRejectedValue(new Error('Service monitor is unavailable'))
    fetchUserStats.mockResolvedValue(userStats)
    fetchActivityStats.mockResolvedValue({ from: '2026-10-01', to: '2026-10-07', daily: [{ day: '2026-10-07', dau: 5, wau: 12, mau: 20 }], retention: [] })
  })

  it('keeps the user and activity summaries available when the service block fails', async () => {
    render(<MemoryRouter><SystemOverviewPage /></MemoryRouter>)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(await screen.findByLabelText('Người dùng')).toHaveTextContent('3 tài khoản · 1 bị khóa')
    expect(screen.getByText('Quản trị hệ thống: 1')).toBeInTheDocument()
    expect(screen.getByText('Ngày 2026-10-07 (giờ Việt Nam)')).toBeInTheDocument()
  })
})
