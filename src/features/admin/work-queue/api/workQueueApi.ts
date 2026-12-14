import { z } from 'zod'
import { cursorPageSchema, cursorSearchParams } from '../../lib/cursorPage'
import { apiRequest } from '@/lib/httpClient'
import { WORK_KINDS, WORK_STATUSES, workItemSchema, type WorkItem, type WorkKind, type WorkQueueName, type WorkStatus, type WorkUpdate } from '../types'
import type { PageResult } from '../../lib/useInfiniteList'

const BASE = '/api/learning/admin/work-items'

/** One queue (the examiners' unless told otherwise), optionally narrowed to one kind or one status. */
export async function listWorkItems(filter: { queue?: WorkQueueName; kind?: WorkKind; status?: WorkStatus | 'ACTIVE'; q?: string; page: number; size: number }, signal?: AbortSignal): Promise<PageResult<WorkItem>> {
  const params = new URLSearchParams({ queue: filter.queue ?? 'EXAMINER' })
  if (filter.q) params.set('q', filter.q)
  params.set('page', String(filter.page))
  params.set('size', String(filter.size))
  if (filter.kind) params.set('kind', z.enum(WORK_KINDS).parse(filter.kind))
  if (filter.status) params.set('status', filter.status === 'ACTIVE' ? 'ACTIVE' : z.enum(WORK_STATUSES).parse(filter.status))
  const pageSchema = z.object({ content: z.array(workItemSchema), page: z.number(), size: z.number(), totalElements: z.number(), totalPages: z.number() })
  return pageSchema.parse(await apiRequest<unknown>(`${BASE}?${params}`, { auth: true, signal }))
}

/** Takes, returns or finishes an item. Only the fields given are sent. */
export async function updateWorkItem(id: string, update: WorkUpdate): Promise<void> {
  const body: Record<string, string> = {}
  if (update.status) body.status = z.enum(WORK_STATUSES).parse(update.status)
  for (const key of ['action', 'result', 'note'] as const) {
    const value = update[key]?.trim()
    if (value) body[key] = value
  }
  await apiRequest<unknown>(`${BASE}/${z.guid().parse(id)}`, { auth: true, method: 'PATCH', body })
}

export async function searchWorkItems(filter: { queue?: WorkQueueName; kind?: WorkKind; status?: WorkStatus | 'ACTIVE'; q?: string }, cursor: string | null, signal: AbortSignal) {
  const params = cursorSearchParams({ ...filter, queue: filter.queue ?? 'EXAMINER', sort: 'CREATED_ASC' }, cursor, 25)
  return cursorPageSchema(workItemSchema).parse(await apiRequest<unknown>(`${BASE}/search?${params}`, { auth: true, signal }))
}
