import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NotificationPreferencesPage } from './NotificationPreferencesPage'

const { api } = vi.hoisted(() => ({ api: {
  notificationPreferences: vi.fn(),
  updateNotificationPreference: vi.fn(),
  mailPreferences: vi.fn(() => Promise.resolve({ learning: true })),
  updateMailPreferences: vi.fn((learning: boolean) => Promise.resolve({ learning })),
} }))
vi.mock('../api/communityApi', () => ({ communityApi: api }))
const session = vi.hoisted(() => ({ roles: ['CUSTOMER'] as string[] }))
vi.mock('@/features/auth/authSession', () => ({ useAuthSession: () => session }))

const defaults = [
  { eventType: 'community.post-commented.v1', enabled: true },
  { eventType: 'community.comment-replied.v1', enabled: true },
  { eventType: 'community.comment-mentioned.v1', enabled: true },
  { eventType: 'community.post-reacted.v1', enabled: true },
  { eventType: 'community.user-followed.v1', enabled: true },
]

describe('NotificationPreferencesPage', () => {
  afterEach(() => vi.unstubAllGlobals())

  beforeEach(() => {
    vi.clearAllMocks()
    session.roles = ['CUSTOMER']
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
    api.notificationPreferences.mockResolvedValue(defaults)
    api.updateNotificationPreference.mockResolvedValue({ eventType: defaults[0].eventType, enabled: false })
  })

  it('renders preferences from the settings URL and saves an individual switch', async () => {
    render(<MemoryRouter initialEntries={['/notifications/preferences']}><Routes>
      <Route path="/notifications/preferences" element={<NotificationPreferencesPage />} />
    </Routes></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Tùy chọn thông báo' })).toBeInTheDocument()
    // Two community switches plus the learning-email switch.
    expect(screen.getAllByRole('switch')).toHaveLength(3)
    const reactions = screen.getByRole('switch', { name: 'Cảm xúc với thẻ thành tích' })
    expect(reactions).toBeChecked()
    fireEvent.click(reactions)
    await waitFor(() => expect(api.updateNotificationPreference).toHaveBeenCalledWith('community.post-reacted.v1', false))
    expect(reactions).not.toBeChecked()
    expect(screen.getByRole('heading', { name: 'Học viên' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Giám khảo' })).not.toBeInTheDocument()
  })

  it('groups examiner notification preferences separately while keeping one learning mail switch', async () => {
    session.roles = ['EXAMINER']
    api.notificationPreferences.mockResolvedValue([
      ...defaults,
      { eventType: 'assessment.grading-requested.v1', enabled: true },
      { eventType: 'assessment.grading-due-soon.v1', enabled: true },
      { eventType: 'assessment.grading-overdue.v1', enabled: true },
      { eventType: 'assessment.grading-completed.v1', enabled: true },
      { eventType: 'access.subscription-granted.v1', enabled: true },
      { eventType: 'access.subscription-expiry-notice.v1', enabled: true },
      { eventType: 'assessment.result-ready.v1', enabled: true },
      { eventType: 'library.vocabulary-review-due.v1', enabled: true },
    ])
    render(<MemoryRouter initialEntries={['/notifications/preferences']}><Routes>
      <Route path="/notifications/preferences" element={<NotificationPreferencesPage />} />
    </Routes></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: 'Giám khảo' })).toBeInTheDocument()
    expect(screen.getAllByRole('switch')).toHaveLength(11)
    expect(screen.getAllByRole('switch', { name: /email học tập/i })).toHaveLength(1)
    expect(screen.getByRole('switch', { name: 'Từ vựng đến hạn ôn' })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Premium sắp hết hạn' })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Đã có kết quả bài thi' })).toBeInTheDocument()
  })

  it('hides the grading-queue reminders from a learner and leaves them out of the count', async () => {
    api.notificationPreferences.mockResolvedValue([
      ...defaults,
      { eventType: 'assessment.grading-requested.v1', enabled: true },
      { eventType: 'assessment.grading-due-soon.v1', enabled: false },
    ])
    render(<MemoryRouter initialEntries={['/notifications/preferences']}><Routes>
      <Route path="/notifications/preferences" element={<NotificationPreferencesPage />} />
    </Routes></MemoryRouter>)

    expect(await screen.findByRole('switch', { name: 'Cảm xúc với thẻ thành tích' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Giám khảo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Bài viết cần chấm' })).not.toBeInTheDocument()
    expect(screen.getByText('2/2 đang bật')).toBeInTheDocument()
  })

  it('never shows the retired comment switches, even when an older server still lists them', async () => {
    api.notificationPreferences.mockResolvedValue([
      { eventType: 'community.post-commented.v1', enabled: true },
      { eventType: 'community.comment-replied.v1', enabled: true },
      { eventType: 'community.comment-mentioned.v1', enabled: true },
      ...defaults,
    ])
    render(<MemoryRouter initialEntries={['/notifications/preferences']}><Routes>
      <Route path="/notifications/preferences" element={<NotificationPreferencesPage />} />
    </Routes></MemoryRouter>)

    expect(await screen.findByRole('switch', { name: 'Cảm xúc với thẻ thành tích' })).toBeInTheDocument()
    expect(screen.queryByText(/bình luận/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Khác' })).not.toBeInTheDocument()
    expect(screen.getByText('2/2 đang bật')).toBeInTheDocument()
  })

  it('lists the answer to a report of an AI result with the learner notices, under its own name, and saves its switch', async () => {
    api.notificationPreferences.mockResolvedValue([...defaults, { eventType: 'AI_RESULT_REPORT_RESOLVED', enabled: true }])
    api.updateNotificationPreference.mockResolvedValue({ eventType: 'AI_RESULT_REPORT_RESOLVED', enabled: false })
    render(<MemoryRouter initialEntries={['/notifications/preferences']}><Routes>
      <Route path="/notifications/preferences" element={<NotificationPreferencesPage />} />
    </Routes></MemoryRouter>)

    const answer = await screen.findByRole('switch', { name: 'Phản hồi báo cáo kết quả AI' })
    expect(answer).toBeChecked()
    // It sits in the learner group: no group of its own and none called "Khác".
    expect(screen.getByRole('heading', { name: 'Học viên' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Khác' })).not.toBeInTheDocument()
    expect(screen.getByText('Khi giám khảo trả lời báo cáo kết quả AI bạn đã gửi.')).toBeInTheDocument()
    // Two community switches, the answer, and the learning-email switch.
    expect(screen.getAllByRole('switch')).toHaveLength(4)

    fireEvent.click(answer)
    await waitFor(() => expect(api.updateNotificationPreference).toHaveBeenCalledWith('AI_RESULT_REPORT_RESOLVED', false))
    expect(answer).not.toBeChecked()
  })
})
