import { Link } from 'react-router-dom'
import { feedPathForScope, type FeedScope } from '../utils/feedNavigation'

type Props = { activeScope: FeedScope }

export function CommunityFeedTabs({ activeScope }: Props) {
  return <nav className="community-feed-tabs" aria-label="Loại bảng tin">
    <Link to={feedPathForScope('ALL')} aria-current={activeScope === 'ALL' ? 'page' : undefined}>Tất cả</Link>
    <Link to={feedPathForScope('FOLLOWING')} aria-current={activeScope === 'FOLLOWING' ? 'page' : undefined}>Đang theo dõi</Link>
  </nav>
}
