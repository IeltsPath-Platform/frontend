import { apiRequest } from '@/lib/httpClient'
import { loginHistoryPageSchema, type LoginHistoryPage } from '../loginHistoryTypes'
import { loginAttemptSchema } from '../loginHistoryTypes'
import { cursorPageSchema, cursorSearchParams } from '../../lib/cursorPage'

export async function searchLoginHistory(userId: string, filter: { q?: string; success?: boolean; from?: string; to?: string }, cursor: string | null, signal?: AbortSignal) {
  return cursorPageSchema(loginAttemptSchema).parse(await apiRequest<unknown>(`/api/users/admin/users/${encodeURIComponent(userId)}/login-history/search?${cursorSearchParams(filter, cursor)}`, { auth: true, signal }))
}

export async function listLoginHistory(userId: string, page: number, size: number, signal?: AbortSignal): Promise<LoginHistoryPage> {
  const query = new URLSearchParams({ page: String(page), size: String(size) })
  return loginHistoryPageSchema.parse(
    await apiRequest<unknown>(`/api/users/${encodeURIComponent(userId)}/login-history?${query}`, { auth: true, signal }),
  )
}
