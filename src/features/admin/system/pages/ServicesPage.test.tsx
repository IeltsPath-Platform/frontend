import { act, render, screen, waitFor } from '@/test/render'
import { answerConfirm } from '@/test/confirm'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ServicesPage } from './ServicesPage'

const { fetchServiceSnapshot, fetchActivityStats } = vi.hoisted(() => ({ fetchServiceSnapshot: vi.fn(), fetchActivityStats: vi.fn() }))
vi.mock('../api/systemAdminApi', () => ({ fetchServiceSnapshot, fetchActivityStats }))
const deadLetters = vi.hoisted(() => ({ listDeadLetters: vi.fn(), replayDeadLetters: vi.fn(), peekDeadLetters: vi.fn() }))
vi.mock('../api/deadLetterApi', async (original) => ({ ...(await original<typeof import('../api/deadLetterApi')>()), ...deadLetters }))

const snapshot = {
  checkedAt: '2026-10-22T08:40:00Z',
  services: [
    { serviceId: 'CONTENT-SERVICE', status: 'UP', instances: [
      { instanceId: 'content-1', uri: 'http://content:8082', status: 'UP', responseMs: 34 },
      { instanceId: 'content-2', uri: 'http://content:8083', status: 'UP', responseMs: 12 },
    ] },
    { serviceId: 'ACCESS-SERVICE', status: 'DOWN', instances: [] },
  ],
}

describe('ServicesPage', () => {
  beforeEach(() => {
    deadLetters.listDeadLetters.mockResolvedValue([])
    vi.clearAllMocks()
    vi.stubGlobal('confirm', vi.fn())
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
  })
  afterEach(() => vi.useRealTimers())

  it('shows service status, instance counts, fastest response, and URIs', async () => {
    fetchServiceSnapshot.mockResolvedValue(snapshot)
    render(<ServicesPage />)
    expect(await screen.findByRole('row', { name: /Content UP 2 12 ms/ })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Access DOWN 0/ })).toBeInTheDocument()
    expect(screen.getByText('http://content:8082')).toBeInTheDocument()
    expect(screen.getByText('Kiểm tra lúc 15:40:00')).toBeInTheDocument()
  })

  it('refreshes every 30 seconds while visible and stops after unmount', async () => {
    vi.useFakeTimers()
    fetchServiceSnapshot.mockResolvedValue(snapshot)
    const { unmount } = render(<ServicesPage />)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(fetchServiceSnapshot).toHaveBeenCalledTimes(1)
    await act(async () => { vi.advanceTimersByTime(30_000); await Promise.resolve() })
    expect(fetchServiceSnapshot).toHaveBeenCalledTimes(2)
    unmount()
    await act(async () => { vi.advanceTimersByTime(60_000); await Promise.resolve() })
    expect(fetchServiceSnapshot).toHaveBeenCalledTimes(2)
  })

  it('keeps the last successful service table visible when refresh fails', async () => {
    fetchServiceSnapshot.mockResolvedValueOnce(snapshot).mockRejectedValueOnce(new Error('Gateway unavailable'))
    render(<ServicesPage />)
    expect(await screen.findByText('Content')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Gateway unavailable')
    expect(screen.getByText('Content')).toBeInTheDocument()
    expect(screen.getByText('UP')).toBeInTheDocument()
  })

  it('does not poll while the tab is hidden', async () => {
    vi.useFakeTimers()
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    fetchServiceSnapshot.mockResolvedValue(snapshot)
    render(<ServicesPage />)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    await act(async () => { vi.advanceTimersByTime(60_000); await Promise.resolve() })
    expect(fetchServiceSnapshot).toHaveBeenCalledTimes(1)
  })

  it('replays a failed queue only after the question is answered', async () => {
    fetchServiceSnapshot.mockResolvedValue(snapshot)
    deadLetters.listDeadLetters.mockImplementation((service: { key: string }) => Promise.resolve(service.key === 'access'
      ? [{ deadLetterQueue: 'access.points-grant.dlq', queue: 'access.points-grant', messages: 3 }]
      : []))
    deadLetters.replayDeadLetters.mockResolvedValue({ deadLetterQueue: 'access.points-grant.dlq', moved: 3, remaining: 0 })
    render(<ServicesPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Chạy lại access.points-grant.dlq' }))
    await answerConfirm(false)
    expect(deadLetters.replayDeadLetters).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Chạy lại access.points-grant.dlq' }))
    await answerConfirm(true)

    await waitFor(() => expect(deadLetters.replayDeadLetters).toHaveBeenCalledWith(expect.objectContaining({ key: 'access' }), 'access.points-grant.dlq'))
    expect(await screen.findByText('3 tin đã gửi lại, còn 0 tin.')).toBeInTheDocument()
  })

  it('shows why the messages of a queue are parked', async () => {
    fetchServiceSnapshot.mockResolvedValue(snapshot)
    deadLetters.listDeadLetters.mockImplementation((service: { key: string }) => Promise.resolve(service.key === 'assessment'
      ? [{ deadLetterQueue: 'assessment.user-deleted.v1.dlq', queue: 'assessment.user-deleted.v1', messages: 1 }]
      : []))
    deadLetters.peekDeadLetters.mockResolvedValue([
      { messageId: 'event-1', type: null, routingKey: 'user.deleted.v1', attempts: 5, lastFailedAt: null, failure: 'contract violation' },
    ])
    render(<ServicesPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Xem tin lỗi assessment.user-deleted.v1.dlq' }))

    expect(await screen.findByText('Mã tin: event-1')).toBeInTheDocument()
    expect(screen.getByText(/contract violation. Bị từ chối 5 lần/)).toBeInTheDocument()
  })
})
