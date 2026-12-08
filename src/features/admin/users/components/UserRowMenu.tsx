import { Eye, History, KeyRound, Lock, LockOpen, ShieldCheck } from 'lucide-react'
import { AdminRowMenu, type RowMenuItem } from '../../components/AdminRowMenu'
import { canToggleLock } from '../lib/useUserLock'
import type { User } from '../types'
import '../user-row-menu.css'

/**
 * The "…" menu at the end of a user row, in three groups: look and manage, lock, history.
 * Nobody edits another user's name or phone number here; each user does that on their own profile.
 *
 * `canChangeRoles` shows Phân quyền, which only the root administrator has. `protectedReason` says why the signed-in
 * administrator may not change the account's status or password (another administrator, or the root); null when they may.
 */
export function UserRowMenu({ user, canChangeRoles, protectedReason, onView, onRoles, onPassword, onToggleLock, onHistory }: {
  user: User
  canChangeRoles: boolean
  protectedReason: string | null
  onView: () => void
  onRoles: () => void
  onPassword: () => void
  onToggleLock: () => void
  onHistory: () => void
}) {
  // Both a locked account and one that was switched off are brought back with "Mở khóa".
  const locked = user.status === 'LOCKED' || user.status === 'INACTIVE'
  // A deleted account is an anonymous record: it can only be looked at.
  const deleted = user.status === 'DELETED'
  const blocked = protectedReason !== null
  const items: RowMenuItem[] = [
    { key: 'view', label: 'Chi tiết', icon: <Eye aria-hidden="true" size={17} />, onSelect: onView },
    ...(canChangeRoles && !deleted ? [{ key: 'roles', label: 'Phân quyền', icon: <ShieldCheck aria-hidden="true" size={17} />, onSelect: onRoles }] : []),
    {
      key: 'password',
      label: 'Đặt lại mật khẩu',
      icon: <KeyRound aria-hidden="true" size={17} />,
      disabled: blocked || deleted || user.hasPassword === false,
      hint: blocked ? 'Được bảo vệ' : undefined,
      onSelect: onPassword,
    },
    {
      key: 'lock',
      label: locked ? 'Mở khóa' : 'Khóa',
      icon: locked ? <LockOpen aria-hidden="true" size={17} /> : <Lock aria-hidden="true" size={17} />,
      tone: locked ? 'default' : 'danger',
      separatorBefore: true,
      disabled: blocked || !canToggleLock(user),
      hint: blocked ? 'Được bảo vệ' : undefined,
      onSelect: onToggleLock,
    },
    { key: 'history', label: 'Lịch sử đăng nhập', icon: <History aria-hidden="true" size={17} />, separatorBefore: true, onSelect: onHistory },
  ]
  return <AdminRowMenu className="um-rowmenu" items={items} label={`Hành động của ${user.email}`} />
}
