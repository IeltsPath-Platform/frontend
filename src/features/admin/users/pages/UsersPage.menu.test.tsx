import { beforeEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { render, screen, waitFor, within } from '@/test/render'
import { HttpError } from '@/lib/httpClient'
import type { User } from '../types'
import { UsersPage } from './UsersPage'

const { api, history, auth, search, access } = vi.hoisted(() => ({
  api: { listUsers: vi.fn(), getMyAccount: vi.fn(), createUser: vi.fn(), updateUserRoles: vi.fn(), updateUserStatus: vi.fn(), listAuthEvents: vi.fn(), resetUserPassword: vi.fn() },
  history: { listLoginHistory: vi.fn() },
  auth: vi.fn(),
  search: { query: '', setQuery: vi.fn() },
  access: { adjustPoints: vi.fn() },
}))
vi.mock('../api/userAdminApi', () => api)
const actor = { root: true }
vi.mock('../api/loginHistoryApi', () => history)
vi.mock('../api/accessAdminApi', () => ({ accessAdminApi: access }))
vi.mock('@/features/auth/authSession', () => ({ useAuthSession: auth }))
vi.mock('../../adminSearch', () => ({ useAdminSearch: () => search }))

function fixture(id: string, email: string, status: User['status'] = 'ACTIVE'): User {
  return {
    id,
    email,
    fullName: email.split('@')[0]!,
    phoneNumber: null,
    status,
    roles: [{ id: 'role-CUSTOMER', name: 'CUSTOMER' }],
    createdAt: '2026-10-01T10:00:00',
    updatedAt: '2026-10-01T10:00:00',
  }
}

async function openMenu(email: string) {
  const row = (await screen.findByText(email)).closest('tr')!
  await userEvent.click(within(row).getByRole('button', { name: `Hành động của ${email}` }))
  return screen.findByRole('menu', { name: `Hành động của ${email}` })
}

function renderUsers(users: User[]) {
  api.listUsers.mockImplementation(({ page, size }: { page: number; size: number }) => Promise.resolve({ content: users.slice(page * size, (page + 1) * size), page, size, totalElements: users.length, totalPages: Math.ceil(users.length / size) }))
  auth.mockReturnValue({ userId: 'self-id', email: 'admin@example.com' })
  // The signed-in administrator is the root unless a test says otherwise: only the root changes roles.
  api.getMyAccount.mockResolvedValue({ ...fixture('self-id', 'admin@example.com'), rootAdmin: actor.root })
  return render(<MemoryRouter><UsersPage /></MemoryRouter>)
}

describe('role labels', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    actor.root = true
    search.query = ''
  })

  it('names the six roles of the system and offers no mentor role', async () => {
    renderUsers([fixture('user-id', 'user@example.com')])
    await screen.findByText('user@example.com')

    const filter = screen.getByLabelText('Vai trò', { selector: 'select' })
    expect(within(filter).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Tất cả vai trò', 'Quản trị hệ thống', 'Tác giả nội dung', 'Giám khảo', 'Quản lý bán hàng', 'Nhân viên bán hàng', 'Học viên',
    ])
    expect(screen.queryByText(/Mentor|Kinh doanh/)).not.toBeInTheDocument()
  })

  it('shows an account with the Sales Staff role under that name', async () => {
    const sales = fixture('sales-id', 'sales@example.com')
    sales.roles = [{ id: 'role-sales', name: 'SALES_STAFF' }]
    renderUsers([sales])

    expect(await screen.findByText('Nhân viên bán hàng', { selector: '.um-role' })).toBeInTheDocument()
  })
})

