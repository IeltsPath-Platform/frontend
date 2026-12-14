import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'

export function ContentListFooter({ list, noun, autoLoad = true }: { list: {
  items: readonly unknown[]; total: number | null; hasMore: boolean; loadingMore: boolean; moreError: string | null
  loadMore: () => void; retryMore: () => void; key?: string
}; noun: string; autoLoad?: boolean }) {
  return <><InfiniteCount items={list.items.length} total={list.total} noun={noun} />
    <InfiniteSentinel itemCount={list.items.length} hasMore={list.hasMore} loadingMore={list.loadingMore} moreError={list.moreError}
      onReachEnd={list.loadMore} onRetry={list.retryMore} resetKey={list.key ?? noun} noun={noun} autoLoad={autoLoad} /></>
}
