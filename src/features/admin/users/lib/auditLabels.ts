import { LOCK_REASONS, USER_ROLES, type AuthEvent, type LockReason, type UserRole } from '../types'
import { LOCK_REASON_LABEL, USER_ROLE_LABEL } from './userLabels'

export const EVENT_LABEL: Record<string, string> = {
  ADMIN_USER_CREATED: 'Quản trị viên tạo tài khoản',
  ROLE_CHANGED: 'Đổi vai trò',
  ACCOUNT_STATUS_CHANGED: 'Đổi trạng thái',
  PASSWORD_RESET: 'Đặt lại mật khẩu',
  PASSWORD_CHANGED: 'Đổi mật khẩu',
  PASSWORD_SET: 'Đặt mật khẩu',
  GOOGLE_LINKED: 'Liên kết Google',
  GOOGLE_UNLINKED: 'Gỡ liên kết Google',
  GOOGLE_PASSWORD_CLEARED: 'Xóa mật khẩu khi liên kết Google',
  SESSION_REVOKED: 'Đăng xuất một thiết bị',
  SESSIONS_REVOKED_ALL: 'Đăng xuất mọi thiết bị',
  REFRESH_REUSE_DETECTED: 'Phát hiện dùng lại phiên đăng nhập',
  REAUTH_SUCCEEDED: 'Xác thực lại thành công',
  REAUTH_FAILED: 'Xác thực lại thất bại',
}

export function auditEventLabel(type: string): string {
  return EVENT_LABEL[type] ?? type
}

function roleLabel(role: string) {
  return (USER_ROLES as readonly string[]).includes(role) ? USER_ROLE_LABEL[role as UserRole] : role
}

/** The part of the detail an administrator reads: the role change, or the new status and why it was locked. */
export function auditDetailText(detail: AuthEvent['detail']): string {
  if (!detail) return '—'
  if (detail.role) return detail.previousRole ? `${roleLabel(detail.previousRole)} → ${roleLabel(detail.role)}` : roleLabel(detail.role)
  if (detail.reason === 'LOCKED') {
    const why = (LOCK_REASONS as readonly string[]).includes(detail.lockReason ?? '') ? LOCK_REASON_LABEL[detail.lockReason as LockReason] : null
    return why ? `Khóa: ${why}` : 'Khóa'
  }
  if (detail.reason === 'ACTIVE') return 'Mở khóa'
  return '—'
}
