import type { LoginAttempt } from '../loginHistoryTypes'

const FAILURE_LABEL: Record<string, string> = {
  BAD_PASSWORD: 'Sai mật khẩu',
  ACCOUNT_LOCKED: 'Tài khoản bị khóa',
  ACCOUNT_INACTIVE: 'Tài khoản đã ngừng',
  ACCOUNT_UNVERIFIED: 'Chưa xác minh',
}

export function loginResultLabel(attempt: Pick<LoginAttempt, 'success' | 'failureReason'>): string {
  if (attempt.success) return 'Thành công'
  return (attempt.failureReason && FAILURE_LABEL[attempt.failureReason]) || 'Thất bại'
}
