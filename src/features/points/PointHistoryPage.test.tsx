import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '@/lib/httpClient'
import { PointHistoryPage } from './PointHistoryPage'
import { pointTypeOptions, type PointDirection } from './pointHistoryApi'

vi.mock('@/lib/httpClient', async (original) => ({ ...await original<typeof import('@/lib/httpClient')>(), apiRequest: vi.fn() }))
vi.mock('@/components/SiteNavbar', () => ({ SiteNavbar: () => null }))

const entry = (n: number, extra: Record<string, unknown> = {}) => ({
  id: `entry-${n}`, delta: -3, balanceAfter: 97, transactionType: 'AI_GRADING_DEBIT', description: 'internal note',
  createdAt: '2026-12-07T03:00:00Z', ...extra,
})

/** Answers the wallet and each page of the history. */
function server(pages: unknown[][]) {
  vi.mocked(apiRequest).mockImplementation(async (path: string) => {
    if (!path.includes('history')) return { balance: 97 } as never
    return (pages[Number(new URL(path, 'http://x').searchParams.get('offset')) / 20] ?? []) as never
  })
}

const show = () => render(<MemoryRouter><PointHistoryPage /></MemoryRouter>)

describe('PointHistoryPage', () => {
  beforeEach(() => { vi.mocked(apiRequest).mockReset() })

  it('lists what changed, the balance after it, and only notes written for the learner', async () => {
    server([[entry(1), entry(2, { delta: 50, balanceAfter: 100, transactionType: 'ADMIN_ADJUSTMENT', description: 'Bù lỗi hệ thống' })]])
    show()

    expect(await screen.findByText('AI chấm bài')).toBeInTheDocument()
    expect(screen.getByText('Bù lỗi hệ thống')).toBeInTheDocument()
    expect(screen.getByText('+50')).toBeInTheDocument()
    expect(screen.getByText('−3')).toBeInTheDocument()
    expect(screen.queryByText('internal note')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xem thêm giao dịch cũ hơn' })).not.toBeInTheDocument()
  })

  it('adds the older page and stops offering more at the end', async () => {
    server([Array.from({ length: 20 }, (_, n) => entry(n)), [entry(20, { transactionType: 'KEY_CREDIT', delta: 100, description: null })]])
    show()

    await userEvent.click(await screen.findByRole('button', { name: 'Xem thêm giao dịch cũ hơn' }))

    expect(await screen.findByText('Nạp bằng mã kích hoạt')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').filter((row) => row.className === 'ph-row')).toHaveLength(21)
    expect(screen.queryByRole('button', { name: 'Xem thêm giao dịch cũ hơn' })).not.toBeInTheDocument()
  })

  it('asks the server for the chosen direction and offers a way back from an empty result', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path: string) => {
      if (!path.includes('history')) return { balance: 97 } as never
      return (path.includes('direction=OUT') ? [] : [entry(1, { delta: 50, transactionType: 'KEY_CREDIT', description: null })]) as never
    })
    show()
    expect(await screen.findByText('+50')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Trừ đi' }))

    expect(await screen.findByText('Không có giao dịch nào khớp bộ lọc')).toBeInTheDocument()
    expect(apiRequest).toHaveBeenCalledWith('/api/access/me/points/history?offset=0&limit=20&direction=OUT', { auth: true })
    await userEvent.click(screen.getByRole('button', { name: 'Bỏ lọc' }))
    expect(await screen.findByText('+50')).toBeInTheDocument()
  })

  it('offers only the kinds that can move the balance in the chosen direction', () => {
    const labels = (direction: PointDirection) => pointTypeOptions(direction).map((option) => option.label)
    expect(labels('ALL')).toHaveLength(7)
    expect(labels('IN')).toEqual(['Nạp bằng mã kích hoạt', 'Hoàn point chấm bài', 'Quản trị viên điều chỉnh'])
    expect(labels('OUT')).toEqual(['AI chấm bài', 'Hồi tim', 'Mua đóng băng chuỗi ngày', 'Mở khóa khóa học', 'Quản trị viên điều chỉnh'])
  })

  it('says so when nothing has happened yet', async () => {
    server([[]])
    show()

    expect(await screen.findByText('Bạn chưa có giao dịch point nào')).toBeInTheDocument()
  })
})
