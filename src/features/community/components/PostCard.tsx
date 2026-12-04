import { useEffect, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { Ban, Share2 } from 'lucide-react'
import type { CommunityPost, PublicProfile } from '../api/communityApi'
import { describeShare } from '../lib/shareCardContent'
import { celebrate, celebrateTier, preloadSakuga, settle } from '@/lib/sakuga/sakugaEffects'
import { BadgeMedal } from './BadgeMedal'
import { CommunityAvatar } from './CommunityAvatar'
import { CommunityIcon } from './CommunityIcon'
import { badgeLook, TIER_NAMES } from '../lib/badgeTiers'
import {
  CHEER_REACTIONS,
  REACTION_META,
  formatRelativeTime,
  totalReactions,
  type ReactionType,
} from '../utils/communityFormat'

function Avatar({ person, className = '' }: { person?: PublicProfile | null; className?: string }) {
  return <CommunityAvatar name={person?.displayName ?? 'Học viên IELTSPath'} url={person?.avatarUrl} className={className} />
}

/** "<Tên> và nhiều người khác đã thích" with the avatars of the latest reactors. */
function ReactorsLine({ post }: { post: CommunityPost }) {
  const [first] = post.recentReactors
  if (!first) return null
  const others = totalReactions(post.reactionCounts) > 1
  return (
    <p className="community-reactors">
      <span className="community-reactors-avatars">
        {post.recentReactors.map((person) => <Avatar key={person.id} person={person} className="community-reactors-avatar" />)}
      </span>
      <span>{first.displayName}{others ? ' và nhiều người khác' : ''} đã thích</span>
    </p>
  )
}

export interface PostCardProps {
  post: CommunityPost
  currentUserId?: string | null
  /** Sets, switches or (when the viewer's own reaction is clicked again) removes the viewer's reaction. */
  onReaction: (post: CommunityPost, type: ReactionType) => void
  onFollowAuthor: (authorId: string, currentFollowing: boolean) => void
  /** Blocks the card's author; omitted where blocking is not offered. */
  onBlockAuthor?: (post: CommunityPost) => void
  onShareLink: (post: CommunityPost) => void
}

export function PostCard({ post, currentUserId, onReaction, onFollowAuthor, onBlockAuthor, onShareLink }: PostCardProps) {
  const isOwner = post.authorId === currentUserId
  const card = describeShare(post.share)
  const badge = post.share?.type === 'BADGE' ? badgeLook(post.share.code) : null
  const heart = REACTION_META.HEART
  const heartCount = post.reactionCounts.HEART ?? 0

  useEffect(() => { preloadSakuga() }, [])

  /** Giving a reaction pops its icon and throws an impact effect; taking it back only puffs. */
  const react = (event: MouseEvent<HTMLButtonElement>, type: ReactionType) => {
    const button = event.currentTarget
    if (post.myReaction === type) {
      settle(button)
    } else {
      const icon = button.querySelector('.community-reaction-icon')
      icon?.classList.remove('is-popping')
      void (icon as HTMLElement | null)?.offsetWidth // restart the pop when the same button is clicked again
      icon?.classList.add('is-popping')
      celebrate(button, type)
    }
    onReaction(post, type)
  }

  return (
    <article className="community-post community-share-post">
      <header className="community-post-author">
        <Avatar person={post.author} />
        <div className="community-post-author-meta">
          <Link to={`/community/users/${post.authorId}`} className="community-author-name">
            {post.author?.displayName ?? 'Học viên IELTSPath'}
          </Link>
          <time dateTime={post.createdAt} className="community-post-time">{formatRelativeTime(post.createdAt)}</time>
        </div>
        {!isOwner && (
          <button
            type="button"
            className="community-follow"
            aria-pressed={post.followingAuthor}
            onClick={() => onFollowAuthor(post.authorId, post.followingAuthor)}
          >
            {post.followingAuthor ? 'Đang theo dõi' : 'Theo dõi'}
          </button>
        )}
      </header>

      <div className={`community-share-card community-share-card--${card.tone}${badge ? ` is-tier-${badge.tier}` : ''}`}>
        <div className="community-share-copy">
          <p className="community-share-text">{card.text}</p>
          {badge ? <span className="community-share-tier">Huy hiệu {TIER_NAMES[badge.tier]}</span> : null}
        </div>
        <div className="community-share-art">
          {card.big ? <span className="community-share-big" aria-hidden="true">{card.big}</span> : null}
          {badge && post.share ? (
            <button type="button" className="community-share-medal" aria-label="Xem hiệu ứng huy hiệu" onClick={(event) => celebrateTier(event.currentTarget, badge.tier)}>
              <BadgeMedal code={post.share.code} size={58} plate={false} />
            </button>
          ) : <CommunityIcon name={card.icon} size={52} className="community-share-icon" />}
        </div>
      </div>

      <ReactorsLine post={post} />

      <footer className="community-post-footer">
        <button
          type="button"
          className={`community-action-btn community-heart-btn${post.myReaction === 'HEART' ? ' is-active' : ''}`}
          aria-pressed={post.myReaction === 'HEART'}
          aria-label={heart.label}
          onClick={(event) => react(event, 'HEART')}
        >
          <CommunityIcon name={heart.icon} size={20} className="community-reaction-icon" />
          <span className="community-btn-count">{heartCount}</span>
        </button>
        {CHEER_REACTIONS.map((type) => {
          const meta = REACTION_META[type]
          const count = post.reactionCounts[type] ?? 0
          return (
            <button
              key={type}
              type="button"
              className={`community-action-btn community-cheer-btn${post.myReaction === type ? ' is-active' : ''}`}
              aria-pressed={post.myReaction === type}
              onClick={(event) => react(event, type)}
            >
              <CommunityIcon name={meta.icon} size={18} className="community-reaction-icon" /> {meta.label}
              {count > 0 && <span className="community-btn-count">{count}</span>}
            </button>
          )
        })}
        <button type="button" className="community-action-btn community-share-btn" onClick={() => onShareLink(post)}>
          <Share2 size={16} aria-hidden="true" />
          <span className="community-btn-text">Chia sẻ ra ngoài</span>
        </button>
        {!isOwner && onBlockAuthor && (
          <button type="button" className="community-action-btn community-report-btn" onClick={() => onBlockAuthor(post)}>
            <Ban size={16} aria-hidden="true" />
            <span className="community-btn-text">Chặn</span>
          </button>
        )}
      </footer>
    </article>
  )
}
