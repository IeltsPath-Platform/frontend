import { fireEvent, render, screen, within } from '@/test/render'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemOverviewPage } from './SystemOverviewPage'

const { fetchServiceSnapshot, fetchActivityStats, fetchUserStats, searchDeadLetterQueues } = vi.hoisted(() => ({
  fetchServiceSnapshot: vi.fn(), fetchActivityStats: vi.fn(), fetchUserStats: vi.fn(), searchDeadLetterQueues: vi.fn(),
}))
vi.mock('../api/systemAdminApi', () => ({ fetchServiceSnapshot, fetchActivityStats }))
vi.mock('../../users/api/userAdminApi', () => ({ fetchUserStats }))
vi.mock('../api/deadLetterApi', async (original) => ({ ...(await original<object>()), searchDeadLetterQueues }))

const service = (name: string, status: string, responseMs: number | null) => ({
  serviceId: `${name}-SERVICE`, status, instances: [{ instanceId: name, uri: 'http://localhost', status, responseMs }],
})
const open = () => render(<MemoryRouter><SystemOverviewPage /></MemoryRouter>)

async function rowsOf(panel: string) {
  const items = await within(await screen.findByRole('region', { name: panel })).findAllByRole('listitem')
  return items.map((item) => item.textContent)
}

describe('SystemOverviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchServiceSnapshot.mockResolvedValue({ checkedAt: '2026-10-07T00:00:00Z', services: [
      service('USER', 'UP', 8), service('CONTENT', 'UP', 30), service('GAME', 'DOWN', 5), service('ACCESS', 'UNKNOWN', null),
    ] })
    fetchUserStats.mockResolvedValue({ total: 3, byStatus: { ACTIVE: 2, LOCKED: 1 }, byRole: { ADMIN: 1, CUSTOMER: 2 } })
    fetchActivityStats.mockResolvedValue({ from: '2026-10-06', to: '2026-10-07', retention: [],
      daily: [{ day: '2026-10-06', dau: 4, wau: 11, mau: 19 }, { day: '2026-10-07', dau: 5, wau: 12, mau: 20 }] })
    searchDeadLetterQueues.mockResolvedValue({ messageCounts: { access: 0, learning: 7, content: 2 } })
  })

  it('shows the headline numbers, counting only running services as active', async () => {
    open()
    expect(await screen.findByRole('link', { name: /Dịch vụ hoạt động\s*2\s*\/4\s*2 dịch vụ cần kiểm tra/ })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Tài khoản\s*3\s*1 bị khóa/ })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /hôm nay\s*5\s*Hôm trước: 4/ })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Tin lỗi tồn đọng\s*9\s*Cần xử lý/ })).toBeInTheDocument()
  })

  it('lists services that are not running first, then the slowest', async () => {
    open()
    expect(await rowsOf('Thời gian phản hồi dịch vụ')).toEqual(['GameNgừng hoạt động', 'AccessChưa xác định', 'Content30 ms', 'User8 ms'])
  })

  it('never shows a service whose failed messages could not be read as having none', async () => {
    searchDeadLetterQueues.mockResolvedValue({ messageCounts: { access: null, learning: null } })
    open()
    expect(await screen.findByRole('link', { name: /Tin lỗi tồn đọng\s*—\s*2 dịch vụ không đọc được/ })).toBeInTheDocument()
    expect(await rowsOf('Tin lỗi theo dịch vụ')).toEqual(['AccessKhông đọc được', 'LearningKhông đọc được'])
  })

  it('keeps the other panels when one source fails', async () => {
    fetchServiceSnapshot.mockRejectedValue(new Error('Service monitor is unavailable'))
    open()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(await rowsOf('Đội ngũ vận hành')).toContain('Quản trị hệ thống1')
  })

  it('switches the measure of the activity chart', async () => {
    open()
    const month = await screen.findByRole('button', { name: '30 ngày' })
    fireEvent.click(month)
    expect(month).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Theo ngày' })).toHaveAttribute('aria-pressed', 'false')
  })
})
