import { HttpError } from '@/lib/httpClient'
import { adminErrorCode, adminErrorMessage } from '../../lib/adminErrors'

const RULE_MESSAGES: Record<string, string> = {
  STAFF_ROLE_REQUIRED: 'Học viên tự đăng ký tài khoản. Hãy chọn một vai trò nhân sự.',
  ROLE_CONFLICT: 'Mỗi tài khoản chỉ được giữ đúng một vai trò.',
  SELF_ACCOUNT_CHANGE: 'Bạn không thể tự khóa tài khoản đang dùng.',
  LAST_ADMIN: 'Đây là tài khoản quản trị cuối cùng đang hoạt động, không thể gỡ hay khóa.',
  ROLE_CHANGE_ROOT_ONLY: 'Chỉ quản trị viên gốc mới được phân quyền cho tài khoản.',
  ADMIN_GRANT_ROOT_ONLY: 'Chỉ quản trị viên gốc mới được tạo tài khoản Quản trị viên.',
  PEER_ADMIN_PROTECTED: 'Bạn không thể thay đổi tài khoản của quản trị viên khác. Hãy nhờ quản trị viên gốc thực hiện.',
  ROOT_ADMIN_PROTECTED: 'Tài khoản quản trị viên gốc được bảo vệ, không thể thay đổi ở đây.',
}

export function userAdminErrorText(reason: unknown): string {
  const code = adminErrorCode(reason)
  if (code && RULE_MESSAGES[code]) return RULE_MESSAGES[code]
  if (reason instanceof HttpError && reason.status === 409 && /email/i.test(reason.message)) {
    return 'Email đã được dùng.'
  }
  return adminErrorMessage(reason)
}
