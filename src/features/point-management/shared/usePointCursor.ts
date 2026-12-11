import { useCursorList } from '@/features/admin/lib/useCursorList'
import type { CursorPage } from '@/features/admin/lib/cursorPage'
import type { InfiniteListOptions } from '@/features/admin/lib/useInfiniteList'

/** Keeps the existing table render contract while requests and continuation stay cursor based. */
export function usePointCursor<T>(key: string, load: (cursor: string | null, signal: AbortSignal) => Promise<CursorPage<T>>, options?: InfiniteListOptions<T>) {
  const list = useCursorList(key, load, options)
  return { ...list, data: { items: list.items, content: list.items, total: list.total ?? 0, totalElements: list.total ?? 0 } }
}
