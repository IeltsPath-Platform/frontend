import { render, screen } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { Link, useSearchParams } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }))
vi.mock('@/features/auth/authSession', async (original) => ({
  ...await original<typeof import('@/features/auth/authSession')>(),
  useAuthSession: auth,
  hydrateAuthSession: vi.fn().mockResolvedValue(true),
}))
vi.mock('@/features/examiner/dashboard/pages/ExaminerDashboardPage', () => ({
  ExaminerDashboardPage: () => <h1>Tổng quan chấm bài</h1>,
}))
vi.mock('@/features/admin/overview/pages/OverviewPage', () => ({
  OverviewPage: () => <h1>Tổng quan nội dung</h1>,
}))
// Public learner pages fetch on mount; keep every request pending so only the routing is under test.
vi.mock('@/lib/httpClient', async (original) => ({
  ...await original<typeof import('@/lib/httpClient')>(),
  apiRequest: vi.fn(() => new Promise(() => {})),
}))
vi.mock('@/features/community/components/NotificationBell', () => ({ NotificationBell: () => null }))
vi.mock('@/components/SiteFooter', () => ({ SiteFooter: () => <footer>Chân trang học viên</footer> }))
vi.mock('@/components/OwlMascot', () => ({ OwlMascot: () => <div>Linh vật học viên</div> }))
vi.mock('@/features/overview/pages/OverviewPage', () => ({
  OverviewPage: () => {
    const [params, setParams] = useSearchParams()
    return <>
      <button onClick={() => setParams({ tab: 'detailed-stats', skill: params.get('skill') === 'WRITING' ? 'READING' : 'WRITING' })}>Đổi kỹ năng</button>
      <Link to="/missing-page">Trang khác</Link>
    </>
  },
}))

