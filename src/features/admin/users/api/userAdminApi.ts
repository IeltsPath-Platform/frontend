import { z } from 'zod'
import { apiRequest } from '@/lib/httpClient'
import { authEventPageSchema, userSchema, userStatsSchema, type CreateUserInput, type LockReason, type User, type UserStats, type UserStatus } from '../types'
import type { PageResult } from '../../lib/useInfiniteList'
import { cursorPageSchema, cursorSearchParams } from '../../lib/cursorPage'

const BASE = '/api/users'

export async function searchUsers(filter: { role?: string; status?: string; q?: string; sort?: string }, cursor: string | null, signal?: AbortSignal) {
  return cursorPageSchema(userSchema).parse(await apiRequest<unknown>(`${BASE}/admin/users/search?${cursorSearchParams({ ...filter, excludeSelf: true }, cursor)}`, { auth: true, signal }))
}

export async function searchAuthEvents(userId: string, filter: { q?: string; eventType?: string; from?: string; to?: string }, cursor: string | null, signal?: AbortSignal) {
  return cursorPageSchema(authEventPageSchema.shape.items.element).parse(await apiRequest<unknown>(`${BASE}/admin/users/${encodeURIComponent(userId)}/auth-events/search?${cursorSearchParams(filter, cursor)}`, { auth: true, signal }))
}

const userPageSchema = z.object({ content: z.array(userSchema), page: z.number(), size: z.number(), totalElements: z.number(), totalPages: z.number() })

export async function listUsers(filter: { page: number; size: number; role?: string; status?: string; search?: string }, signal?: AbortSignal): Promise<PageResult<User>> {
  // The signed-in administrator manages their own account from their profile, so the server leaves it out.
  const params = new URLSearchParams({ page: String(filter.page), size: String(filter.size), excludeSelf: 'true' })
  if (filter.role) params.set('role', filter.role)
  if (filter.status) params.set('status', filter.status)
  if (filter.search) params.set('search', filter.search)
  return userPageSchema.parse(await apiRequest<unknown>(`${BASE}?${params}`, { auth: true, signal }))
}

export async function fetchUserStats(signal?: AbortSignal): Promise<UserStats> {
  return userStatsSchema.parse(await apiRequest<unknown>(`${BASE}/admin/stats`, { auth: true, signal }))
}

export async function listAuthEvents(userId: string, page: number, size: number, signal?: AbortSignal) {
  const query = new URLSearchParams({ page: String(page), size: String(size) })
  return authEventPageSchema.parse(await apiRequest<unknown>(`${BASE}/${encodeURIComponent(userId)}/auth-events?${query}`, { auth: true, signal }))
}

/** The signed-in account, with `rootAdmin`. */
export async function getMyAccount(signal?: AbortSignal): Promise<User> {
  return userSchema.parse(await apiRequest<unknown>(`${BASE}/me`, { auth: true, signal }))
}

export async function createUser(input: CreateUserInput): Promise<User> {
  return userSchema.parse(await apiRequest<unknown>(BASE, { method: 'POST', auth: true, body: input }))
}

export async function updateUserRoles(id: string, roles: string[]): Promise<User> {
  return userSchema.parse(await apiRequest<unknown>(`${BASE}/${id}/roles`, { method: 'PUT', auth: true, body: { roles } }))
}

export async function updateUserStatus(id: string, status: UserStatus, lockReason?: LockReason): Promise<User> {
  return userSchema.parse(await apiRequest<unknown>(`${BASE}/${id}/status`, { method: 'PUT', auth: true, body: { status, lockReason } }))
}

export async function resetUserPassword(id: string, newPassword: string): Promise<void> {
  await apiRequest<unknown>(`${BASE}/${id}/password`, { method: 'PUT', auth: true, body: { newPassword } })
}
