import { useEffect, useState } from 'react'
import type { z } from 'zod'
import { useCursorList } from '../../lib/useCursorList'
import { searchContent, type ContentFilters } from '../api/contentSearchApi'

export function useContentList<T>(resource: string, schema: z.ZodType<T>, filters: ContentFilters = {}, options?: { getId?: (row: T) => string; enabled?: boolean; size?: number }) {
  const key = JSON.stringify([resource, filters, options?.enabled])
  const list = useCursorList(key, (cursor, signal) => options?.enabled === false
    ? Promise.resolve({ content: [], size: 20, hasMore: false, nextCursor: null, totalElements: 0 })
    : searchContent(resource, schema, filters, cursor, signal, options?.size), options)
  return { ...list, key, data: list.status === 'success' ? list.items : null }
}

export function useContentSearchText(text: string) {
  const [query, setQuery] = useState(text)
  useEffect(() => { const timer = window.setTimeout(() => setQuery(text.trim()), 300); return () => window.clearTimeout(timer) }, [text])
  return query
}