describe('staff workspace entry through the application router', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  })

  it.each([
    ['EXAMINER', '/', '/examiner', 'Tổng quan chấm bài'],
    ['EXAMINER', '/login', '/examiner', 'Tổng quan chấm bài'],
    ['EXAMINER', '/admin', '/examiner', 'Tổng quan chấm bài'],
    ['EXAMINER', '/examiner', '/examiner', 'Tổng quan chấm bài'],
    ['CONTENT_AUTHOR', '/', '/content-author', 'Tổng quan nội dung'],
    ['CONTENT_AUTHOR', '/login', '/content-author', 'Tổng quan nội dung'],
    ['CONTENT_AUTHOR', '/admin', '/content-author', 'Tổng quan nội dung'],
    ['CONTENT_AUTHOR', '/content-author', '/content-author', 'Tổng quan nội dung'],
  ])('opens the %s dashboard from %s with its own frame', (role, entry, home, heading) => {
    auth.mockReturnValue({
      isLoggedIn: true, hydrated: true, roles: [role], userName: 'Nhân viên',
      email: null, userId: null, avatarUrl: null, points: 0, tier: 'FREE',
    })
    window.history.replaceState(null, '', entry)
    render(<App />)

    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    expect(window.location.pathname).toBe(home)
    expect(screen.queryByText('Chân trang học viên')).not.toBeInTheDocument()
    expect(screen.queryByText('Linh vật học viên')).not.toBeInTheDocument()
  })

  it('does not give a staff account the learner owl on a page outside the work areas', () => {
    auth.mockReturnValue({
      isLoggedIn: true, hydrated: true, roles: ['ADMIN'], userName: 'Quản trị',
      email: null, userId: null, avatarUrl: null, points: 0, tier: 'FREE',
    })
    window.history.replaceState(null, '', '/terms')
    render(<App />)

    expect(screen.getByText('Chân trang học viên')).toBeInTheDocument()
    expect(screen.queryByText('Linh vật học viên')).not.toBeInTheDocument()
  })

  it.each([
    ['EXAMINER', '/overview', '/examiner', 'Tổng quan chấm bài'],
    ['EXAMINER', '/learn', '/examiner', 'Tổng quan chấm bài'],
    ['EXAMINER', '/practice-tests', '/examiner', 'Tổng quan chấm bài'],
    ['EXAMINER', '/submission-history', '/examiner', 'Tổng quan chấm bài'],
    ['EXAMINER', '/community/blocked', '/examiner', 'Tổng quan chấm bài'],
    ['EXAMINER', '/community/posts/abc', '/examiner', 'Tổng quan chấm bài'],
    ['EXAMINER', '/community/users/abc', '/examiner', 'Tổng quan chấm bài'],
    ['CONTENT_AUTHOR', '/overview', '/content-author', 'Tổng quan nội dung'],
    ['CONTENT_AUTHOR', '/flashcards/study', '/content-author', 'Tổng quan nội dung'],
  ])('sends %s away from the learner page %s to its own workspace', (role, entry, home, heading) => {
    auth.mockReturnValue({
      isLoggedIn: true, hydrated: true, roles: [role], userName: 'Nhân viên',
      email: null, userId: null, avatarUrl: null, points: 0, tier: 'FREE',
    })
    window.history.replaceState(null, '', entry)
    render(<App />)

    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    expect(window.location.pathname).toBe(home)
  })

  it.each([
    ['EXAMINER', '/home', '/examiner'],
    ['EXAMINER', '/vocabulary', '/examiner'],
    ['EXAMINER', '/vocabulary/word-1', '/examiner'],
    ['EXAMINER', '/vocabulary/sets/set-1', '/examiner'],
    ['EXAMINER', '/vocabulary/notebook', '/examiner'],
    ['EXAMINER', '/mentors', '/examiner'],
    ['EXAMINER', '/mentors/lan-phuong', '/examiner'],
    ['EXAMINER', '/classes/ABC/join', '/examiner'],
    ['EXAMINER', '/account/delete', '/examiner'],
    ['CONTENT_AUTHOR', '/home', '/content-author'],
    ['CONTENT_AUTHOR', '/vocabulary', '/content-author'],
    ['CONTENT_AUTHOR', '/mentors', '/content-author'],
    ['ADMIN', '/home', '/admin/system'],
    ['ADMIN', '/vocabulary', '/admin/system'],
    ['ADMIN', '/mentors/lan-phuong', '/admin/system'],
    ['ADMIN', '/overview', '/admin/system'],
    ['ADMIN', '/learn', '/admin/system'],
    ['ADMIN', '/community', '/admin/system'],
    ['ADMIN', '/games', '/admin/system'],
    ['SALES_STAFF', '/home', '/point-management/sale/issue'],
    ['STAFF_MANAGER', '/vocabulary', '/point-management/sale-manager/overview'],
  ])('sends %s away from the public learner page %s to its own workspace', (role, entry, home) => {
    auth.mockReturnValue({
      isLoggedIn: true, hydrated: true, roles: [role], userName: 'Nhân viên',
      email: null, userId: null, avatarUrl: null, points: 0, tier: 'FREE',
    })
    window.history.replaceState(null, '', entry)
    render(<App />)

    expect(window.location.pathname).toBe(home)
  })

  it.each(['/home', '/vocabulary', '/mentors', '/classes/ABC/join'])('lets a guest open %s', (entry) => {
    auth.mockReturnValue({ isLoggedIn: false, hydrated: true, roles: [] })
    window.history.replaceState(null, '', entry)
    render(<App />)

    expect(window.location.pathname).toBe(entry)
  })

  it('keeps a learner on the learner pages', () => {
    auth.mockReturnValue({ isLoggedIn: true, hydrated: true, roles: ['CUSTOMER'] })
    window.history.replaceState(null, '', '/overview')
    render(<App />)

    expect(screen.getByRole('button', { name: 'Đổi kỹ năng' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/overview')
  })
  it('does not grant a content author access to the examiner workspace', () => {
    auth.mockReturnValue({ isLoggedIn: true, hydrated: true, roles: ['CONTENT_AUTHOR'] })
    window.history.replaceState(null, '', '/examiner')
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Tổng quan chấm bài' })).not.toBeInTheDocument()
  })

  it('keeps the scroll position for the first and subsequent skill filters but resets it for another page', async () => {
    const user = userEvent.setup()
    auth.mockReturnValue({ isLoggedIn: true, hydrated: true, roles: [], userName: 'Học viên', email: null, userId: null, avatarUrl: null, points: 0, tier: 'FREE' })
    window.history.replaceState(null, '', '/overview?tab=detailed-stats')
    render(<App />)
    vi.mocked(window.scrollTo).mockClear()
    await user.click(screen.getByRole('button', { name: 'Đổi kỹ năng' }))
    expect(window.location.search).toContain('skill=WRITING')
    expect(window.scrollTo).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Đổi kỹ năng' }))
    expect(window.location.search).toContain('skill=READING')
    expect(window.scrollTo).not.toHaveBeenCalled()
    await user.click(screen.getByRole('link', { name: 'Trang khác' }))
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' })
  })
})
