import { fireEvent, render, screen, waitFor } from '@/test/render'
import { answerConfirm } from '@/test/confirm'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CommunityPage } from './CommunityPage'

const { communityApiMock, authSessionMock } = vi.hoisted(() => ({
  communityApiMock: {
    feed: vi.fn(),
    userPosts: vi.fn(),
    post: vi.fn(),
    profile: vi.fn(),
    relationship: vi.fn(),
    follows: vi.fn(),
    react: vi.fn(),
    removeReaction: vi.fn(),
    block: vi.fn(),
    follow: vi.fn(),
  },
  authSessionMock: vi.fn(),
}))

vi.mock('../api/communityApi', () => ({ communityApi: communityApiMock }))
vi.mock('@/features/auth/authSession', () => ({ useAuthSession: authSessionMock }))

const emptyPage = { content: [], nextCursor: null, hasNext: false, size: 10 }
const member = { id: 'member-1', displayName: 'Lan Nguyễn', bio: null, avatarUrl: null }
const post = {
  id: 'post-1',
  authorId: 'author-1',
  kind: 'TEMPLATE',
  body: '',
  createdAt: '2026-10-17T08:00:00Z',
  author: { id: 'author-1', displayName: 'Minh Trần' },
  share: { type: 'BADGE', code: 'STREAK_30', value: 30, achievedAt: '2026-10-17T07:00:00Z' },
  recentReactors: [],
  reactionCounts: { HEART: 0, CONGRATS: 0, CHEER: 0, FIRE: 0 },
  myReaction: null,
  followingAuthor: true,
}
const cardText = 'Đã đạt chuỗi 30 ngày học liên tiếp!'

function LocationStateProbe() {
  const location = useLocation()
  return <output data-testid="location-state">{JSON.stringify(location.state)}</output>
}

