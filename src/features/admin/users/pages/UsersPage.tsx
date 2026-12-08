import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { z } from 'zod'
import { useAuthSession } from '@/features/auth/authSession'
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@/features/auth/lib/passwordRules'
import { emailText, phoneText, requiredText } from '@/lib/validation/fields'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import { useAdminSearch } from '../../adminSearch'
import { AdminField } from '../../components/AdminField'
import { AdminDetails, AdminDrawer, AdminModal } from '../../components/AdminLayer'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import { AdminPage } from '../../pages/AdminPage'
import { createUser, listUsers, updateUserRoles } from '../api/userAdminApi'
import { AccountAuditLog } from '../components/AccountAuditLog'
import { AdjustPointsForm } from '../components/AccessActionForms'
import { ResetPasswordForm } from '../components/ResetPasswordForm'
import { LoginHistoryModal } from '../components/LoginHistoryModal'
import { UserRowMenu } from '../components/UserRowMenu'
import { useUserLock } from '../lib/useUserLock'
import { RoleBadge } from '../components/RoleBadge'
import { primaryRole, USER_ROLE_LABEL, USER_STATUS_LABEL } from '../lib/userLabels'
import { userAdminErrorText } from '../lib/userErrors'
import { accountChangeBlock, canChangeRoles, useActorIsRoot } from '../lib/adminPermissions'
import { ASSIGNABLE_USER_ROLES, STAFF_ROLES, USER_STATUSES, type CreateUserInput, type User, type UserRole } from '../types'
import '../users.css'
import { useAdminError } from '../../lib/useAdminError'
import { useToast } from '@/components/toast/toastContext'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { useInfiniteList } from '../../lib/useInfiniteList'

const PAGE_SIZE = 25

const createUserSchema = z.object({
  email: emailText(),
  fullName: requiredText('Họ tên', 150),
  phoneNumber: phoneText(),
  password: z.string({ error: 'Mật khẩu không được để trống.' })
    .min(1, 'Mật khẩu không được để trống.')
    .min(PASSWORD_MIN_LENGTH, `Mật khẩu có từ ${PASSWORD_MIN_LENGTH} đến ${PASSWORD_MAX_LENGTH} ký tự.`)
    .max(PASSWORD_MAX_LENGTH, `Mật khẩu có từ ${PASSWORD_MIN_LENGTH} đến ${PASSWORD_MAX_LENGTH} ký tự.`),
})

function isCurrentUser(user: User, userId: string | null, email: string | null) {
  return userId ? user.id === userId : Boolean(email && user.email.toLowerCase() === email.toLowerCase())
}

/**
 * An account holds exactly one role, so the roles are radio buttons. `value` stays a list because the API takes one;
 * it is empty for an account that still holds several roles from before, and an administrator picks the one to keep.
 * `lockedTo` is the role the signed-in administrator must keep (their own ADMIN role). `adminLocked` keeps ADMIN off for
 * anyone but the root administrator, who alone grants it.
 */
function RoleChoices({ value, onChange, lockedTo, adminLocked, options = ASSIGNABLE_USER_ROLES, emptyHint = 'Mỗi tài khoản chỉ giữ một vai trò. Hãy chọn vai trò sẽ giữ lại.' }: {
  options?: readonly UserRole[]
  emptyHint?: string
  value: UserRole[]
  onChange: (roles: UserRole[]) => void
  lockedTo?: UserRole
  adminLocked?: boolean
}) {
  return (
    <fieldset className="um-role-list um-role-grid">
      <legend>Vai trò</legend>
      {options.map((role) => (
        <label className={`um-role-choice um-role--${role.toLowerCase()}`} key={role}>
          <input
            checked={value.includes(role)}
            disabled={(Boolean(lockedTo) && role !== lockedTo) || (adminLocked && role === 'ADMIN' && !value.includes('ADMIN'))}
            name="user-role"
            onChange={() => onChange([role])}
            type="radio"
            value={role}
          />
          <span>{USER_ROLE_LABEL[role]}</span>
        </label>
      ))}
      {adminLocked ? <p className="um-role-note">Chỉ quản trị viên gốc mới được tạo tài khoản Quản trị viên.</p> : null}
      {value.length === 0 ? (
        <p className="adm-alert" role="status">{emptyHint}</p>
      ) : null}
    </fieldset>
  )
}

