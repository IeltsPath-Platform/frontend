import type { InfiniteList } from '@/features/admin/lib/useInfiniteList'
import { InfiniteCount, InfiniteSentinel } from '@/features/admin/components/InfiniteSentinel'
export function CursorFooter<T>({ list, resetKey, noun }: { list: InfiniteList<T>; resetKey: string; noun: string }) {
  return <><InfiniteCount items={list.items.length} total={list.total} noun={noun} /><InfiniteSentinel hasMore={list.hasMore} itemCount={list.items.length} loadingMore={list.loadingMore} moreError={list.moreError} noun={noun} onReachEnd={list.loadMore} onRetry={list.retryMore} resetKey={resetKey} /></>
}
