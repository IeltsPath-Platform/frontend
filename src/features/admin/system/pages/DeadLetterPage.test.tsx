import { render, screen, waitFor, within } from '@/test/render'
import { answerConfirm } from '@/test/confirm'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DeadLetterPage } from './DeadLetterPage'

const deadLetters = vi.hoisted(() => ({ listDeadLetters: vi.fn(), replayDeadLetters: vi.fn(), peekDeadLetters: vi.fn() }))
vi.mock('../api/deadLetterApi', async (original) => ({ ...(await original<typeof import('../api/deadLetterApi')>()), ...deadLetters }))

const queues: Record<string, Array<{ deadLetterQueue: string; queue: string; messages: number }>> = {
  access: [
    { deadLetterQueue: 'access.points-grant.dlq', queue: 'access.points-grant', messages: 3 },
    { deadLetterQueue: 'access.user-deleted.v1.dlq', queue: 'access.user-deleted.v1', messages: 0 },
  ],
  content: [{ deadLetterQueue: 'content.user-deleted.v1.dlq', queue: 'content.user-deleted.v1', messages: 1 }],
}

describe('DeadLetterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    deadLetters.listDeadLetters.mockImplementation((service: { key: string }) => Promise.resolve(queues[service.key] ?? []))
  })

  it('puts each service in a column with the messages waiting in it', async () => {
    render(<DeadLetterPage />)

    const access = await screen.findByRole('region', { name: 'Access' })
    expect(within(access).getByLabelText('3 tin lỗi')).toBeInTheDocument()
    expect(within(access).getByText('points-grant')).toBeInTheDocument()
    expect(within(access).queryByText('user-deleted.v1')).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Game' })).getByText('Không có tin lỗi trong 0 hàng đợi.')).toBeInTheDocument()
    expect(screen.getByText(/^4 tin lỗi · 2 hàng đợi đang có tin · 3 hàng đợi được theo dõi/)).toBeInTheDocument()
  })

  it('lists the empty queues too when asked for all of them', async () => {
    render(<DeadLetterPage />)
    await screen.findByRole('region', { name: 'Access' })

    await userEvent.click(screen.getByRole('button', { name: 'Tất cả hàng đợi' }))

    const access = screen.getByRole('region', { name: 'Access' })
    expect(within(access).getByText('user-deleted.v1')).toBeInTheDocument()
    expect(within(access).queryByRole('button', { name: 'Chạy lại access.user-deleted.v1.dlq' })).not.toBeInTheDocument()
  })

  it('keeps the other columns when one service cannot be reached', async () => {
    deadLetters.listDeadLetters.mockImplementation((service: { key: string }) => service.key === 'learning'
      ? Promise.reject(new Error('Learning không phản hồi'))
      : Promise.resolve(queues[service.key] ?? []))
    render(<DeadLetterPage />)

    const learning = await screen.findByRole('region', { name: 'Learning' })
    expect(await within(learning).findByRole('alert')).toBeInTheDocument()
    expect(within(learning).getByRole('button', { name: 'Thử lại' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Access' })).getByText('points-grant')).toBeInTheDocument()
  })

  it('replays a queue only after the question is answered, then reads the counts again', async () => {
    deadLetters.replayDeadLetters.mockResolvedValue({ deadLetterQueue: 'access.points-grant.dlq', moved: 3, remaining: 0 })
    render(<DeadLetterPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Chạy lại access.points-grant.dlq' }))
    await answerConfirm(false)
    expect(deadLetters.replayDeadLetters).not.toHaveBeenCalled()

    const loads = deadLetters.listDeadLetters.mock.calls.length
    await userEvent.click(screen.getByRole('button', { name: 'Chạy lại access.points-grant.dlq' }))
    await answerConfirm(true)

    await waitFor(() => expect(deadLetters.replayDeadLetters).toHaveBeenCalledWith(expect.objectContaining({ key: 'access' }), 'access.points-grant.dlq'))
    expect(await screen.findByText('3 tin đã gửi lại, còn 0 tin.')).toBeInTheDocument()
    await waitFor(() => expect(deadLetters.listDeadLetters.mock.calls.length).toBeGreaterThan(loads))
  })

  it('shows why the messages of a queue are parked, in words', async () => {
    deadLetters.peekDeadLetters.mockResolvedValue([
      { messageId: 'event-1', type: null, routingKey: null, attempts: 0, lastFailedAt: null, failure: 'contract violation' },
      { messageId: 'event-2', type: null, routingKey: null, attempts: 5, lastFailedAt: null, failure: 'exhausted after 5 attempts: CannotCreateTransactionException' },
    ])
    render(<DeadLetterPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Xem tin lỗi content.user-deleted.v1.dlq' }))

    const dialog = await screen.findByRole('dialog', { name: 'Tin lỗi trong content.user-deleted.v1.dlq' })
    expect(await within(dialog).findByText('event-1')).toBeInTheDocument()
    expect(within(dialog).getByText('Sai định dạng event (vi phạm hợp đồng)')).toBeInTheDocument()
    expect(within(dialog).getByText('Xử lý lỗi 5 lần liên tiếp (CannotCreateTransactionException)')).toBeInTheDocument()
    expect(deadLetters.peekDeadLetters).toHaveBeenCalledWith(expect.objectContaining({ key: 'content' }), 'content.user-deleted.v1.dlq')
  })
})
