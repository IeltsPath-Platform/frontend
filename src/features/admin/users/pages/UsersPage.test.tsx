import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { UsersPage } from './UsersPage'
import { HttpError } from '@/lib/httpClient'
import type { User } from '../types'
import { cursorPage } from '@/test/cursor-fixtures'

const { api, auth, search } = vi.hoisted(() => ({
  api: { searchUsers: vi.fn(), getMyAccount: vi.fn(), createUser: vi.fn(), updateUserRoles: vi.fn(), updateUserStatus: vi.fn(), searchAuthEvents: vi.fn() },
  auth: vi.fn(),
  search: { query: '', setQuery: vi.fn() },
}))
vi.mock('../api/userAdminApi', () => api)
const actor = { root: true }
vi.mock('@/features/auth/authSession', () => ({ useAuthSession: auth }))
vi.mock('../../adminSearch', () => ({ useAdminSearch: () => search, useDebouncedAdminSearch: () => search.query }))

const PAGE_SIZE = 10

function fixture(id: string, email: string, role = 'CUSTOMER', status = 'ACTIVE'): User {
  return {
    id,
    email,
    fullName: email.split('@')[0],
    phoneNumber: null,
    status: status as User['status'],
    roles: [{ id: `role-${role}`, name: role as User['roles'][number]['name'] }],
    createdAt: '2026-10-01T10:00:00',
    updatedAt: '2026-10-01T10:00:00',
  }
}

function renderUsers(users: User[] = [fixture('self-id', 'admin@example.com', 'ADMIN'), fixture('user-id', 'user@example.com')]) {
  api.searchUsers.mockImplementation(({ role, status, q }: { role?: string; status?: string; q?: string }, cursor: string | null) => {
    const filtered = users.filter((user) => (!role || user.roles.some((item) => item.name === role))
      && (!status || user.status === status)
      && (!q || user.email.toLowerCase().includes(q.toLowerCase()) || user.fullName.toLowerCase().includes(q.toLowerCase())))
    const start = Number(cursor ?? 0)
    const end = start + PAGE_SIZE
    return Promise.resolve(cursorPage(filtered.slice(start, end), { size: PAGE_SIZE, hasMore: end < filtered.length, nextCursor: end < filtered.length ? String(end) : null, totalElements: filtered.length }))
  })
  auth.mockReturnValue({ userId: 'self-id', email: 'admin@example.com', roles: ['ADMIN'] })
  // The signed-in administrator is the root unless a test says otherwise: only the root changes roles.
  api.getMyAccount.mockResolvedValue({ ...fixture('self-id', 'admin@example.com'), rootAdmin: actor.root })
  return render(<MemoryRouter><UsersPage /></MemoryRouter>)
}

async function chooseAction(row: HTMLElement, email: string, action: string) {
  await userEvent.click(within(row).getByRole('button', { name: `Hành động của ${email}` }))
  await userEvent.click(await screen.findByRole('menuitem', { name: action }))
}

