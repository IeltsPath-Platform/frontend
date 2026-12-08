import type { LockReason, UserRole, UserStatus } from '../types'

export const USER_ROLE_LABEL: Record<UserRole, string> = {
  ADMIN: 'Quản trị hệ thống',
  CONTENT_AUTHOR: 'Tác giả nội dung',
  EXAMINER: 'Giám khảo',
  STAFF_MANAGER: 'Quản lý bán hàng',
  SALES_STAFF: 'Nhân viên bán hàng',
  CUSTOMER: 'Học viên',
}

/** An account holds one role; for an older account that still holds several, the first listed here wins (the avatar colour). */
export function primaryRole(roles: readonly { name: UserRole }[]): UserRole | null {
  const order: readonly UserRole[] = ['ADMIN', 'CONTENT_AUTHOR', 'EXAMINER', 'STAFF_MANAGER', 'SALES_STAFF', 'CUSTOMER']
  return order.find((role) => roles.some((item) => item.name === role)) ?? null
}

export const USER_STATUS_LABEL: Record<UserStatus, string> = {
  ACTIVE: 'Hoạt động',
  INACTIVE: 'Ngừng',
  LOCKED: 'Bị khóa',
  PENDING_VERIFY: 'Chờ xác minh',
  DELETED: 'Đã xóa',
}

export const LOCK_REASON_LABEL: Record<LockReason, string> = {
  SPAM: 'Spam',
  ABUSE: 'Vi phạm quy định sử dụng',
  SECURITY: 'Nghi bị lộ tài khoản',
  USER_REQUEST: 'Chủ tài khoản yêu cầu',
  OTHER: 'Lý do khác',
}
