import { Coins, Eye, History, KeyRound, Lock, LockOpen, Pencil, ShieldCheck } from 'lucide-react'
import { AdminRowMenu, type RowMenuItem } from '../../components/AdminRowMenu'
import { canToggleLock } from '../lib/useUserLock'
import type { User } from '../types'
import '../user-row-menu.css'

/**
 * The "…" menu at the end of a user row, in four groups: look and edit, lock, points, history.
 *
 * `canChangeRoles` shows Phân quyền, which only the root administrator has. `protectedReason` says why the signed-in
 * administrator may not lock the account or reset its password (another administrator, or the root); null when they may.
 */
export function UserRowMenu({ user, self, canChangeRoles, protectedReason, onView, onEdit, onRoles, onPassword, onToggleLock, onAdjustPoints, onHistory }: {
  user: User
  self: boolean
  canChangeRoles: boolean
  protectedReason: string | null
  onView: () => void
  onEdit: () => void
  onRoles: () => void
  /** On the signed-in admin's own row this opens Change Password; on another row it opens Reset Password. */
  onPassword: () => void
  onToggleLock: () => void
  onAdjustPoints: () => void
  onHistory: () => void
}) {
  const locked = user.status === 'LOCKED'
  // The signed-in administrator's own row keeps Change Password and its own self rules.
  const blocked = !self && protectedReason !== null
  const items: RowMenuItem[] = [
    { key: 'view', label: 'Chi tiết', icon: <Eye aria-hidden="true" size={17} />, onSelect: onView },
    { key: 'edit', label: 'Chỉnh sửa', icon: <Pencil aria-hidden="true" size={17} />, onSelect: onEdit },
    ...(canChangeRoles ? [{ key: 'roles', label: 'Phân quyền', icon: <ShieldCheck aria-hidden="true" size={17} />, onSelect: onRoles }] : []),
    {
      key: 'password',
      label: self ? 'Đổi mật khẩu' : 'Đặt lại mật khẩu',
      icon: <KeyRound aria-hidden="true" size={17} />,
      disabled: blocked || (!self && user.hasPassword === false),
      hint: blocked ? 'Được bảo vệ' : undefined,
      onSelect: onPassword,
    },
    {
      key: 'lock',
      label: locked ? 'Mở khóa' : 'Khóa',
      icon: locked ? <LockOpen aria-hidden="true" size={17} /> : <Lock aria-hidden="true" size={17} />,
      tone: locked ? 'default' : 'danger',
      separatorBefore: true,
      disabled: blocked || !canToggleLock(user, self),
      hint: blocked ? 'Được bảo vệ' : undefined,
      onSelect: onToggleLock,
    },
    { key: 'points', label: 'Điều chỉnh điểm', icon: <Coins aria-hidden="true" size={17} />, separatorBefore: true, onSelect: onAdjustPoints },
    { key: 'history', label: 'Lịch sử đăng nhập', icon: <History aria-hidden="true" size={17} />, separatorBefore: true, onSelect: onHistory },
  ]
  return <AdminRowMenu className="um-rowmenu" items={items} label={`Hành động của ${user.email}`} />
}
