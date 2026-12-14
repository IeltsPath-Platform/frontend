import { z } from 'zod'
import { apiRequest } from '@/lib/httpClient'
import { cursorPageSchema, cursorSearchParams } from '../../lib/cursorPage'

export type ContentFilters = Record<string, string | number | boolean | readonly string[] | null | undefined>
export function contentSearchParams(filters: ContentFilters, cursor: string | null, size = 20) {
  const values = Object.fromEntries(Object.entries(filters)
    .filter(([, value]) => value !== '' && value !== undefined && value !== null)
    .map(([key, value]) => [key, Array.isArray(value) ? value.join(',') : value])) as Record<string, string | number | boolean>
  return cursorSearchParams(values, cursor, size)
}
export async function searchContent<T>(resource: string, schema: z.ZodType<T>, filters: ContentFilters, cursor: string | null, signal?: AbortSignal, size = 20) {
  return cursorPageSchema(schema).parse(await apiRequest<unknown>(`/api/content/admin/${resource}/search?${contentSearchParams(filters, cursor, size)}`, { auth: true, signal }))
}
export async function contentSummary(resource: string, filters: ContentFilters, signal?: AbortSignal) {
  return z.record(z.string(), z.record(z.string(), z.number())).parse(await apiRequest<unknown>(`/api/content/admin/${resource}/summary?${contentSearchParams(filters, null)}`, { auth: true, signal }))
}
