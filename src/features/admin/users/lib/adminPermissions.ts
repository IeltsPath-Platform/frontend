import { useEffect, useState } from 'react'
import { getMyAccount } from '../api/userAdminApi'
import type { User } from '../types'

/**
 * Who may act on which account, as user-service's AdminManagementPolicy decides it. Only the root administrator
 * changes roles and manages other administrators; ordinary administrators manage non-administrator accounts only;
 * nobody changes the root's account here. The server has the final say: this only hides or disables what it would
 * refuse.
 */
export const ROOT_PROTECTED_TEXT = 'Tài khoản quản trị viên gốc được bảo vệ, không thể thay đổi ở đây.'
export const PEER_ADMIN_TEXT = 'Chỉ quản trị viên gốc mới thay đổi được tài khoản quản trị viên khác.'

export function isAdminAccount(user: User): boolean {
  return user.roles.some((role) => role.name === 'ADMIN')
}

/** Phân quyền: only the root, and never on the root's own account. */
export function canChangeRoles(target: User, actorIsRoot: boolean): boolean {
  return actorIsRoot && !target.rootAdmin
}

/** Why the signed-in administrator may not lock, delete or reset the password of `target`; null when they may. */
export function accountChangeBlock(target: User, actorIsRoot: boolean): string | null {
  if (target.rootAdmin) return ROOT_PROTECTED_TEXT
  if (isAdminAccount(target) && !actorIsRoot) return PEER_ADMIN_TEXT
  return null
}

/** Whether the signed-in administrator is the root. False until the answer arrives, so nothing extra shows meanwhile. */
export function useActorIsRoot(): boolean {
  const [root, setRoot] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    getMyAccount(controller.signal).then((me) => setRoot(Boolean(me.rootAdmin))).catch(() => setRoot(false))
    return () => controller.abort()
  }, [])
  return root
}
