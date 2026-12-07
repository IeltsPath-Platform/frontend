import { z } from 'zod'
import { apiRequest } from '@/lib/httpClient'

/** The services that let an administrator replay failed messages, with the path of each one's API. */
export const DEAD_LETTER_SERVICES = [
  { key: 'access', label: 'Access (gói, điểm)', path: '/api/access/admin/dead-letters' },
  { key: 'learning', label: 'Learning (học và chấm bài)', path: '/api/learning/admin/dead-letters' },
  { key: 'notification', label: 'Notification (thông báo, email)', path: '/api/notifications/admin/dead-letters' },
] as const

export type DeadLetterService = (typeof DEAD_LETTER_SERVICES)[number]

const countsSchema = z.array(z.object({ deadLetterQueue: z.string(), queue: z.string(), messages: z.number() }))
const replaySchema = z.object({ deadLetterQueue: z.string(), moved: z.number(), remaining: z.number() })

export async function listDeadLetters(service: DeadLetterService, signal?: AbortSignal) {
  return countsSchema.parse(await apiRequest<unknown>(service.path, { auth: true, signal }))
}

export async function replayDeadLetters(service: DeadLetterService, queue: string) {
  return replaySchema.parse(await apiRequest<unknown>(`${service.path}/${encodeURIComponent(queue)}/replay`, { method: 'POST', auth: true }))
}
