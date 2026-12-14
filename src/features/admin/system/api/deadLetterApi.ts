import { z } from 'zod'
import { cursorPageSchema, cursorSearchParams } from '../../lib/cursorPage'
import { apiRequest } from '@/lib/httpClient'

/** The services that let an administrator replay failed messages, with what their queues carry and the path of each one's API. */
export const DEAD_LETTER_SERVICES = [
  { key: 'access', name: 'Access', scope: 'Gói, điểm', path: '/api/access/admin/dead-letters' },
  { key: 'assessment', name: 'Assessment', scope: 'Thi và chấm bài', path: '/api/assessments/admin/dead-letters' },
  { key: 'learning', name: 'Learning', scope: 'Học và chấm bài', path: '/api/learning/admin/dead-letters' },
  { key: 'notification', name: 'Notification', scope: 'Thông báo, email', path: '/api/notifications/admin/dead-letters' },
  // These four only consume account deletion; a stuck message leaves that service holding the deleted user's data.
  { key: 'content', name: 'Content', scope: 'Xóa tài khoản', path: '/api/content/admin/dead-letters' },
  { key: 'library', name: 'Library', scope: 'Xóa tài khoản', path: '/api/library/admin/dead-letters' },
  { key: 'community', name: 'Community', scope: 'Xóa tài khoản', path: '/api/community/admin/dead-letters' },
  { key: 'game', name: 'Game', scope: 'Xóa tài khoản', path: '/api/games/admin/dead-letters' },
] as const

export type DeadLetterService = (typeof DEAD_LETTER_SERVICES)[number]

const countsSchema = z.array(z.object({ deadLetterQueue: z.string(), queue: z.string(), messages: z.number() }))

export type DeadLetterCount = z.infer<typeof countsSchema>[number]
const replaySchema = z.object({ deadLetterQueue: z.string(), moved: z.number(), remaining: z.number() })

/** Where a failed message came from and why it is parked. The server never sends its content. */
const messagesSchema = z.array(z.object({
  messageId: z.string().nullable(),
  type: z.string().nullable(),
  routingKey: z.string().nullable(),
  attempts: z.number(),
  lastFailedAt: z.string().nullable(),
  failure: z.string().nullable(),
}))

export type DeadLetterMessage = z.infer<typeof messagesSchema>[number]

export async function peekDeadLetters(service: DeadLetterService, queue: string) {
  return messagesSchema.parse(await apiRequest<unknown>(`${service.path}/${encodeURIComponent(queue)}/messages`, { auth: true }))
}

export async function listDeadLetters(service: DeadLetterService, signal?: AbortSignal) {
  return countsSchema.parse(await apiRequest<unknown>(service.path, { auth: true, signal }))
}

export async function replayDeadLetters(service: DeadLetterService, queue: string) {
  return replaySchema.parse(await apiRequest<unknown>(`${service.path}/${encodeURIComponent(queue)}/replay`, { method: 'POST', auth: true }))
}

const queueMetadataSchema = z.object({ id: z.string(), service: z.enum(['access', 'assessment', 'learning', 'notification', 'content', 'library', 'community', 'game']),
  serviceName: z.string(), scope: z.string(), deadLetterQueue: z.string(), queue: z.string(), messages: z.number().nonnegative().nullable() })
export async function searchDeadLetterQueues(q: string, service: string, includeEmpty: boolean, sort: string, cursor: string | null, signal: AbortSignal) {
  return cursorPageSchema(queueMetadataSchema).and(z.object({ checkedAt: z.string(), partial: z.boolean(),
    unavailableServices: z.record(z.string(), z.string()), messageCounts: z.record(z.string(), z.number().nullable()) }))
    .parse(await apiRequest<unknown>(`/api/admin/system/dead-letter-queues/search?${cursorSearchParams({ q, service, includeEmpty, sort }, cursor)}`, { auth: true, signal }))
}
