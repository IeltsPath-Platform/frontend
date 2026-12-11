import type { ReactNode } from 'react'
import type { InfiniteList } from '@/features/admin/lib/useInfiniteList'
import { AdminError, AdminLoading } from '@/features/admin/components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '@/features/admin/components/InfiniteSentinel'

export function CursorListState<T>({ list, label, noun, resetKey, children }: {
  list: InfiniteList<T>; label: string; noun: string; resetKey: string; children: (rows: T[]) => ReactNode
}) {
  if (list.status === 'loading' && list.items.length === 0) return <AdminLoading label={label} />
  if (list.status === 'error') return <AdminError message={list.error ?? 'Không tải được danh sách.'} onRetry={list.reload} />
  return <><InfiniteCount items={list.items.length} total={list.total} noun={noun} />{children(list.items)}<InfiniteSentinel hasMore={list.hasMore} itemCount={list.items.length} loadingMore={list.loadingMore} moreError={list.moreError} noun={noun} onReachEnd={list.loadMore} onRetry={list.retryMore} resetKey={resetKey} /></>
}
