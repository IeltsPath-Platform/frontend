import type { CursorPage } from '@/features/admin/lib/cursorPage'

/** Explicit page metadata keeps first-page totals separate from continuation rows. */
export function cursorPage<T>(content: T[], overrides: Partial<Omit<CursorPage<T>, 'content'>> = {}): CursorPage<T> {
  return { content, size: 20, hasMore: false, nextCursor: null, totalElements: content.length, ...overrides }
}
