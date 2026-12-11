import { z } from 'zod'

export interface CursorPage<T> {
  content: T[]
  size: number
  hasMore: boolean
  nextCursor: string | null
  totalElements: number | null
}

export function cursorPageSchema<T>(rowSchema: z.ZodType<T>) {
  return z.object({
    content: z.array(rowSchema),
    size: z.number().int().min(1).max(50),
    hasMore: z.boolean(),
    nextCursor: z.string().min(1).nullable(),
    totalElements: z.number().int().nonnegative().nullable(),
  }).refine((page) => page.hasMore === (page.nextCursor !== null)
    && page.content.length <= page.size && (!page.hasMore || page.content.length > 0),
  { message: 'Kết quả tải danh sách không hợp lệ.' })
}

export function cursorSearchParams(
  query: Record<string, string | number | boolean | null | undefined>,
  cursor: string | null,
  size = 20,
): URLSearchParams {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (key === 'cursor' || key === 'size' || key === 'includeTotal') continue
    if (value !== null && value !== undefined && value !== '') params.set(key, String(value))
  }
  params.set('size', String(size))
  params.set('includeTotal', String(cursor === null))
  if (cursor !== null) params.set('cursor', cursor)
  return params
}
