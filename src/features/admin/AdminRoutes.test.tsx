import { fireEvent, render, screen, within } from '@/test/render'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminRoutes } from './AdminRoutes'

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }))
vi.mock('@/features/auth/authSession', () => ({ useAuthSession: auth, logoutSession: vi.fn() }))
vi.mock('./overview/pages/OverviewPage', () => ({ OverviewPage: () => <h1>Tổng quan nội dung</h1> }))
vi.mock('./knowledge-graph/pages/KnowledgeGraphPage', () => ({ KnowledgeGraphPage: () => <h1>Cây tri thức</h1> }))
vi.mock('./packages/api/packageApi', async (original) => ({ ...await original<typeof import('./packages/api/packageApi')>(), listPackages: vi.fn().mockResolvedValue({ content: [], page: 0, size: 25, totalElements: 0, totalPages: 0 }) }))
vi.mock('./ai-drafts/api/aiDraftApi', async (original) => ({ ...await original<typeof import('./ai-drafts/api/aiDraftApi')>(), fetchAiDrafts: vi.fn().mockResolvedValue([]) }))
vi.mock('./courses/api/courseApi', async (original) => ({ ...await original<typeof import('./courses/api/courseApi')>(), fetchCourses: vi.fn().mockResolvedValue([]) }))
vi.mock('./code-settings/pages/CodeSettingsPage', () => ({ CodeSettingsPage: () => <h1>Thiết lập chung các tham số</h1> }))
vi.mock('./lessons/api/lessonApi', async (original) => ({ ...await original<typeof import('./lessons/api/lessonApi')>(), fetchTopics: vi.fn().mockResolvedValue([]) }))

vi.mock('@/features/community/components/NotificationBell', () => ({
  NotificationBell: ({ enabled }: { enabled: boolean }) => (enabled ? <button aria-label="Thông báo" type="button" /> : null),
}))
vi.mock('@/features/examiner/dashboard/api/examinerDashboardApi', () => ({
  getExaminerSummary: vi.fn().mockResolvedValue({ queued: 0, processing: 0, dueSoon: 0, overdue: 0, completedToday: 0, completedThisWeek: 0, receivedToday: 0, dailyLimit: 10 }),
  getMyExaminerProfile: vi.fn().mockResolvedValue({ id: '20000000-0000-4000-8000-000000000001', displayName: 'Lê Hiếu', avatarUrl: null, bio: null, ieltsBand: 8, certificates: [], acceptingSubmissions: true }),
  saveExaminerProfile: vi.fn(),
}))
vi.mock('@/features/examiner/grading/api/examinerGradingApi', async (original) => ({
  ...await original<typeof import('@/features/examiner/grading/api/examinerGradingApi')>(),
  listMyGradingJobs: vi.fn().mockResolvedValue({ content: [], page: 0, size: 20, totalElements: 0 }),
  listMyOpenGradingJobs: vi.fn().mockResolvedValue({ entries: [], truncated: false }),
}))

function LocationProbe() {
  const { pathname, search, hash } = useLocation()
  return <output data-testid="location">{pathname}{search}{hash}</output>
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route element={<AdminRoutes />} path="/admin/*" />
        <Route element={<AdminRoutes area="examiner" />} path="/examiner/*" />
        <Route element={<AdminRoutes area="content-author" />} path="/content-author/*" />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
}

function session(roles: string[]) {
  return { isLoggedIn: true, hydrated: true, roles, userName: 'Lê Hiếu', email: 'hieu@example.com' }
}

