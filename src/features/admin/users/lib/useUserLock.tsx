import { useCallback, useState } from 'react'
import { AdminModal } from '../../components/AdminLayer'
import { useAdminError } from '../../lib/useAdminError'
import { updateUserStatus } from '../api/userAdminApi'
import { LockAccountForm } from '../components/LockAccountForm'
import type { LockReason, User } from '../types'
import { userAdminErrorText } from './userErrors'

/** An account is locked while it works and unlocked while it is locked or was switched off; other states have their own flow. */
export function canToggleLock(user: User, self: boolean): boolean {
  return !self && (user.status === 'ACTIVE' || user.status === 'LOCKED' || user.status === 'INACTIVE')
}

/**
 * Locks an active account (after asking why) or unlocks one. Render `lockDialog` once; `onChanged` runs after the
 * server accepted the change.
 */
export function useUserLock(onChanged: () => void) {
  const [locking, setLocking] = useState<User | null>(null)
  const [, setError] = useAdminError()

  const change = useCallback(async (user: User, reason?: LockReason) => {
    setError(null)
    try {
      await updateUserStatus(user.id, reason ? 'LOCKED' : 'ACTIVE', reason)
      setLocking(null)
      onChanged()
    } catch (failure) {
      setError(userAdminErrorText(failure))
    }
  }, [onChanged, setError])

  const toggleLock = useCallback(async (user: User) => {
    if (user.status === 'ACTIVE') setLocking(user)
    else await change(user)
  }, [change])

  const lockDialog = locking ? (
    <AdminModal title="Khóa tài khoản?" description={locking.email} onClose={() => setLocking(null)}>
      {(close) => <LockAccountForm onCancel={close} onLock={(reason) => change(locking, reason)} user={locking} />}
    </AdminModal>
  ) : null

  return { toggleLock, lockDialog }
}
