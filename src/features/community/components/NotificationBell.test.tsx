import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NotificationBell, TOAST_MS } from './NotificationBell'

const state = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
vi.mock('../hooks/useCommunityNotifications', () => ({ useCommunityNotifications: () => state.current }))

const examinerNotice = { id: '60000000-0000-4000-8000-000000000001', eventType: 'assessment.grading-requested.v1', actorId: '60000000-0000-4000-8000-000000000002', gradingJobId: '60000000-0000-4000-8000-000000000003' }

describe('NotificationBell pop-up', () => {
  const dismissFresh = vi.fn()
  const markRead = vi.fn().mockResolvedValue(undefined)

  function show(fresh: unknown) {
    state.current = { items: [], unread: 1, error: '', announcement: 'Bạn có thông báo mới.', fresh, dismissFresh, markRead, markAll: vi.fn() }
    return render(<MemoryRouter><NotificationBell enabled /></MemoryRouter>)
  }

  beforeEach(() => { vi.useFakeTimers(); dismissFresh.mockClear(); markRead.mockClear() })
  afterEach(() => { vi.useRealTimers() })

  it('tells the examiner at once, under the bell, that a learner chose them, and leads to the queue', () => {
    show(examinerNotice)

    const toast = screen.getByTestId('notification-toast')
    expect(toast).toHaveTextContent('Có bài mới chờ bạn chấm')
    expect(screen.getByRole('link', { name: /Có bài mới chờ bạn chấm/ })).toHaveAttribute('href', '/examiner/grading/job/60000000-0000-4000-8000-000000000003')
  })

  it('shows nothing when no notification just arrived', () => {
    show(null)
    expect(screen.queryByTestId('notification-toast')).not.toBeInTheDocument()
  })

  it('goes away by itself after a few seconds, and when it is closed', () => {
    show(examinerNotice)

    act(() => { vi.advanceTimersByTime(TOAST_MS) })
    expect(dismissFresh).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo mới' }))
    expect(dismissFresh).toHaveBeenCalledTimes(2)
  })

  it('marks the notification read when it is opened', () => {
    show(examinerNotice)

    fireEvent.click(screen.getByRole('link', { name: /Có bài mới chờ bạn chấm/ }))

    expect(markRead).toHaveBeenCalledWith(examinerNotice.id)
    expect(dismissFresh).toHaveBeenCalled()
  })

  it('hides the pop-up once the list is opened, since the list shows the same notice', () => {
    show(examinerNotice)

    fireEvent.click(screen.getByRole('button', { name: /Thông báo, 1 chưa đọc/ }))

    expect(screen.queryByTestId('notification-toast')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Thông báo' })).toBeInTheDocument()
  })

  it('offers a load-more action when another page is available', () => {
    state.current = { items: [], unread: 0, error: '', announcement: '', fresh: null, dismissFresh, markRead,
      markAll: vi.fn(), hasMore: true, loadingMore: false, loadMore: vi.fn() }
    render(<MemoryRouter><NotificationBell enabled /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /Thông báo/ }))
    expect(screen.getByRole('button', { name: 'Xem thêm' })).toBeInTheDocument()
  })

  it('deletes one notification or all read ones from the list', () => {
    const removeOne = vi.fn().mockResolvedValue(undefined)
    const removeRead = vi.fn().mockResolvedValue(undefined)
    const readNotice = { ...examinerNotice, id: '60000000-0000-4000-8000-000000000004', readAt: '2026-11-01T10:00:00Z', createdAt: '2026-11-01T09:00:00Z' }
    state.current = { items: [examinerNotice, readNotice], unread: 1, error: '', announcement: '', fresh: null, dismissFresh, markRead,
      markAll: vi.fn(), removeOne, removeRead, hasMore: false, loadingMore: false, loadMore: vi.fn() }
    render(<MemoryRouter><NotificationBell enabled /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /Thông báo/ }))

    fireEvent.click(screen.getAllByRole('button', { name: 'Xóa thông báo' })[0])
    expect(removeOne).toHaveBeenCalledWith(examinerNotice.id)

    fireEvent.click(screen.getByRole('button', { name: /Xóa đã đọc/ }))
    expect(removeRead).toHaveBeenCalledTimes(1)
  })

  describe('when an examiner answers a report of an AI result', () => {
    const answer = {
      id: '60000000-0000-4000-8000-000000000010', eventType: 'AI_RESULT_REPORT_RESOLVED', actorId: '60000000-0000-4000-8000-000000000002',
      postId: null, commentId: null, gradingJobId: null, createdAt: '2026-12-02T03:00:00Z', readAt: null,
      title: 'Giám khảo đã phản hồi báo cáo kết quả AI', body: 'AI chấm sai điểm, đã hoàn 3 point.',
      data: { subjectType: 'WRITING_SUBMISSION', subjectId: '60000000-0000-4000-8000-000000000011' },
    }
    const TEXT = 'Giám khảo đã phản hồi báo cáo kết quả AI. AI chấm sai điểm, đã hoàn 3 point.'
    const RESULT = '/practice/writing/submissions/60000000-0000-4000-8000-000000000011/result'

    it('tells the learner at once, under the bell, with the notification own words, and opens the result', () => {
      show(answer)

      const toast = screen.getByTestId('notification-toast')
      expect(toast).toHaveTextContent(TEXT)
      const link = screen.getByRole('link', { name: new RegExp(TEXT) })
      expect(link).toHaveAttribute('href', RESULT)

      fireEvent.click(link)
      expect(markRead).toHaveBeenCalledWith(answer.id)
    })

    it('lists it with the same words and a link to the result, and to the list of reports when the result is not known', () => {
      const unknown = { ...answer, id: '60000000-0000-4000-8000-000000000012', data: null, createdAt: '2026-12-02T02:00:00Z' }
      state.current = { items: [answer, unknown], unread: 2, error: '', announcement: '', fresh: null, dismissFresh, markRead,
        markAll: vi.fn(), removeOne: vi.fn(), removeRead: vi.fn(), hasMore: false, loadingMore: false, loadMore: vi.fn() }
      render(<MemoryRouter><NotificationBell enabled /></MemoryRouter>)
      fireEvent.click(screen.getByRole('button', { name: /Thông báo/ }))

      const links = screen.getAllByRole('link', { name: new RegExp(TEXT) })
      expect(links).toHaveLength(2)
      expect(links[0]).toHaveAttribute('href', RESULT)
      expect(links[1]).toHaveAttribute('href', '/submission-history?tab=ai-reports')

      fireEvent.click(links[0])
      expect(markRead).toHaveBeenCalledWith(answer.id)
    })
  })

  it('shows nothing at all for someone who does not get notifications', () => {
    state.current = { items: [], unread: 0, error: '', announcement: '', fresh: null, dismissFresh, markRead, markAll: vi.fn() }
    const { container } = render(<MemoryRouter><NotificationBell enabled={false} /></MemoryRouter>)
    expect(container).toBeEmptyDOMElement()
  })
})