describe('AdminRoutes', () => {
  beforeEach(() => vi.clearAllMocks())

  it('opens the examiner dashboard directly at the examiner workspace root', () => {
    auth.mockReturnValue(session(['EXAMINER']))
    renderAt('/examiner')
    expect(screen.getByRole('heading', { name: 'Tổng quan chấm bài' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/examiner$/)
    expect(screen.getByRole('link', { name: 'Trang chủ giám khảo' })).toHaveAttribute('href', '/examiner')
    expect(screen.getByText('CHẤM BÀI')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Tổng quan chấm bài' })).toHaveAttribute('aria-current', 'page')
  })

  it.each([
    ['/admin/examiner?period=week#summary', '/examiner?period=week#summary', 'Tổng quan chấm bài'],
    ['/admin/examiner/profile?from=dashboard#bio', '/examiner/profile?from=dashboard#bio', 'Hồ sơ của tôi'],
    ['/admin/grading/speaking?tab=queued#queue', '/examiner/grading/speaking?tab=queued#queue', 'Chấm Speaking'],
  ])('forwards the examiner legacy URL %s to its matching workspace page', (legacy, canonical, heading) => {
    auth.mockReturnValue(session(['EXAMINER']))
    renderAt(legacy)
    expect(screen.getByTestId('location').textContent).toBe(canonical)
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
  })

  it('sends an examiner away from the knowledge graph, which only content authors may open', () => {
    auth.mockReturnValue(session(['EXAMINER']))
    renderAt('/examiner/knowledge-graph')
    expect(screen.getByTestId('location').textContent).toBe('/examiner')
    expect(screen.getByRole('heading', { name: 'Tổng quan chấm bài' })).toBeInTheDocument()
  })

  it.each([
    '/admin/content?filter=drafts#overview', '/content-author/content?filter=drafts#overview',
    '/admin/content/?filter=drafts#overview', '/content-author/content/?filter=drafts#overview',
  ])('forwards the author overview URL %s without losing its query or fragment', (legacy) => {
    auth.mockReturnValue(session(['CONTENT_AUTHOR']))
    renderAt(legacy)
    expect(screen.getByTestId('location').textContent).toBe('/content-author?filter=drafts#overview')
    expect(screen.getByRole('heading', { name: 'Tổng quan nội dung' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Tổng quan nội dung' })).toHaveAttribute('aria-current', 'page')
  })

  it.each([
    ['EXAMINER', '/examiner/not-a-page', '/examiner', 'Tổng quan chấm bài'],
    ['CONTENT_AUTHOR', '/content-author/not-a-page', '/content-author', 'Tổng quan nội dung'],
  ])('returns %s to a visible dashboard for an unknown workspace route', (role, path, home, heading) => {
    auth.mockReturnValue(session([role]))
    renderAt(path)
    expect(screen.getByTestId('location').textContent).toBe(home)
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
  })

  it.each([
    ['/examiner', 'Tổng quan chấm bài', 'Tổng quan nội dung', 'Người dùng'],
    ['/content-author', 'Tổng quan nội dung', 'Tổng quan chấm bài', 'Người dùng'],
    ['/admin/system', 'Người dùng', 'Tổng quan chấm bài', 'Tổng quan nội dung'],
  ])('keeps a staff member with multiple roles in the current workspace menu at %s', (path, included, excluded, otherExcluded) => {
    auth.mockReturnValue(session(['ADMIN', 'CONTENT_AUTHOR', 'EXAMINER']))
    renderAt(path)
    const menu = screen.getByRole('navigation', { name: 'Menu quản trị' })
    expect(menu).toHaveTextContent(included)
    expect(menu).not.toHaveTextContent(excluded)
    expect(menu).not.toHaveTextContent(otherExcluded)
  })

  it('redirects administrators to the system overview and shows only system links', () => {
    auth.mockReturnValue(session(['ADMIN']))
    renderAt('/admin')

    const menu = screen.getByRole('navigation', { name: 'Menu quản trị' })
    expect(menu).toHaveTextContent('Tổng quan hệ thống')
    expect(menu).toHaveTextContent('Người dùng')
    expect(menu).toHaveTextContent('Dịch vụ')
    expect(menu).toHaveTextContent('Thống kê học viên')
    expect(menu).not.toHaveTextContent('Bài học')
    expect(screen.getByRole('heading', { name: 'Tổng quan hệ thống' })).toBeInTheDocument()
    expect(screen.getByText('QUẢN TRỊ')).toBeInTheDocument()
  })

  it('redirects content authors to their content overview and shows only content links', () => {
    auth.mockReturnValue(session(['CONTENT_AUTHOR']))
    renderAt('/admin')

    const menu = screen.getByRole('navigation', { name: 'Menu quản trị' })
    expect(menu).toHaveTextContent('Tổng quan nội dung')
    expect(menu).toHaveTextContent('Cây tri thức')
    expect(menu).toHaveTextContent('Khóa học & chủ đề')
    expect(menu).not.toHaveTextContent('Bài học')
    expect(menu).toHaveTextContent('Ngân hàng câu hỏi')
    expect(menu).not.toHaveTextContent('Người dùng')
    expect(screen.getByRole('heading', { name: 'Tổng quan nội dung' })).toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/content-author')
    expect(screen.getByRole('link', { name: 'Trang chủ biên soạn nội dung' })).toHaveAttribute('href', '/content-author')
    expect(screen.getByText('BIÊN SOẠN')).toBeInTheDocument()
  })

  it('redirects examiners to their dashboard and shows the grading screens in the menu, without the knowledge graph', () => {
    auth.mockReturnValue(session(['EXAMINER']))
    renderAt('/admin')

    const menu = screen.getByRole('navigation', { name: 'Menu quản trị' })
    expect(menu).toHaveTextContent('Tổng quan chấm bài')
    // The grading links are in the menu itself, not behind a group that opens on hover.
    expect(within(menu).getByRole('link', { name: 'Chấm Writing' })).toHaveAttribute('href', '/examiner/grading/writing')
    expect(within(menu).getByRole('link', { name: 'Chấm Speaking' })).toHaveAttribute('href', '/examiner/grading/speaking')
    expect(menu).toHaveTextContent('Chấm Writing')
    expect(menu).toHaveTextContent('Chấm Speaking')
    expect(menu).not.toHaveTextContent('Hồ sơ của tôi')
    expect(menu).not.toHaveTextContent('Cây tri thức')
    expect(menu).not.toHaveTextContent('Bài học')
    expect(menu).not.toHaveTextContent('Người dùng')
    expect(screen.getByRole('heading', { name: 'Tổng quan chấm bài' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/examiner')
  })

  it('gives examiners the notification bell, where they are reminded of jobs that will be late, and nobody else', () => {
    auth.mockReturnValue(session(['EXAMINER']))
    const examiner = renderAt('/admin')
    expect(screen.getByRole('button', { name: 'Thông báo' })).toBeInTheDocument()
    examiner.unmount()

    for (const role of ['ADMIN', 'CONTENT_AUTHOR']) {
      auth.mockReturnValue(session([role]))
      const other = renderAt(role === 'ADMIN' ? '/admin' : '/content-author')
      expect(screen.queryByRole('button', { name: 'Thông báo' })).not.toBeInTheDocument()
      other.unmount()
    }
  })

  it('puts "Sửa hồ sơ" in the account menu of an examiner, and in nobody else\'s', () => {
    auth.mockReturnValue(session(['EXAMINER']))
    const examiner = renderAt('/admin')
    fireEvent.click(document.querySelector('.adm-account__button') as HTMLElement)
    expect(screen.getByRole('menuitem', { name: 'Sửa hồ sơ' })).toHaveAttribute('href', '/examiner/profile')
    examiner.unmount()

    auth.mockReturnValue(session(['ADMIN']))
    renderAt('/admin')
    fireEvent.click(document.querySelector('.adm-account__button') as HTMLElement)
    expect(screen.queryByRole('menuitem', { name: 'Sửa hồ sơ' })).not.toBeInTheDocument()
  })

  it('opens the examiner profile screen for examiners only', () => {
    auth.mockReturnValue(session(['EXAMINER']))
    renderAt('/examiner/profile')
    expect(screen.getByRole('heading', { name: 'Hồ sơ của tôi' })).toBeInTheDocument()
  })

  it.each(['ADMIN', 'CONTENT_AUTHOR', 'CUSTOMER'])('does not grant %s access to the examiner dashboard or profile', (role) => {
    auth.mockReturnValue(session([role]))
    for (const url of ['/examiner', '/examiner/profile']) {
      const view = renderAt(url)
      expect(screen.queryByRole('heading', { name: /Tổng quan chấm bài|Hồ sơ của tôi/ })).not.toBeInTheDocument()
      view.unmount()
    }
  })

  it('lets an examiner choose between Writing and Speaking from the menu', () => {
    auth.mockReturnValue(session(['EXAMINER']))
    renderAt('/examiner/grading/speaking')

    expect(screen.getByRole('heading', { name: 'Chấm Speaking' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Chấm Writing' })).toHaveAttribute('href', '/examiner/grading/writing')
    expect(screen.getByRole('link', { name: 'Chấm Speaking' })).toHaveAttribute('href', '/examiner/grading/speaking')
    expect(screen.getByRole('link', { name: 'Chấm Speaking' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Tổng quan chấm bài' })).not.toHaveAttribute('aria-current')
  })

  it.each(['ADMIN', 'CONTENT_AUTHOR', 'CUSTOMER'])('does not grant %s access to the grading screens', (role) => {
    auth.mockReturnValue(session([role]))
    renderAt('/examiner/grading/writing')

    expect(screen.queryByRole('heading', { name: 'Danh sách bài chờ chấm Writing' })).not.toBeInTheDocument()
  })

  it('denies administrators access to content author routes', () => {
    auth.mockReturnValue(session(['ADMIN']))
    renderAt('/admin/lessons')

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeInTheDocument()
  })

  it('denies administrators the vocabulary catalog, which content authors keep', () => {
    auth.mockReturnValue(session(['ADMIN']))
    renderAt('/admin/vocabulary')

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeInTheDocument()
  })

  it('denies content authors access to user management', () => {
    auth.mockReturnValue(session(['CONTENT_AUTHOR']))
    renderAt('/admin/users')

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeInTheDocument()
  })

  it('explains the missing role to a learner', () => {
    auth.mockReturnValue(session(['CUSTOMER']))
    renderAt('/admin')

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Menu quản trị' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Về trang học' })).toHaveAttribute('href', '/overview')
  })

  it('opens the content author workspace directly', async () => {
    auth.mockReturnValue(session(['CONTENT_AUTHOR']))
    renderAt('/content-author')
    expect(screen.getByRole('heading', { name: 'Tổng quan nội dung' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Chương trình học' }))
    expect(screen.getByRole('link', { name: 'Khóa học & chủ đề' })).toHaveAttribute('href', '/content-author/courses')
    expect(screen.getByTestId('location').textContent).toBe('/content-author')
  })

  it('opens code settings for content authors only', () => {
    auth.mockReturnValue(session(['CONTENT_AUTHOR']))
    renderAt('/content-author/settings')
    expect(screen.getByRole('heading', { name: 'Thiết lập chung các tham số' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Thiết lập tham số' })).toHaveAttribute('href', '/content-author/settings')
    auth.mockReturnValue(session(['ADMIN']))
    renderAt('/content-author/settings')
    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeInTheDocument()
  })

  it('opens draft review for an author and lists it in the menu', async () => {
    auth.mockReturnValue(session(['CONTENT_AUTHOR']))
    renderAt('/content-author/ai-drafts')
    expect(await screen.findByRole('heading', { name: 'Duyệt câu hỏi AI' })).toBeInTheDocument()
    expect(screen.queryByText('Tính năng đang chờ triển khai')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Câu hỏi & đề' }))
    expect(await screen.findByRole('link', { name: 'Duyệt câu hỏi AI' })).toHaveAttribute('href', '/content-author/ai-drafts')
  })

  it.each(['ADMIN', 'CUSTOMER', 'EXAMINER'])('does not grant %s access to question draft routes', (role) => {
    auth.mockReturnValue(session([role]))
    renderAt('/content-author/ai-drafts')
    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeInTheDocument()
    expect(screen.queryByText('Tính năng đang chờ triển khai')).not.toBeInTheDocument()
  })

  it('does not add a legacy admin alias for question draft routes', () => {
    auth.mockReturnValue(session(['CONTENT_AUTHOR']))
    renderAt('/admin/ai-drafts')
    expect(screen.getByRole('heading', { name: 'Tổng quan nội dung' })).toBeInTheDocument()
    expect(screen.queryByText('Tính năng đang chờ triển khai')).not.toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/content-author')
  })

  it('opens the package workspace for a content author', () => {
    auth.mockReturnValue(session(['CONTENT_AUTHOR']))
    renderAt('/content-author/packages')
    expect(screen.getByRole('heading', { name: 'Đề & gói câu hỏi' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gói mới' })).toBeInTheDocument()
  })

  it('opens the address of one package as the drawer over the catalog, keeping the chosen version', () => {
    auth.mockReturnValue(session(['CONTENT_AUTHOR']))
    renderAt('/content-author/packages/10000000-0000-4000-8000-000000000001?version=20000000-0000-4000-8000-000000000002')
    expect(screen.getByRole('dialog', { name: 'Chỉnh sửa gói' })).toBeInTheDocument()
    expect(screen.getByTestId('location').textContent).toBe('/content-author/packages?version=20000000-0000-4000-8000-000000000002&package=10000000-0000-4000-8000-000000000001')
  })

  it.each(['ADMIN', 'CUSTOMER', 'EXAMINER'])('denies %s access to the package workspace', (role) => {
    auth.mockReturnValue(session([role]))
    renderAt('/content-author/packages')
    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Mở gói có sẵn' })).not.toBeInTheDocument()
  })

  it('sends an old lessons link to the course page, where the lessons now open in a panel', () => {
    auth.mockReturnValue(session(['CONTENT_AUTHOR']))
    renderAt('/admin/lessons/lesson-1?view=questions#question-2')
    expect(screen.getByRole('heading', { name: 'Khóa học & chủ đề' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/content-author\/courses$/)
  })

  it('has no lessons page of its own any more', () => {
    auth.mockReturnValue(session(['CONTENT_AUTHOR']))
    renderAt('/content-author/lessons/lesson-1')
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/content-author$|^\/content-author\/content$/)
    expect(screen.getByRole('heading', { name: 'Tổng quan nội dung' })).toBeInTheDocument()
  })

  it.each(['ADMIN', 'CUSTOMER', 'EXAMINER'])('does not grant %s access to the content author workspace', (role) => {
    auth.mockReturnValue(session([role]))
    renderAt('/content-author/courses')
    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Khóa học & chủ đề' })).not.toBeInTheDocument()
  })
})
