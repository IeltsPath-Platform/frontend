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

async function choose(queue: string, action: string) {
  await userEvent.click(await screen.findByRole('button', { name: `Hành động của ${queue}` }))
  await userEvent.click(await screen.findByRole('menuitem', { name: action }))
}

describe('DeadLetterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    deadLetters.listDeadLetters.mockImplementation((service: { key: string }) => Promise.resolve(queues[service.key] ?? []))
  })

  it('lists the waiting queues in one table, the fullest first', async () => {
    render(<DeadLetterPage />)

    const table = await screen.findByRole('table', { name: 'Hàng đợi lỗi' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('access.points-grant.dlq')
    expect(rows[1]).toHaveTextContent('content.user-deleted.v1.dlq')
    expect(screen.getByText(/^4 tin lỗi · 2 hàng đợi đang có tin · 3 hàng đợi được theo dõi/)).toBeInTheDocument()
  })

  it('lists the empty queues too, and narrows the table to one service', async () => {
    render(<DeadLetterPage />)
    await screen.findByRole('table', { name: 'Hàng đợi lỗi' })

    await userEvent.click(screen.getByRole('button', { name: 'Tất cả hàng đợi' }))
    expect(screen.getByText('access.user-deleted.v1.dlq')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hành động của access.user-deleted.v1.dlq' })).not.toBeInTheDocument()

    await userEvent.click(within(screen.getByRole('group', { name: 'Lọc theo dịch vụ' })).getByRole('button', { name: /^Content/ }))
    expect(screen.getByText('content.user-deleted.v1.dlq')).toBeInTheDocument()
    expect(screen.queryByText('access.points-grant.dlq')).not.toBeInTheDocument()
  })

  it('keeps the other queues when one service cannot be reached', async () => {
    deadLetters.listDeadLetters.mockImplementation((service: { key: string }) => service.key === 'learning'
      ? Promise.reject(new Error('Learning không phản hồi'))
      : Promise.resolve(queues[service.key] ?? []))
    render(<DeadLetterPage />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Learning:')
    expect(within(alert).getByRole('button', { name: 'Thử lại' })).toBeInTheDocument()
    expect(screen.getByText('access.points-grant.dlq')).toBeInTheDocument()
  })

  it('replays a queue only after the question is answered, then reads the counts again', async () => {
    deadLetters.replayDeadLetters.mockResolvedValue({ deadLetterQueue: 'access.points-grant.dlq', moved: 3, remaining: 0 })
    render(<DeadLetterPage />)

    await choose('access.points-grant.dlq', 'Chạy lại')
    await answerConfirm(false)
    expect(deadLetters.replayDeadLetters).not.toHaveBeenCalled()

    const loads = deadLetters.listDeadLetters.mock.calls.length
    await choose('access.points-grant.dlq', 'Chạy lại')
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

    await choose('content.user-deleted.v1.dlq', 'Xem tin')

    const dialog = await screen.findByRole('dialog', { name: 'Tin lỗi trong content.user-deleted.v1.dlq' })
    expect(await within(dialog).findByText('event-1')).toBeInTheDocument()
    expect(within(dialog).getByText('Sai định dạng event (vi phạm hợp đồng)')).toBeInTheDocument()
    expect(within(dialog).getByText('Xử lý lỗi 5 lần liên tiếp (CannotCreateTransactionException)')).toBeInTheDocument()
    expect(deadLetters.peekDeadLetters).toHaveBeenCalledWith(expect.objectContaining({ key: 'content' }), 'content.user-deleted.v1.dlq')
  })
})
