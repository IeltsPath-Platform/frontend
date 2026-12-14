import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { useAuthSession } from '@/features/auth/authSession'
import { adminErrorCode, adminErrorMessage, isAbort } from './adminErrors'
import type { CursorPage } from './cursorPage'
import type { InfiniteList, InfiniteListOptions } from './useInfiniteList'

export type { CursorPage } from './cursorPage'

interface CursorState<T> {
  key: string
  items: T[]
  nextCursor: string | null
  total: number | null
  hasMore: boolean
  status: 'loading' | 'success' | 'error'
  error: string | null
  loadingMore: boolean
  moreError: string | null
  restartRequired: boolean
}

function emptyState<T>(key: string): CursorState<T> {
  return { key, items: [], nextCursor: null, total: null, hasMore: false, status: 'loading', error: null, loadingMore: false, moreError: null, restartRequired: false }
}

function defaultId<T>(item: T): string {
  return String((item as { id: string }).id)
}

function mergeRows<T>(existing: T[], incoming: T[], getId: (row: T) => string): T[] {
  const rows = new Map(existing.map((row) => [getId(row), row]))
  for (const row of incoming) rows.set(getId(row), row)
  return [...rows.values()]
}

/** Keeps server continuation keys with the query and identity that produced them. */
export function useCursorList<T>(
  queryKey: string,
  load: (cursor: string | null, signal: AbortSignal) => Promise<CursorPage<T>>,
  options: InfiniteListOptions<T> = {},
): InfiniteList<T> {
  const session = useAuthSession()
  const key = JSON.stringify([session.userId, [...session.roles].sort(), queryKey])
  const getId = options.getId ?? defaultId<T>
  const getIdRef = useRef(getId)
  useLayoutEffect(() => { getIdRef.current = getId }, [getId])
  const [state, setState] = useState<CursorState<T>>(() => emptyState(key))
  const [version, setVersion] = useState(0)
  const stateRef = useRef(state)
  const generation = useRef(0)
  const firstRequest = useRef<AbortController | null>(null)
  const moreRequest = useRef<AbortController | null>(null)
  const loadFirst = useEffectEvent(load)
  useLayoutEffect(() => { stateRef.current = state }, [state])

  if (state.key !== key) setState(emptyState(key))

  useEffect(() => {
    const controller = new AbortController()
    const currentGeneration = generation.current
    firstRequest.current = controller
    loadFirst(null, controller.signal).then((result) => {
      if (controller.signal.aborted || generation.current !== currentGeneration) return
      if (firstRequest.current === controller) firstRequest.current = null
      setState((previous) => previous.key !== key ? previous : {
        key, items: mergeRows([], result.content, getIdRef.current), nextCursor: result.nextCursor,
        total: result.totalElements, hasMore: result.hasMore, status: 'success', error: null,
        loadingMore: false, moreError: null, restartRequired: false,
      })
    }, (reason: unknown) => {
      if (controller.signal.aborted || isAbort(reason) || generation.current !== currentGeneration) return
      if (firstRequest.current === controller) firstRequest.current = null
      setState((previous) => previous.key !== key ? previous : {
        ...previous, status: 'error', error: adminErrorMessage(reason), loadingMore: false,
      })
    })
    return () => {
      controller.abort()
      if (firstRequest.current === controller) firstRequest.current = null
      moreRequest.current?.abort()
      moreRequest.current = null
    }
  }, [key, version])

  const loadMore = useCallback(() => {
    const current = stateRef.current
    if (current.key !== key || current.status !== 'success' || !current.hasMore || !current.nextCursor) return
    if (firstRequest.current || moreRequest.current) return
    const controller = new AbortController()
    const currentGeneration = generation.current
    const cursor = current.nextCursor
    moreRequest.current = controller
    setState((previous) => previous.key === key ? { ...previous, loadingMore: true, moreError: null } : previous)

    load(cursor, controller.signal).then((result) => {
      if (controller.signal.aborted || generation.current !== currentGeneration) return
      if (result.hasMore && result.nextCursor === cursor) {
        setState((previous) => previous.key !== key ? previous : {
          ...previous, loadingMore: false, restartRequired: true,
          moreError: 'Mốc tải thêm không thay đổi. Bấm Thử lại để tải lại danh sách từ đầu.',
        })
        return
      }
      setState((previous) => previous.key !== key ? previous : {
        ...previous, items: mergeRows(previous.items, result.content, getIdRef.current), nextCursor: result.nextCursor,
        total: result.totalElements ?? previous.total, hasMore: result.hasMore,
        loadingMore: false, moreError: null, restartRequired: false,
      })
    }).catch((reason: unknown) => {
      if (controller.signal.aborted || isAbort(reason) || generation.current !== currentGeneration) return
      const code = adminErrorCode(reason)
      setState((previous) => previous.key === key ? {
        ...previous, loadingMore: false, moreError: adminErrorMessage(reason),
        restartRequired: code === 'CURSOR_EXPIRED' || code === 'INVALID_CURSOR',
      } : previous)
    }).finally(() => {
      if (moreRequest.current === controller) moreRequest.current = null
    })
  }, [key, load])

  const reset = useCallback((keepRows: boolean) => {
    generation.current += 1
    firstRequest.current?.abort()
    moreRequest.current?.abort()
    firstRequest.current = null
    moreRequest.current = null
    setState((previous) => keepRows && previous.key === key && previous.items.length > 0
      ? { ...previous, nextCursor: null, hasMore: false, loadingMore: false, moreError: null, error: null, restartRequired: false }
      : emptyState(key))
    setVersion((value) => value + 1)
  }, [key])
  const reload = useCallback(() => reset(false), [reset])
  const refresh = useCallback(() => reset(true), [reset])
  const retryMore = useCallback(() => {
    if (stateRef.current.restartRequired) reload()
    else loadMore()
  }, [loadMore, reload])
  const current = state.key === key ? state : emptyState<T>(key)
  return {
    items: current.items, total: current.total, status: current.status, error: current.error,
    loadingMore: current.loadingMore, moreError: current.moreError, hasMore: current.hasMore,
    loadMore, retryMore, reload, refresh,
  }
}