function CreateUserForm({ actorIsRoot, onCreated, onCancel }: { actorIsRoot: boolean; onCreated: () => void; onCancel: () => void }) {
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [password, setPassword] = useState('')
  const [roles, setRoles] = useState<UserRole[]>([])
  const [, setError] = useAdminError()
  const [saving, setSaving] = useState(false)
  const form = useFormErrors(createUserSchema, { email, fullName, phoneNumber, password })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!form.validate()) return
    setSaving(true)
    const input: CreateUserInput = { email: email.trim(), fullName: fullName.trim(), password, roles }
    if (phoneNumber.trim()) input.phoneNumber = phoneNumber.trim()
    try {
      await createUser(input)
      onCreated()
    } catch (reason) {
      setError(userAdminErrorText(reason))
      setSaving(false)
    }
  }

  return (
    <form aria-label="Tài khoản nhân sự mới" className="um-form" noValidate onSubmit={(event) => void submit(event)}>
      <div className="um-form-grid">
        <AdminField label="Email" {...form.field('email')}><input autoComplete="email" className="adm-input" onChange={(event) => setEmail(event.target.value)} type="email" value={email} /></AdminField>
        <AdminField label="Họ tên" {...form.field('fullName')}><input autoComplete="name" className="adm-input" onChange={(event) => setFullName(event.target.value)} value={fullName} /></AdminField>
        <AdminField label="Số điện thoại (không bắt buộc)" {...form.field('phoneNumber')}><input autoComplete="tel" className="adm-input" maxLength={30} onChange={(event) => setPhoneNumber(event.target.value)} type="tel" value={phoneNumber} /></AdminField>
        <AdminField label={`Mật khẩu tạm thời (${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} ký tự)`}{...form.field('password')}><input autoComplete="new-password" className="adm-input" maxLength={72} onChange={(event) => setPassword(event.target.value)} type="password" value={password} /></AdminField>
      </div>
      <RoleChoices adminLocked={!actorIsRoot} emptyHint="Hãy chọn vai trò cho tài khoản." onChange={setRoles} options={STAFF_ROLES} value={roles} />
      <div className="adm-form-footer">
        <button className="adm-btn" disabled={saving} onClick={onCancel} type="button">Hủy</button>
        <button className="adm-btn adm-btn--primary" disabled={saving || roles.length !== 1} type="submit">{saving ? 'Đang tạo…' : 'Tạo tài khoản'}</button>
      </div>
    </form>
  )
}

function RoleEditor({ user, self, onSaved }: { user: User; self: boolean; onSaved: () => void }) {
  // Empty for an account that still holds several roles from before: the administrator picks the one to keep.
  const [roles, setRoles] = useState<UserRole[]>(user.roles.length === 1 ? [user.roles[0].name] : [])
  const [, setError] = useAdminError()
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await updateUserRoles(user.id, roles)
      onSaved()
    } catch (reason) {
      setError(userAdminErrorText(reason))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form aria-label={`Quản lý ${user.email}`} className="um-editor" onSubmit={(event) => void submit(event)}>
      <RoleChoices lockedTo={self && user.roles.some((role) => role.name === 'ADMIN') ? 'ADMIN' : undefined} onChange={setRoles} value={roles} />
      <div className="adm-form-footer">
        <button className="adm-btn adm-btn--primary" disabled={saving || roles.length !== 1} type="submit">Lưu vai trò</button>
      </div>
    </form>
  )
}

