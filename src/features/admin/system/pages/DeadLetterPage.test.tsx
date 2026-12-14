import { render, screen, waitFor, within } from '@/test/render'
import { answerConfirm } from '@/test/confirm'
import { cursorPage } from '@/test/cursor-fixtures'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DeadLetterPage } from './DeadLetterPage'

const deadLetters = vi.hoisted(() => ({ searchDeadLetterQueues: vi.fn(), replayDeadLetters: vi.fn(), peekDeadLetters: vi.fn() }))
vi.mock('../api/deadLetterApi', async (original) => ({ ...(await original<typeof import('../api/deadLetterApi')>()), ...deadLetters }))

const queues = [
  { id: 'a1', service: 'access', serviceName: 'Access', scope: 'Gói, điểm', deadLetterQueue: 'access.points-grant.dlq', queue: 'access.points-grant', messages: 3 },
  { id: 'a2', service: 'access', serviceName: 'Access', scope: 'Gói, điểm', deadLetterQueue: 'access.user-deleted.v1.dlq', queue: 'access.user-deleted.v1', messages: 0 },
  { id: 'c1', service: 'content', serviceName: 'Content', scope: 'Xóa tài khoản', deadLetterQueue: 'content.user-deleted.v1.dlq', queue: 'content.user-deleted.v1', messages: 1 },
]

/** What the search endpoint answers: it filters by service and by whether empty queues are wanted, the fullest first. */
function answer(unavailableServices: Record<string, string> = {}) {
  return (_keyword: string, service: string, includeEmpty: boolean) => {
    const rows = queues.filter((row) => (!service || row.service === service) && (includeEmpty || row.messages > 0))
      .sort((left, right) => right.messages - left.messages)
    return Promise.resolve({
      ...cursorPage(rows),
      checkedAt: '2026-12-11T10:00:00Z',
      partial: Object.keys(unavailableServices).length > 0,
      unavailableServices,
      messageCounts: { access: 3, content: 1, learning: Object.keys(unavailableServices).length ? null : 0 },
    })
  }
}

function renderPage() {
  return render(<MemoryRouter><DeadLetterPage /></MemoryRouter>)
}

async function choose(queue: string, action: string) {
  await userEvent.click(await screen.findByRole('button', { name: `Hành động của ${queue}` }))
  await userEvent.click(await screen.findByRole('menuitem', { name: action }))
}

describe('DeadLetterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    deadLetters.searchDeadLetterQueues.mockImplementation(answer())
  })

  it('lists the waiting queues in one table, the fullest first', async () => {
    renderPage()

    const table = await screen.findByRole('table', { name: 'Hàng đợi lỗi' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('access.points-grant.dlq')
    expect(rows[1]).toHaveTextContent('content.user-deleted.v1.dlq')
    expect(screen.getByText(/^Kiểm tra lúc /)).toBeInTheDocument()
    expect(screen.getByText('Đang hiện 2 / 2 hàng đợi')).toBeInTheDocument()
    expect(deadLetters.searchDeadLetterQueues).toHaveBeenCalledWith('', '', false, 'MESSAGES_DESC', null, expect.any(AbortSignal))
  })

  it('lists the empty queues too, and narrows the table to one service', async () => {
    renderPage()
    await screen.findByRole('table', { name: 'Hàng đợi lỗi' })

    await userEvent.click(screen.getByRole('button', { name: 'Tất cả hàng đợi' }))
    expect(await screen.findByText('access.user-deleted.v1.dlq')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hành động của access.user-deleted.v1.dlq' })).not.toBeInTheDocument()

    await userEvent.click(within(screen.getByRole('group', { name: 'Lọc theo dịch vụ' })).getByRole('button', { name: /^Content/ }))
    expect(await screen.findByText('content.user-deleted.v1.dlq')).toBeInTheDocument()
    expect(screen.queryByText('access.points-grant.dlq')).not.toBeInTheDocument()
    expect(deadLetters.searchDeadLetterQueues).toHaveBeenLastCalledWith('', 'content', true, 'MESSAGES_DESC', null, expect.any(AbortSignal))
  })

  it('keeps the other queues when one service cannot be reached', async () => {
    deadLetters.searchDeadLetterQueues.mockImplementation(answer({ learning: 'Learning không phản hồi' }))
    renderPage()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('learning: Learning không phản hồi')
    expect(within(alert).getByRole('button', { name: 'Thử lại' })).toBeInTheDocument()
    expect(screen.getByText(/· Dữ liệu chưa đầy đủ/)).toBeInTheDocument()
    expect(screen.getByText('access.points-grant.dlq')).toBeInTheDocument()
  })

  it('replays a queue only after the question is answered, then reads the counts again', async () => {
    deadLetters.replayDeadLetters.mockResolvedValue({ deadLetterQueue: 'access.points-grant.dlq', moved: 3, remaining: 0 })
    renderPage()

    await choose('access.points-grant.dlq', 'Chạy lại')
    await answerConfirm(false)
    expect(deadLetters.replayDeadLetters).not.toHaveBeenCalled()

    const loads = deadLetters.searchDeadLetterQueues.mock.calls.length
    await choose('access.points-grant.dlq', 'Chạy lại')
    await answerConfirm(true)

    await waitFor(() => expect(deadLetters.replayDeadLetters).toHaveBeenCalledWith(expect.objectContaining({ key: 'access' }), 'access.points-grant.dlq'))
    expect(await screen.findByText('3 tin đã gửi lại, còn 0 tin.')).toBeInTheDocument()
    await waitFor(() => expect(deadLetters.searchDeadLetterQueues.mock.calls.length).toBeGreaterThan(loads))
  })

  it('shows why the messages of a queue are parked, in words', async () => {
    deadLetters.peekDeadLetters.mockResolvedValue([
      { messageId: 'event-1', type: null, routingKey: null, attempts: 0, lastFailedAt: null, failure: 'contract violation' },
      { messageId: 'event-2', type: null, routingKey: null, attempts: 5, lastFailedAt: null, failure: 'exhausted after 5 attempts: CannotCreateTransactionException' },
    ])
    renderPage()

    await choose('content.user-deleted.v1.dlq', 'Xem tin')

    const dialog = await screen.findByRole('dialog', { name: 'Tin lỗi trong content.user-deleted.v1.dlq' })
    expect(await within(dialog).findByText('event-1')).toBeInTheDocument()
    expect(within(dialog).getByText('Sai định dạng event (vi phạm hợp đồng)')).toBeInTheDocument()
    expect(within(dialog).getByText('Xử lý lỗi 5 lần liên tiếp (CannotCreateTransactionException)')).toBeInTheDocument()
    expect(deadLetters.peekDeadLetters).toHaveBeenCalledWith(expect.objectContaining({ key: 'content' }), 'content.user-deleted.v1.dlq')
  })
})
