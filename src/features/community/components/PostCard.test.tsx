import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { PostCard, type PostCardProps } from './PostCard'
import type { CommunityPost } from '../api/communityApi'

const author = { id: '00000000-0000-0000-0000-000000000002', displayName: 'Thành viên IELTS' }
const basePost: CommunityPost = {
  id: '00000000-0000-0000-0000-000000000001',
  authorId: author.id,
  kind: 'TEMPLATE',
  body: '',
  createdAt: '2026-10-18T10:00:00Z',
  author,
  share: { type: 'BADGE', code: 'STREAK_30', value: 30, achievedAt: '2026-10-18T09:00:00Z' },
  recentReactors: [],
  reactionCounts: { HEART: 5, CONGRATS: 0, CHEER: 2, FIRE: 0 },
  myReaction: null,
  followingAuthor: false,
}

function renderCard(post: CommunityPost, handlers: Partial<PostCardProps> = {}, currentUserId = 'viewer') {
  const props = { onReaction: vi.fn(), onFollowAuthor: vi.fn(), onBlockAuthor: vi.fn(), onShareLink: vi.fn(), ...handlers }
  render(<MemoryRouter><PostCard post={post} currentUserId={currentUserId} {...props} /></MemoryRouter>)
  return props
}

describe('PostCard share card', () => {
  it('renders the achievement sentence, the author and the heart count', () => {
    renderCard(basePost)
    expect(screen.getByText('Đã đạt chuỗi 30 ngày học liên tiếp!')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Thành viên IELTS' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Thích' })).toHaveTextContent('5')
  })

  it('shows a generic card for an unknown code', () => {
    renderCard({ ...basePost, share: { type: 'BADGE', code: 'NEW_ONE', value: null } })
    expect(screen.getByText('Đạt thành tích mới!')).toBeInTheDocument()
  })

  it('highlights the viewer reaction and passes the clicked type', () => {
    const { onReaction } = renderCard({ ...basePost, myReaction: 'CHEER' })
    expect(screen.getByRole('button', { name: /Cố lên/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Thích' })).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(screen.getByRole('button', { name: /Cố lên/ }))
    fireEvent.click(screen.getByRole('button', { name: /Chúc mừng/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Thích' }))
    expect(onReaction).toHaveBeenNthCalledWith(1, expect.anything(), 'CHEER')
    expect(onReaction).toHaveBeenNthCalledWith(2, expect.anything(), 'CONGRATS')
    expect(onReaction).toHaveBeenNthCalledWith(3, expect.anything(), 'HEART')
  })

  it('lists the latest reactors', () => {
    renderCard({ ...basePost, recentReactors: [{ id: '00000000-0000-0000-0000-000000000009', displayName: 'Lan' }] })
    expect(screen.getByText('Lan và nhiều người khác đã thích')).toBeInTheDocument()
  })

  it('offers the external share, and no follow or block on the viewer own card', () => {
    const { onShareLink } = renderCard(basePost, {}, author.id)
    fireEvent.click(screen.getByRole('button', { name: /Chia sẻ ra ngoài/ }))
    expect(onShareLink).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Theo dõi' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Chặn' })).not.toBeInTheDocument()
  })
})