function renderCommunity(initialEntry: string | { pathname: string; state?: unknown }) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/community" element={<><CommunityPage /><LocationStateProbe /></>} />
        <Route path="/community/users/:userId" element={<CommunityPage />} />
        <Route path="/community/blocked" element={<p>Trang đã chặn</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('CommunityPage share feed and profile tabs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authSessionMock.mockReturnValue({ userName: 'Học viên', userId: 'current-user', roles: ['CUSTOMER'] })
    communityApiMock.feed.mockResolvedValue(emptyPage)
    communityApiMock.userPosts.mockResolvedValue(emptyPage)
    communityApiMock.profile.mockResolvedValue({ ...member, id: 'profile-1' })
    communityApiMock.relationship.mockResolvedValue({ following: false, followerCount: 0, followingCount: 0 })
    communityApiMock.follows.mockResolvedValue({ ...emptyPage, content: [member] })
    communityApiMock.react.mockResolvedValue({})
    communityApiMock.removeReaction.mockResolvedValue({})
    communityApiMock.block.mockResolvedValue(undefined)
    vi.stubGlobal('IntersectionObserver', class {
      observe() {}
      disconnect() {}
    })
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      disconnect() {}
      unobserve() {}
    })
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn(() => ({ matches: false })) })
    const canvasContext = { arc() {}, beginPath() {}, clearRect() {}, fill() {}, scale() {} }
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: vi.fn(() => canvasContext),
    })
    Object.defineProperty(window, 'requestAnimationFrame', { configurable: true, value: vi.fn(() => 1) })
    Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, value: vi.fn() })
  })

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share')
  })

  it('no longer offers writing, searching, categories, bookmarks or reports', async () => {
    communityApiMock.feed.mockResolvedValue({ ...emptyPage, content: [post] })
    renderCommunity('/community')
    await screen.findByText(cardText)

    expect(screen.queryByRole('button', { name: 'Tạo bài viết mới' })).not.toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(screen.queryByText('Tất cả chủ đề')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Đã lưu/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Báo cáo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Bình luận/ })).not.toBeInTheDocument()
  })

  it('tells a learner with an empty feed to earn and share achievements', async () => {
    renderCommunity('/community')
    expect(await screen.findByRole('heading', { name: 'Bảng tin đang chờ thành tích đầu tiên' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Xem huy hiệu của bạn' })).toHaveAttribute('href', '/overview?tab=achievements')
  })

  it('shows the transition once for a login navigation and clears its history state', async () => {
    renderCommunity({ pathname: '/community', state: { communityLoginTransition: true } })

    expect(await screen.findByTestId('community-sand-transition')).toHaveClass('community-sand-transition')
    await waitFor(() => expect(screen.getByTestId('location-state')).toHaveTextContent('null'))
  })

  it('does not show the transition for a direct community visit', () => {
    renderCommunity('/community')
    expect(document.querySelector('.community-sand-transition')).toBeNull()
  })

  it('skips the transition when reduced motion is enabled', () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn(() => ({ matches: true })) })
    renderCommunity({ pathname: '/community', state: { communityLoginTransition: true } })
    expect(document.querySelector('.community-sand-transition')).toBeNull()
  })

  it('loads the following feed and shows its empty state with follow suggestions', async () => {
    communityApiMock.feed.mockImplementation((_cursor: unknown, scope: string) =>
      Promise.resolve(scope === 'ALL' ? { ...emptyPage, content: [{ ...post, author: member, followingAuthor: false }] } : emptyPage),
    )

    renderCommunity('/community?tab=following')

    await waitFor(() => expect(communityApiMock.feed).toHaveBeenCalledWith(undefined, 'FOLLOWING'))
    expect(await screen.findByRole('heading', { name: 'Bạn chưa có thành tích nào từ người đang theo dõi' })).toBeInTheDocument()
    expect(screen.getByText('Thử theo dõi những học viên đang chia sẻ gần đây:')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Lan Nguyễn/ })).toBeInTheDocument()
  })

  it('renders following cards once when switching feed tabs back and forth', async () => {
    communityApiMock.feed.mockImplementation((_cursor: unknown, scope: string) =>
      Promise.resolve(scope === 'FOLLOWING' ? { ...emptyPage, content: [post] } : emptyPage),
    )

    renderCommunity('/community?tab=following')
    expect(await screen.findByText(cardText)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Tất cả' }))
    await waitFor(() => expect(communityApiMock.feed).toHaveBeenCalledWith(undefined, 'ALL'))
    fireEvent.click(screen.getByRole('link', { name: 'Đang theo dõi' }))
    await waitFor(() => expect(screen.getAllByText(cardText)).toHaveLength(1))
  })

  it('keeps following as a profile list tab when a userId is present', async () => {
    renderCommunity('/community/users/profile-1?tab=following')

    expect(await screen.findByRole('heading', { name: 'Đang theo dõi' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Lan Nguyễn/ })).toBeInTheDocument()
    await waitFor(() => expect(communityApiMock.follows).toHaveBeenCalledWith('profile-1', 'following'))
    expect(communityApiMock.feed).not.toHaveBeenCalled()
  })

  it('sets a cheer reaction optimistically and rolls back with an alert when the API fails', async () => {
    communityApiMock.feed.mockResolvedValue({ ...emptyPage, content: [post] })
    communityApiMock.react.mockRejectedValueOnce(new Error('Network error'))
    renderCommunity('/community')
    await screen.findByText(cardText)

    const cheer = screen.getByRole('button', { name: /Cố lên/ })
    fireEvent.click(cheer)

    expect(communityApiMock.react).toHaveBeenCalledWith('post-1', 'CHEER')
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể cập nhật cảm xúc.')
    await waitFor(() => expect(screen.getByRole('button', { name: /Cố lên/ })).toHaveAttribute('aria-pressed', 'false'))
  })

  it('switches the reaction and removes it when the active one is clicked again', async () => {
    communityApiMock.feed.mockResolvedValue({ ...emptyPage, content: [{ ...post, myReaction: 'HEART', reactionCounts: { HEART: 1, CONGRATS: 0, CHEER: 0, FIRE: 0 } }] })
    renderCommunity('/community')
    await screen.findByText(cardText)

    fireEvent.click(screen.getByRole('button', { name: /Đỉnh quá/ }))
    await waitFor(() => expect(communityApiMock.react).toHaveBeenCalledWith('post-1', 'FIRE'))
    expect(screen.getByRole('button', { name: 'Thích' })).toHaveTextContent('0')
    expect(screen.getByRole('button', { name: /Đỉnh quá/ })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: /Đỉnh quá/ }))
    await waitFor(() => expect(communityApiMock.removeReaction).toHaveBeenCalledWith('post-1', 'FIRE'))
    expect(screen.getByRole('button', { name: /Đỉnh quá/ })).toHaveAttribute('aria-pressed', 'false')
  })

  it('shares the card link with the system share sheet when it exists', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })
    communityApiMock.feed.mockResolvedValue({ ...emptyPage, content: [post] })
    renderCommunity('/community')
    await screen.findByText(cardText)

    fireEvent.click(screen.getByRole('button', { name: /Chia sẻ ra ngoài/ }))

    await waitFor(() => expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: `${window.location.origin}/community/posts/post-1` })))
  })

  it('copies the card link when the system share sheet is missing', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    communityApiMock.feed.mockResolvedValue({ ...emptyPage, content: [post] })
    renderCommunity('/community')
    await screen.findByText(cardText)

    fireEvent.click(screen.getByRole('button', { name: /Chia sẻ ra ngoài/ }))

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/community/posts/post-1`))
    expect(await screen.findByText('Đã sao chép liên kết')).toBeInTheDocument()
  })

  it('blocks a card author after confirmation and drops their cards from the feed', async () => {
    communityApiMock.feed.mockResolvedValue({ ...emptyPage, content: [post] })
    renderCommunity('/community')

    fireEvent.click(await screen.findByRole('button', { name: 'Chặn' }))
    expect((await answerConfirm(true)).textContent).toContain('Chặn Minh Trần?')

    await waitFor(() => expect(communityApiMock.block).toHaveBeenCalledWith('author-1'))
    await waitFor(() => expect(screen.queryByText(cardText)).not.toBeInTheDocument())
  })

  it('does not block when the confirmation is cancelled', async () => {
    renderCommunity('/community/users/profile-1')

    fireEvent.click(await screen.findByRole('button', { name: /Chặn/ }))
    await answerConfirm(false)

    expect(communityApiMock.block).not.toHaveBeenCalled()
  })
})