export function UsersPage() {
  const { query } = useAdminSearch()
  const { userId, email } = useAuthSession()
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [creating, setCreating] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [historyId, setHistoryId] = useState<string | null>(null)
  const [pointsId, setPointsId] = useState<string | null>(null)
  const [passwordId, setPasswordId] = useState<string | null>(null)
  const navigate = useNavigate()
  const { toast } = useToast()
  const done = (message: string) => toast({ title: 'Thành công', description: message, tone: 'success' })
  const search = query.trim()
  const filterKey = `admin-users:${roleFilter}:${statusFilter}:${search}`
  const list = useInfiniteList(filterKey, (page, signal) => listUsers({ page, size: PAGE_SIZE, role: roleFilter || undefined, status: statusFilter || undefined, search: search || undefined }, signal))
  const { toggleLock, lockDialog } = useUserLock(list.refresh)
  const actorIsRoot = useActorIsRoot()

  // The administrator is usually one of the loaded rows; otherwise the id is shortened.
  const actorName = (actorId: string) => list.items.find((user) => user.id === actorId)?.email ?? actorId.slice(0, 8)

  const rows = list.items
  const selected = rows.find((user) => user.id === selectedId) ?? null
  const viewing = rows.find((user) => user.id === viewingId) ?? null
  const historyUser = rows.find((user) => user.id === historyId) ?? null
  const pointsUser = rows.find((user) => user.id === pointsId) ?? null
  const passwordUser = rows.find((user) => user.id === passwordId) ?? null

  return (
    <AdminPage
      actions={<button className="adm-btn adm-btn--primary" onClick={() => setCreating(true)} type="button"><Plus aria-hidden="true" size={16} /> Tài khoản mới</button>}
      subtitle="Tạo tài khoản nhân sự và quản lý vai trò, trạng thái người dùng."
      title="Người dùng"
    >
      {creating ? <AdminDrawer title="Tài khoản nhân sự mới" onClose={() => setCreating(false)}>
        {(close) => <CreateUserForm actorIsRoot={actorIsRoot} onCancel={close} onCreated={() => { list.refresh(); close() }} />}
      </AdminDrawer> : null}
      <div className="adm-filters um-filters">
        <label className="adm-field"><span>Vai trò</span><select className="adm-select" onChange={(event) => setRoleFilter(event.target.value)} value={roleFilter}><option value="">Tất cả vai trò</option>{ASSIGNABLE_USER_ROLES.map((role) => <option key={role} value={role}>{USER_ROLE_LABEL[role]}</option>)}</select></label>
        <label className="adm-field"><span>Trạng thái</span><select className="adm-select" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}><option value="">Tất cả trạng thái</option>{USER_STATUSES.map((status) => <option key={status} value={status}>{USER_STATUS_LABEL[status]}</option>)}</select></label>
      </div>

      {list.status === 'loading' ? <AdminLoading label="Đang tải người dùng…" /> : null}
      {list.status === 'error' ? <AdminError message={list.error ?? 'Không tải được người dùng.'} onRetry={list.reload} /> : null}
      {list.status === 'success' && rows.length === 0 ? <AdminEmpty title="Không tìm thấy người dùng">Thử đổi từ khóa hoặc bộ lọc.</AdminEmpty> : null}
      {list.status === 'success' && rows.length > 0 ? (
        <>
          <InfiniteCount items={rows.length} total={list.total} noun="người dùng" />
          <div className="adm-table-wrap um-table-wrap">
            <table className="adm-table um-table">
              <caption className="adm-sr-only">Danh sách người dùng</caption>
              <thead><tr><th className="adm-stt" scope="col">STT</th><th scope="col">Email</th><th scope="col">Họ tên</th><th scope="col">Vai trò</th><th scope="col">Trạng thái</th><th scope="col">Ngày tạo</th><th className="um-col-actions" scope="col">Hành động</th></tr></thead>
              <tbody>{rows.map((user, index) => (
                <tr key={user.id}>
                  <td className="adm-stt">{index + 1}</td>
                  <td><div className="um-user"><span aria-hidden="true" className={`um-avatar um-role--${(primaryRole(user.roles) ?? 'customer').toLowerCase()}`}>{(user.fullName || user.email).charAt(0)}</span>{user.email}</div></td>
                  <td>{user.fullName || '—'}</td>
                  <td><div className="um-badges">{user.roles.map((role) => <RoleBadge key={role.id} role={role.name} />)}{user.rootAdmin ? <span className="adm-badge um-root-badge" title="Quản trị viên gốc: duy nhất được phân quyền và quản lý tài khoản quản trị khác">Gốc</span> : null}</div></td>
                  <td><span className={`adm-badge um-status um-status--${user.status.toLowerCase()}`}>{USER_STATUS_LABEL[user.status]}</span></td>
                  <td>{new Date(user.createdAt).toLocaleDateString('vi-VN')}</td>
                  <td className="um-col-actions"><UserRowMenu
                    onHistory={() => setHistoryId(user.id)}
                    onRoles={() => setSelectedId(user.id)}
                    onToggleLock={() => void toggleLock(user)}
                    onAdjustPoints={() => setPointsId(user.id)}
                    onPassword={() => {
                      if (isCurrentUser(user, userId, email)) return void navigate('/overview?tab=profile')
                      setPasswordId(user.id)
                    }}
                    onView={() => setViewingId(user.id)}
                    canChangeRoles={canChangeRoles(user, actorIsRoot)}
                    protectedReason={accountChangeBlock(user, actorIsRoot)}
                    self={isCurrentUser(user, userId, email)}
                    user={user}
                  /></td>
                </tr>
              ))}<InfiniteSentinel as="tr" colSpan={7} hasMore={list.hasMore} itemCount={rows.length} loadingMore={list.loadingMore} moreError={list.moreError} noun="người dùng" onReachEnd={list.loadMore} onRetry={list.retryMore} resetKey={filterKey} /></tbody>
            </table>
          </div>
          {lockDialog}
          {selected ? <AdminModal title="Phân quyền" description={selected.email} onClose={() => setSelectedId(null)}>
            {(close) => <RoleEditor key={`${selected.id}:${selected.updatedAt}`} onSaved={() => { list.refresh(); close() }} self={isCurrentUser(selected, userId, email)} user={selected} />}
          </AdminModal> : null}
          {historyUser ? <LoginHistoryModal onClose={() => setHistoryId(null)} user={historyUser} /> : null}
          {pointsUser ? <AdminModal title="Điều chỉnh điểm" description={pointsUser.email} onClose={() => setPointsId(null)}>
            {(close) => <AdjustPointsForm onCancel={close} onDone={(message) => { done(message); close() }} user={pointsUser} />}
          </AdminModal> : null}
          {passwordUser ? <AdminDrawer title="Đặt lại mật khẩu" description={passwordUser.email} onClose={() => setPasswordId(null)}>
            {(close) => <ResetPasswordForm onCancel={close} onDone={(message) => { done(message); close() }} user={passwordUser} />}
          </AdminDrawer> : null}
          {viewing ? <AdminModal title={viewing.fullName || viewing.email} description={viewing.email} onClose={() => setViewingId(null)}>
            {(close) => <>
              <AdminDetails items={[
                { label: 'Email', value: viewing.email },
                { label: 'Họ tên', value: viewing.fullName || '—' },
                { label: 'Số điện thoại', value: viewing.phoneNumber || '—' },
                { label: 'Vai trò', value: <div className="um-badges">{viewing.roles.map((role) => <RoleBadge key={role.id} role={role.name} />)}</div> },
                { label: 'Trạng thái', value: <span className={`adm-badge um-status um-status--${viewing.status.toLowerCase()}`}>{USER_STATUS_LABEL[viewing.status]}</span> },
                { label: 'Quản trị viên gốc', value: viewing.rootAdmin ? 'Có' : 'Không' },
                { label: 'Email đã xác minh', value: viewing.emailVerified ? 'Rồi' : 'Chưa' },
                { label: 'Mật khẩu', value: viewing.hasPassword === false ? 'Không có (đăng nhập bằng Google)' : 'Có' },
                { label: 'Ngày tạo', value: new Date(viewing.createdAt).toLocaleString('vi-VN') },
                { label: 'Cập nhật lần cuối', value: new Date(viewing.updatedAt).toLocaleString('vi-VN') },
              ]} />
              <AccountAuditLog actorName={actorName} userId={viewing.id} />
              <div className="adm-form-footer">
                <button className="adm-btn" onClick={close} type="button">Đóng</button>
              </div>
            </>}
          </AdminModal> : null}
        </>
      ) : null}
    </AdminPage>
  )
}
