import type { ReactNode } from 'react'
import type { InfiniteList } from '@/features/admin/lib/useInfiniteList'
import { AdminError, AdminLoading } from '@/features/admin/components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '@/features/admin/components/InfiniteSentinel'

export function CursorListState<T>({ list, label, noun, resetKey, children, heading, quiet = false }: {
  list: InfiniteList<T>; label: string; noun: string; resetKey: string; children: (rows: T[]) => ReactNode
  /** A card title, kept above the row count. */
  heading?: ReactNode
  /** For a handful of tiles or a chart: no row counts unless there is more to load. */
  quiet?: boolean
}) {
  if (list.status === 'loading' && list.items.length === 0) return <>{heading}<AdminLoading label={label} /></>
  if (list.status === 'error') return <>{heading}<AdminError message={list.error ?? 'Không tải được danh sách.'} onRetry={list.reload} /></>
  const footer = !quiet || list.hasMore || Boolean(list.moreError)
  return <>{heading}{quiet && !list.hasMore ? null : <InfiniteCount items={list.items.length} total={list.total} noun={noun} />}{children(list.items)}{footer ? <InfiniteSentinel hasMore={list.hasMore} itemCount={list.items.length} loadingMore={list.loadingMore} moreError={list.moreError} noun={noun} onReachEnd={list.loadMore} onRetry={list.retryMore} resetKey={resetKey} /> : null}</>
}