describe('UsersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    actor.root = true
    search.query = ''
    api.createUser.mockResolvedValue(fixture('new-user', 'new@example.com', 'CONTENT_AUTHOR'))
    api.updateUserRoles.mockResolvedValue(fixture('user-id', 'user@example.com'))
    api.updateUserStatus.mockResolvedValue(fixture('user-id', 'user@example.com'))
    api.searchAuthEvents.mockResolvedValue(cursorPage([]))
  })

  it('lists users and filters by search text, role, and status', async () => {
    search.query = 'user0@example.com'
    const users = Array.from({ length: 26 }, (_, index) => fixture(`user-${index}`, `user${index}@example.com`, index === 0 ? 'CONTENT_AUTHOR' : 'CUSTOMER', index === 0 ? 'LOCKED' : 'ACTIVE'))
    renderUsers(users)
    expect(await screen.findByText('user0@example.com')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Vai trò'), 'CONTENT_AUTHOR')
    await userEvent.selectOptions(screen.getByLabelText('Trạng thái'), 'LOCKED')
    expect(screen.getByText('user0@example.com')).toBeInTheDocument()
    expect(screen.queryByText('user1@example.com')).not.toBeInTheDocument()
    await waitFor(() => expect(api.searchUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({ role: 'CONTENT_AUTHOR', status: 'LOCKED', q: 'user0@example.com' }),
      null,
      expect.any(AbortSignal),
    ))
  })

  it('loads users a page at a time and numbers them across pages', async () => {
    renderUsers(Array.from({ length: 26 }, (_, index) => fixture(`user-${index}`, `user${index}@example.com`)))
    expect(await screen.findByText('user9@example.com')).toBeInTheDocument()
    expect(screen.queryByText('user10@example.com')).not.toBeInTheDocument()
    expect(screen.getByText('Đang hiện 10 / 26 người dùng')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tải thêm' }))
    const row = (await screen.findByText('user10@example.com')).closest('tr')!
    expect(row).toHaveTextContent(/^11/)
    expect(screen.getByText('user9@example.com')).toBeInTheDocument()
    expect(api.searchUsers).toHaveBeenLastCalledWith(expect.any(Object), '10', expect.any(AbortSignal))
    expect(screen.getByText('Đang hiện 20 / 26 người dùng')).toBeInTheDocument()
  })

  it('creates a user with the exact request body and one role at a time', async () => {
    const user = userEvent.setup()
    renderUsers([])
    await screen.findByRole('heading', { name: 'Người dùng' })
    await user.click(screen.getByRole('button', { name: 'Tài khoản mới' }))
    await user.type(screen.getByLabelText('Email'), 'author@example.com')
    await user.type(screen.getByLabelText('Họ tên'), 'Nội dung viên')
    await user.type(screen.getByLabelText(/Mật khẩu tạm thời/), 'secret123')
    const roles = screen.getByRole('group', { name: 'Vai trò' })
    await user.click(within(roles).getByLabelText('Quản trị hệ thống'))
    expect(within(roles).getByLabelText('Quản trị hệ thống')).toBeChecked()
    expect(within(roles).getByLabelText('Tác giả nội dung')).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
    await waitFor(() => expect(api.createUser).toHaveBeenCalledWith({ email: 'author@example.com', fullName: 'Nội dung viên', password: 'secret123', roles: ['ADMIN'] }))
    expect(api.searchUsers).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['ROLE_CONFLICT', 'Mỗi tài khoản chỉ được giữ đúng một vai trò.'],
    ['SELF_ACCOUNT_CHANGE', 'Bạn không thể tự khóa tài khoản đang dùng.'],
    ['LAST_ADMIN', 'Đây là tài khoản quản trị cuối cùng đang hoạt động, không thể gỡ hay khóa.'],
  ])('shows the %s rule returned by the server', async (code, message) => {
    api.createUser.mockRejectedValue(new HttpError(409, 'Conflict', { details: { code } }, code))
    renderUsers([])
    await userEvent.click(await screen.findByRole('button', { name: 'Tài khoản mới' }))
    await userEvent.type(screen.getByLabelText('Email'), 'author@example.com')
    await userEvent.type(screen.getByLabelText('Họ tên'), 'Nội dung viên')
    await userEvent.type(screen.getByLabelText(/Mật khẩu tạm thời/), 'secret123')
    await userEvent.click(screen.getByLabelText('Tác giả nội dung'))
    await userEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })

  it('maps the existing duplicate email response', async () => {
    api.createUser.mockRejectedValue(new HttpError(409, 'Email already exists'))
    renderUsers([])
    await userEvent.click(await screen.findByRole('button', { name: 'Tài khoản mới' }))
    await userEvent.type(screen.getByLabelText('Email'), 'used@example.com')
    await userEvent.type(screen.getByLabelText('Họ tên'), 'Người dùng cũ')
    await userEvent.type(screen.getByLabelText(/Mật khẩu tạm thời/), 'secret123')
    await userEvent.click(screen.getByLabelText('Tác giả nội dung'))
    await userEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Email đã được dùng.')
  })

  it('opens create in a right drawer', async () => {
    renderUsers()
    await userEvent.click(await screen.findByRole('button', { name: 'Tài khoản mới' }))
    const create = screen.getByRole('dialog', { name: 'Tài khoản nhân sự mới' })
    expect(create).toHaveClass('adm-drawer')
    await userEvent.click(within(create).getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('creates staff accounts only, with no role chosen in advance', async () => {
    renderUsers([])
    await userEvent.click(await screen.findByRole('button', { name: 'Tài khoản mới' }))
    const roles = screen.getByRole('group', { name: 'Vai trò' })
    expect(within(roles).queryByLabelText('Học viên')).not.toBeInTheDocument()
    expect(within(roles).queryByRole('radio', { checked: true })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tạo tài khoản' })).toBeDisabled()
  })

  it('shows the account facts and its log with the administrator who acted', async () => {
    api.searchAuthEvents.mockResolvedValue(cursorPage([
      { id: 'e1', eventType: 'ACCOUNT_STATUS_CHANGED', detail: { reason: 'LOCKED', lockReason: 'SPAM', actorId: 'self-id' }, createdAt: '2026-10-02T10:00:00' },
      { id: 'e2', eventType: 'ROLE_CHANGED', detail: { reason: 'ADMIN', previousRole: 'CUSTOMER', role: 'SALES_STAFF', actorId: 'self-id' }, createdAt: '2026-10-01T10:00:00' },
    ]))
    renderUsers()
    const row = (await screen.findByText('user@example.com')).closest('tr')!
    await chooseAction(row, 'user@example.com', 'Chi tiết')
    const modal = screen.getByRole('dialog', { name: 'Chi tiết tài khoản' })
    const log = await within(modal).findByRole('region', { name: 'Nhật ký tài khoản' })
    expect(log).toHaveTextContent('Khóa: Spam')
    expect(log).toHaveTextContent('Học viên → Nhân viên bán hàng')
    expect(log).toHaveTextContent('admin@example.com')
    expect(modal).toHaveTextContent('Cách đăng nhập')
    expect(modal).toHaveTextContent('Chưa xác minh')
    expect(api.searchAuthEvents).toHaveBeenCalledWith('user-id', expect.objectContaining({ q: '' }), null, expect.any(AbortSignal))
  })

  it('shows a user in a centred modal with no way to edit from it', async () => {
    renderUsers()
    const row = (await screen.findByText('user@example.com')).closest('tr')!
    await chooseAction(row, 'user@example.com', 'Chi tiết')
    const modal = screen.getByRole('dialog', { name: 'Chi tiết tài khoản' })
    expect(modal).toHaveClass('adm-modal')
    expect(modal).toHaveTextContent('user@example.com')
    expect(modal).toHaveTextContent('Học viên')
    expect(within(modal).queryByRole('button', { name: 'Sửa' })).not.toBeInTheDocument()
  })
})
