import { useSyncExternalStore } from 'react'
import type { UserTier } from '@/components/UserTierDropdown'
import { accessApi } from './api/accessApi'
import { authApi } from './api/authApi'
import { profileApi } from '@/features/profile/api/profileApi'
import type { UserResponse } from './api/types'
import { hasAnyRole } from './staffRoles'
import { clearAccessToken, setAccessToken, isTemporaryFailure, tryRestoreSession } from '@/lib/httpClient'

export interface AuthSessionSnapshot {
  isLoggedIn: boolean
  hydrated: boolean
  points: number
  tier: UserTier
  userName: string
  email: string | null
  avatarUrl: string | null
  userId: string | null
  roles: string[]
  hasPassword: boolean
}

const GUEST_SESSION: AuthSessionSnapshot = {
  isLoggedIn: false,
  hydrated: false,
  points: 0,
  tier: 'FREE',
  userName: 'Học viên',
  email: null,
  avatarUrl: null,
  userId: null,
  roles: [],
  hasPassword: true,
}

let session = GUEST_SESSION
const listeners = new Set<() => void>()

function emitChange() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot() {
  return session
}

async function refreshPoints() {
  // `/api/access/me/points` is `@LearnerOnly` (CUSTOMER); staff accounts do not have a point wallet.
  if (!hasAnyRole(session.roles, ['CUSTOMER'])) return
  try {
    const points = await accessApi.getMyPoints()
    session = { ...session, points: points.balance }
    emitChange()
  } catch {
    // Points are optional for Reading-only paths.
  }
}

/** Premium while the subscription is active and not past its end; a learner without one, or a failed read, stays FREE. */
async function refreshTier() {
  if (!hasAnyRole(session.roles, ['CUSTOMER'])) return
  try {
    const subscription = await accessApi.getMySubscription()
    const active = subscription?.status === 'ACTIVE'
      && (!subscription.endsAt || new Date(subscription.endsAt).getTime() > Date.now())
    session = { ...session, tier: active ? 'PREMIUM' : 'FREE' }
    emitChange()
  } catch {
    // The tier stays as it was; the server still checks the subscription on every Premium action.
  }
}

async function refreshAvatar() {
  try {
    const profile = await profileApi.getProfile()
    session = { ...session, avatarUrl: profile.avatarReference || null }
    emitChange()
  } catch {
    // The initials stand in for the avatar when the profile cannot be read.
  }
}

function applyUser(user: UserResponse) {
  session = {
    ...session,
    isLoggedIn: true,
    hydrated: true,
    userName: user.fullName || user.email.split('@')[0] || GUEST_SESSION.userName,
    email: user.email,
    userId: user.id,
    roles: user.roles.map((role) => role.name),
    hasPassword: user.hasPassword ?? true,
  }
  emitChange()
}

export function useAuthSession() {
  return useSyncExternalStore(subscribe, getSnapshot, () => GUEST_SESSION)
}

export function updateAuthUserProfile(updates: { userName?: string; email?: string; avatarUrl?: string | null }) {
  session = { ...session, ...updates }
  emitChange()
}

export function clearAuthSession() {
  window.dispatchEvent(new Event('study-session-ending'))
  clearAccessToken()
  session = { ...GUEST_SESSION, hydrated: true }
  emitChange()
}

/**
 * Restores the session when the app starts. With `onUnavailable`, a server that cannot answer leaves the session undecided
 * and reports it, instead of treating a signed-in learner as a guest.
 */
export async function hydrateAuthSession(onUnavailable?: () => void): Promise<boolean> {
  try {
    const restored = await tryRestoreSession()
    if (!restored) {
      session = { ...GUEST_SESSION, hydrated: true }
      emitChange()
      return false
    }
    const user = await authApi.me()
    applyUser(user)
    await Promise.all([refreshPoints(), refreshTier(), refreshAvatar()])
    return true
  } catch (error) {
    if (onUnavailable && isTemporaryFailure(error)) {
      onUnavailable()
      return false
    }
    clearAccessToken()
    session = { ...GUEST_SESSION, hydrated: true }
    emitChange()
    return false
  }
}

export async function loginWithAccessToken(accessToken: string) {
  setAccessToken(accessToken)
  const user = await authApi.me()
  applyUser(user)
  await Promise.all([refreshPoints(), refreshTier(), refreshAvatar()])
  return user
}

export async function loginWithPassword(email: string, password: string) {
  const tokens = await authApi.login({ email, password })
  return loginWithAccessToken(tokens.accessToken)
}

export async function loginWithGoogle(idToken: string) {
  const tokens = await authApi.googleLogin(idToken)
  return loginWithAccessToken(tokens.accessToken)
}

export async function registerWithPassword(input: {
  email: string
  password: string
  fullName: string
}) {
  await authApi.register(input)
  return loginWithPassword(input.email, input.password)
}

export async function logoutSession() {
  window.dispatchEvent(new Event('study-session-ending'))
  try {
    await authApi.logout()
  } catch {
    // Still clear local session if the network call fails.
  }
  clearAuthSession()
}

export async function reloadSessionPoints() {
  if (!session.isLoggedIn) return
  await Promise.all([refreshPoints(), refreshTier()])
}
