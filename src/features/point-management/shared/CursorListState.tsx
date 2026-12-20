import type { ReactNode } from 'react'
import type { InfiniteList } from '@/features/admin/lib/useInfiniteList'
import { AdminEmpty, AdminError, AdminLoading } from '@/features/admin/components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '@/features/admin/components/InfiniteSentinel'

/** A list as every admin page shows it: loading, failed, empty, or the rows between their count and the load-more line. */
export function CursorListState<T>({ list, label, noun, resetKey, children, empty, quiet = false }: {
  list: InfiniteList<T>
  label: string
  noun: string
  resetKey: string
  children: (rows: T[]) => ReactNode
  /** Shown instead of the rows when the list is empty; a plain sentence when left out. */
  empty?: ReactNode
  /** For a chart or a handful of rows: no row counts unless there is more to load. */
  quiet?: boolean
}) {
  if (list.status === 'loading' && list.items.length === 0) return <AdminLoading label={label} />
  if (list.status === 'error') return <AdminError message={list.error ?? 'Không tải được danh sách.'} onRetry={list.reload} />
  if (list.items.length === 0) return <>{empty ?? <AdminEmpty title={`Chưa có ${noun} nào`} />}</>
  const counted = !quiet || list.hasMore || Boolean(list.moreError)
  return (
    <>
      {counted ? <InfiniteCount items={list.items.length} noun={noun} total={list.total} /> : null}
      {children(list.items)}
      {counted ? (
        <InfiniteSentinel
          hasMore={list.hasMore}
          itemCount={list.items.length}
          loadingMore={list.loadingMore}
          moreError={list.moreError}
          noun={noun}
          onReachEnd={list.loadMore}
          onRetry={list.retryMore}
          resetKey={resetKey}
        />
      ) : null}
    </>
  )
}
