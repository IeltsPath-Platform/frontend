export type FeedScope = 'ALL' | 'FOLLOWING'

export function feedPathForScope(scope: FeedScope): string {
  return scope === 'FOLLOWING' ? '/community?tab=following' : '/community'
}