describe('user row menu', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    actor.root = true
    search.query = ''
    api.updateUserStatus.mockResolvedValue(fixture('user-id', 'user@example.com', 'LOCKED'))
    history.listLoginHistory.mockResolvedValue({ items: [], page: 0, size: 20, total: 0 })
  })

  it('lists the actions in order, without a delete', async () => {
    renderUsers([fixture('user-id', 'user@example.com')])

    const menu = await openMenu('user@example.com')

    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Chi tiết', 'Phân quyền', 'Đặt lại mật khẩu', 'Khóa', 'Điều chỉnh điểm', 'Lịch sử đăng nhập',
    ])
    expect(within(menu).queryByRole('menuitem', { name: /Xóa/ })).not.toBeInTheDocument()
  })

  it('adjusts points with a reason and says whose points changed', async () => {
    access.adjustPoints.mockResolvedValue({ id: 'ledger-1', delta: -20, balanceAfter: 80 })
    renderUsers([fixture('user-id', 'user@example.com')])

    await userEvent.click(within(await openMenu('user@example.com')).getByRole('menuitem', { name: 'Điều chỉnh điểm' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Số điểm (âm để trừ)'), '-20')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Điều chỉnh điểm' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Lý do không được để trống.')
    expect(access.adjustPoints).not.toHaveBeenCalled()

    await userEvent.type(within(dialog).getByLabelText('Lý do'), 'Thu hồi điểm tặng nhầm')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Điều chỉnh điểm' }))

    expect((await screen.findByText('Đã trừ 20 điểm của user@example.com.')).closest('[role="status"]')).not.toBeNull()
    expect(access.adjustPoints).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-id', delta: -20, reason: 'Thu hồi điểm tặng nhầm' }))
    expect(access.adjustPoints.mock.calls[0]![0].idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('reports a refused point change as a toast, not inside the form', async () => {
    access.adjustPoints.mockRejectedValue(new HttpError(400, 'Ví chỉ giữ tối đa 1000 point.'))
    renderUsers([fixture('user-id', 'user@example.com')])

    await userEvent.click(within(await openMenu('user@example.com')).getByRole('menuitem', { name: 'Điều chỉnh điểm' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Số điểm (âm để trừ)'), '5000')
    await userEvent.type(within(dialog).getByLabelText('Lý do'), 'Tặng điểm')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Điều chỉnh điểm' }))

    const message = await screen.findByText('Ví chỉ giữ tối đa 1000 point.')
    expect(message.closest('.toast')).not.toBeNull()
    expect(dialog).not.toContainElement(message)
  })

  it('resets the password of another account and says so', async () => {
    api.resetUserPassword.mockResolvedValue(undefined)
    renderUsers([fixture('user-id', 'user@example.com')])

    await userEvent.click(within(await openMenu('user@example.com')).getByRole('menuitem', { name: 'Đặt lại mật khẩu' }))
    const drawer = await screen.findByRole('dialog', { name: 'Đặt lại mật khẩu' })
    await userEvent.click(within(drawer).getByRole('button', { name: 'Lưu' }))
    expect(within(drawer).getByRole('alert')).toHaveTextContent('Mật khẩu mới không được để trống.')
    await userEvent.type(within(drawer).getByLabelText('Mật khẩu mới'), 'ngan')
    expect(api.resetUserPassword).not.toHaveBeenCalled()

    await userEvent.clear(within(drawer).getByLabelText('Mật khẩu mới'))
    await userEvent.type(within(drawer).getByLabelText('Mật khẩu mới'), 'Moi-Matkhau-2026')
    await userEvent.click(within(drawer).getByRole('button', { name: 'Lưu' }))

    expect((await screen.findByText('Đã đặt lại mật khẩu cho user@example.com.')).closest('[role="status"]')).not.toBeNull()
    expect(api.resetUserPassword).toHaveBeenCalledWith('user-id', 'Moi-Matkhau-2026')
  })

  it('keeps the form open and shows what the server refused', async () => {
    api.resetUserPassword.mockRejectedValue(new HttpError(409, 'Tài khoản này chưa có mật khẩu. Người dùng đăng nhập bằng Google.'))
    renderUsers([fixture('user-id', 'user@example.com')])

    await userEvent.click(within(await openMenu('user@example.com')).getByRole('menuitem', { name: 'Đặt lại mật khẩu' }))
    const drawer = await screen.findByRole('dialog', { name: 'Đặt lại mật khẩu' })
    await userEvent.type(within(drawer).getByLabelText('Mật khẩu mới'), 'Moi-Matkhau-2026')
    await userEvent.click(within(drawer).getByRole('button', { name: 'Lưu' }))

    expect(await screen.findByText(/chưa có mật khẩu/)).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Đặt lại mật khẩu' })).toBeInTheDocument()
  })

  it('offers no reset for an account that only signs in with Google', async () => {
    renderUsers([{ ...fixture('google-id', 'google@example.com'), hasPassword: false }])

    const menu = await openMenu('google@example.com')

    expect(within(menu).getByRole('menuitem', { name: 'Đặt lại mật khẩu' })).toBeDisabled()
  })

  it('offers the signed-in admin Change Password instead of a reset', async () => {
    renderUsers([fixture('self-id', 'admin@example.com')])

    const menu = await openMenu('admin@example.com')

    expect(within(menu).getByRole('menuitem', { name: 'Đổi mật khẩu' })).toBeInTheDocument()
    expect(within(menu).queryByRole('menuitem', { name: 'Đặt lại mật khẩu' })).not.toBeInTheDocument()
  })

  it('opens the roles of an account in their own small modal', async () => {
    renderUsers([fixture('user-id', 'user@example.com')])

    await userEvent.click(within(await openMenu('user@example.com')).getByRole('menuitem', { name: 'Phân quyền' }))

    const modal = await screen.findByRole('dialog', { name: 'Phân quyền' })
    expect(modal).toHaveClass('adm-modal')
    expect(within(modal).getByRole('group', { name: 'Vai trò' })).toBeInTheDocument()
    expect(within(modal).queryByLabelText('Họ tên')).not.toBeInTheDocument()
  })

  it('replaces the role of an account and closes the modal', async () => {
    const account = fixture('user-id', 'user@example.com')
    api.updateUserRoles.mockResolvedValue(account)
    renderUsers([account])

    await userEvent.click(within(await openMenu('user@example.com')).getByRole('menuitem', { name: 'Phân quyền' }))
    const modal = await screen.findByRole('dialog', { name: 'Phân quyền' })
    await userEvent.click(within(modal).getByLabelText('Nhân viên bán hàng'))
    await userEvent.click(within(modal).getByRole('button', { name: 'Lưu vai trò' }))

    await waitFor(() => expect(api.updateUserRoles).toHaveBeenCalledWith('user-id', ['SALES_STAFF']))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Phân quyền' })).not.toBeInTheDocument())
  })

  it('asks an account that still holds several roles to keep one', async () => {
    const account = fixture('user-id', 'user@example.com')
    account.roles = [{ id: 'role-customer', name: 'CUSTOMER' }, { id: 'role-sales', name: 'SALES_STAFF' }]
    api.updateUserRoles.mockResolvedValue(account)
    renderUsers([account])

    await userEvent.click(within(await openMenu('user@example.com')).getByRole('menuitem', { name: 'Phân quyền' }))
    const modal = await screen.findByRole('dialog', { name: 'Phân quyền' })
    expect(within(modal).getByRole('status')).toHaveTextContent('chỉ giữ một vai trò')
    expect(within(modal).getByRole('button', { name: 'Lưu vai trò' })).toBeDisabled()
    await userEvent.click(within(modal).getByLabelText('Học viên'))
    await userEvent.click(within(modal).getByRole('button', { name: 'Lưu vai trò' }))
    await waitFor(() => expect(api.updateUserRoles).toHaveBeenCalledWith('user-id', ['CUSTOMER']))
  })

  it('locks only after a reason is chosen and unlocks without asking', async () => {
    renderUsers([fixture('user-id', 'user@example.com'), fixture('locked-id', 'locked@example.com', 'LOCKED')])

    await userEvent.click(within(await openMenu('user@example.com')).getByRole('menuitem', { name: 'Khóa' }))
    const dialog = await screen.findByRole('dialog', { name: 'Khóa tài khoản?' })
    expect(within(dialog).getByRole('button', { name: 'Khóa tài khoản' })).toBeDisabled()
    await userEvent.selectOptions(within(dialog).getByLabelText('Lý do khóa'), 'SECURITY')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Khóa tài khoản' }))
    await waitFor(() => expect(api.updateUserStatus).toHaveBeenCalledWith('user-id', 'LOCKED', 'SECURITY'))
    await waitFor(() => expect(api.listUsers).toHaveBeenCalledTimes(2))

    await userEvent.click(within(await openMenu('locked@example.com')).getByRole('menuitem', { name: 'Mở khóa' }))
    await waitFor(() => expect(api.updateUserStatus).toHaveBeenCalledWith('locked-id', 'ACTIVE', undefined))
  })

  it('does not lock when the dialog is cancelled', async () => {
    renderUsers([fixture('user-id', 'user@example.com')])

    await userEvent.click(within(await openMenu('user@example.com')).getByRole('menuitem', { name: 'Khóa' }))
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Khóa tài khoản?' })).getByRole('button', { name: 'Hủy' }))

    expect(api.updateUserStatus).not.toHaveBeenCalled()
  })

  it('does not reload the list when the server refuses the lock', async () => {
    api.updateUserStatus.mockRejectedValue(new HttpError(409, 'Xung đột'))
    renderUsers([fixture('locked-id', 'locked@example.com', 'LOCKED')])

    await userEvent.click(within(await openMenu('locked@example.com')).getByRole('menuitem', { name: 'Mở khóa' }))

    await waitFor(() => expect(api.updateUserStatus).toHaveBeenCalled())
    expect(api.listUsers).toHaveBeenCalledTimes(1)
  })

  it('offers no lock for the signed-in admin and brings an inactive account back', async () => {
    renderUsers([fixture('self-id', 'admin@example.com'), fixture('off-id', 'off@example.com', 'INACTIVE')])

    expect(within(await openMenu('admin@example.com')).getByRole('menuitem', { name: 'Khóa' })).toBeDisabled()
    await userEvent.keyboard('{Escape}')
    await userEvent.click(within(await openMenu('off@example.com')).getByRole('menuitem', { name: 'Mở khóa' }))
    await waitFor(() => expect(api.updateUserStatus).toHaveBeenCalledWith('off-id', 'ACTIVE', undefined))
  })

  it('lets a deleted account only be looked at', async () => {
    renderUsers([fixture('gone-id', 'gone@example.com', 'DELETED')])

    const menu = await openMenu('gone@example.com')

    expect(within(menu).queryByRole('menuitem', { name: 'Phân quyền' })).not.toBeInTheDocument()
    for (const name of ['Đặt lại mật khẩu', 'Khóa', 'Điều chỉnh điểm']) {
      expect(within(menu).getByRole('menuitem', { name })).toBeDisabled()
    }
    expect(within(menu).getByRole('menuitem', { name: 'Chi tiết' })).toBeEnabled()
  })

  it('opens the login history of the chosen account', async () => {
    renderUsers([fixture('user-id', 'user@example.com')])

    await userEvent.click(within(await openMenu('user@example.com')).getByRole('menuitem', { name: 'Lịch sử đăng nhập' }))

    expect(await screen.findByRole('dialog', { name: 'Lịch sử đăng nhập' })).toBeInTheDocument()
    await waitFor(() => expect(history.listLoginHistory).toHaveBeenCalledWith('user-id', 0, 20, expect.any(AbortSignal)))
  })

  it('gives an ordinary administrator no Phân quyền and keeps other administrators out of reach', async () => {
    actor.root = false
    const peer = administrator(fixture('peer-id', 'peer@example.com'))
    renderUsers([peer, fixture('user-id', 'user@example.com')])

    const peerMenu = await openMenu('peer@example.com')
    expect(within(peerMenu).queryByRole('menuitem', { name: 'Phân quyền' })).not.toBeInTheDocument()
    expect(within(peerMenu).getByRole('menuitem', { name: /Khóa/ })).toBeDisabled()
    expect(within(peerMenu).getByRole('menuitem', { name: /Đặt lại mật khẩu/ })).toBeDisabled()
    await userEvent.keyboard('{Escape}')

    const learnerMenu = await openMenu('user@example.com')
    expect(within(learnerMenu).queryByRole('menuitem', { name: 'Phân quyền' })).not.toBeInTheDocument()
    expect(within(learnerMenu).getByRole('menuitem', { name: 'Khóa' })).toBeEnabled()
  })

  it('marks the root administrator and lets nobody change that account here', async () => {
    const root = { ...administrator(fixture('root-id', 'root@example.com')), rootAdmin: true }
    renderUsers([root])

    const row = (await screen.findByText('root@example.com')).closest('tr')!
    expect(within(row).getByText('Gốc')).toBeInTheDocument()
    const menu = await openMenu('root@example.com')
    expect(within(menu).queryByRole('menuitem', { name: 'Phân quyền' })).not.toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: /Khóa/ })).toBeDisabled()
  })

  it('lets only the root grant the administrator role when creating an account', async () => {
    actor.root = false
    renderUsers([])

    await userEvent.click(await screen.findByRole('button', { name: 'Tài khoản mới' }))

    const roles = screen.getByRole('group', { name: 'Vai trò' })
    expect(within(roles).getByLabelText('Quản trị hệ thống')).toBeDisabled()
    expect(roles).toHaveTextContent('Chỉ quản trị viên gốc mới được tạo tài khoản Quản trị viên.')
  })
})

function administrator(user: User): User {
  return { ...user, roles: [{ id: 'role-ADMIN', name: 'ADMIN' }] }
}
