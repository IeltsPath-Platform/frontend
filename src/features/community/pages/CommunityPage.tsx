import { useCallback, useEffect, useRef, useState } from 'react'
import { Ban, Lightbulb, Users } from 'lucide-react'
import { useToast } from '@/components/toast/toastContext'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { OwlHero } from '@/components/OwlHero'
import { SiteNavbar } from '@/components/SiteNavbar'
import { useConfirmDialog } from '@/lib/useConfirmDialog'
import { useAuthSession } from '@/features/auth/authSession'
import { HttpError } from '@/lib/httpClient'
import { communityApi, type CommunityPost, type PublicProfile } from '../api/communityApi'
import { CommunityFeedTabs } from '../components/CommunityFeedTabs'
import { CommunityOwlBanner } from '../components/CommunityOwlBanner'
import { PostCard } from '../components/PostCard'
import { FeedSkeleton } from '../components/FeedSkeleton'
import { SandTransition } from '../components/SandTransition'
import type { ReactionType } from '../utils/communityFormat'
import './community.css'
import { Spinner } from '@/components/loading/Loading'

function logCommunityFailure(operation: string, error: unknown) {
  const details = error instanceof HttpError
    ? { cause: error.isNetworkError ? 'network' : 'http', status: error.status, code: error.code }
    : { cause: error instanceof Error ? error.name : 'unknown' }
  console.error(`[community] ${operation} failed`, details)
}

export function CommunityPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { postId, userId } = useParams()
  const [search] = useSearchParams()
  const isFollowingFeed = !userId && search.get('tab') === 'following'
  const requestedProfileTab = search.get('tab')
  const profileTab = userId && (requestedProfileTab === 'followers' || requestedProfileTab === 'following')
    ? requestedProfileTab
    : 'posts'

  const { userName, userId: currentUserId } = useAuthSession()
  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [followSuggestions, setFollowSuggestions] = useState<PublicProfile[]>([])
  const [cursor, setCursor] = useState<string | undefined>()
  const [hasNext, setHasNext] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { confirm, confirmDialog } = useConfirmDialog()
  const { toast } = useToast()
  const [profile, setProfile] = useState<PublicProfile | null>(null)
  const [profilePeople, setProfilePeople] = useState<PublicProfile[]>([])
  const [profilePeopleCursor, setProfilePeopleCursor] = useState<string | undefined>()
  const [profilePeopleHasNext, setProfilePeopleHasNext] = useState(false)
  const [showSandTransition, setShowSandTransition] = useState(() => {
    const navigationState = location.state as { communityLoginTransition?: boolean } | null
    return Boolean(navigationState?.communityLoginTransition)
      && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  })
  const [relationship, setRelationship] = useState<{ following: boolean; followerCount: number; followingCount: number } | null>(null)
  const observerRef = useRef<HTMLDivElement>(null)
  const loadRef = useRef<(resetList?: boolean) => Promise<void>>(async () => undefined)
  const loadingRef = useRef(false)

  useEffect(() => {
    const navigationState = location.state as { communityLoginTransition?: boolean } | null
    if (!navigationState?.communityLoginTransition) return

    navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state: null })
  }, [location.hash, location.pathname, location.search, location.state, navigate])

  const completeSandTransition = useCallback(() => setShowSandTransition(false), [])

  const scopeKey = `${postId ?? 'feed'}:${userId ?? 'all'}:${profileTab}:${isFollowingFeed ? 'following' : 'all'}`
  const activeScopeRef = useRef(scopeKey)
  const profilePeopleScope = `${userId ?? ''}:${profileTab}`
  const profilePeopleScopeRef = useRef(profilePeopleScope)

  // Load Feed Data
  const load = useCallback(async (resetList = false) => {
    if (activeScopeRef.current !== scopeKey || loadingRef.current || (!hasNext && !resetList)) return
    loadingRef.current = true
    setLoading(true)
    setError('')
    try {
      const currentCursor = resetList ? undefined : cursor
      if (userId && profileTab !== 'posts') return
      const page = userId
        ? await communityApi.userPosts(userId, currentCursor)
        : await communityApi.feed(currentCursor, isFollowingFeed ? 'FOLLOWING' : 'ALL')
      if (activeScopeRef.current !== scopeKey) return
      setPosts((current) => (resetList ? page.content : [...current, ...page.content.filter((post) => !current.some((item) => item.id === post.id))]))
      setCursor(page.nextCursor ?? undefined)
      setHasNext(page.hasNext)
    } catch (error) {
      logCommunityFailure('feed.load', error)
      if (activeScopeRef.current === scopeKey) {
        setError('Không thể tải bảng tin. Kiểm tra kết nối rồi thử lại.')
      }
    } finally {
      if (activeScopeRef.current === scopeKey) {
        loadingRef.current = false
        setLoading(false)
      }
    }
  }, [cursor, hasNext, isFollowingFeed, profileTab, scopeKey, userId])

  useEffect(() => {
    loadRef.current = load
  }, [load])

  useEffect(() => {
    activeScopeRef.current = scopeKey
    loadingRef.current = false
    queueMicrotask(() => {
      if (activeScopeRef.current !== scopeKey) return
      setLoading(false)
      setError('')
      setPosts([])
      setFollowSuggestions([])
      setCursor(undefined)
      setHasNext(true)
      if (!postId && profileTab === 'posts') void loadRef.current(true)
    })
  }, [scopeKey, postId, profileTab])

  // Gợi ý theo dõi khi feed following trống
  useEffect(() => {
    if (!isFollowingFeed || loading || posts.length > 0 || error) return
    let active = true
    void communityApi
      .feed(undefined, 'ALL')
      .then((page) => {
        if (!active) return
        const seen = new Set<string>()
        const suggestions = page.content
          .flatMap((post) => {
            const person = post.author
            if (!person || person.id === currentUserId || post.followingAuthor || seen.has(person.id)) {
              return []
            }
            seen.add(person.id)
            return [person]
          })
          .slice(0, 4)
        setFollowSuggestions(suggestions)
      })
      .catch((error: unknown) => {
        logCommunityFailure('feed.suggestions', error)
        if (active) setFollowSuggestions([])
      })
    return () => {
      active = false
    }
  }, [currentUserId, error, isFollowingFeed, loading, posts.length])

  // Infinite Scroll Sentinel
  useEffect(() => {
    if (postId || profileTab !== 'posts') return
    const node = observerRef.current
    if (!node) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void load()
      },
      { rootMargin: '240px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [load, postId, profileTab])

  // Single post load
  useEffect(() => {
    if (!postId) return
    void communityApi
      .post(postId)
      .then((post) => setPosts([post]))
      .catch((error: unknown) => {
        logCommunityFailure('post.load', error)
        setError('Không thể tải thành tích này.')
      })
  }, [postId])

  // User profile load
  useEffect(() => {
    if (!userId) return
    void Promise.all([communityApi.profile(userId), communityApi.relationship(userId)])
      .then(([person, relation]) => {
        setProfile(person)
        setRelationship(relation)
      })
      .catch((error: unknown) => {
        logCommunityFailure('profile.load', error)
        setError('Không thể tải hồ sơ học viên.')
      })
  }, [userId])

  // Profile followers / following list
  const loadProfilePeople = useCallback(async (resetList = false) => {
    if (!userId || profileTab === 'posts') return
    const requestScope = profilePeopleScope
    try {
      const page = await communityApi.follows(userId, profileTab, resetList ? undefined : profilePeopleCursor)
      if (profilePeopleScopeRef.current !== requestScope) return
      setProfilePeople((current) => (resetList ? page.content : [...current, ...page.content.filter((person) => !current.some((item) => item.id === person.id))]))
      setProfilePeopleCursor(page.nextCursor ?? undefined)
      setProfilePeopleHasNext(page.hasNext)
    } catch (error) {
      logCommunityFailure('profile.followers.load', error)
      if (profilePeopleScopeRef.current === requestScope) {
        setError('Không thể tải danh sách học viên.')
      }
    }
  }, [profilePeopleCursor, profilePeopleScope, profileTab, userId])

  useEffect(() => {
    profilePeopleScopeRef.current = profilePeopleScope
    queueMicrotask(() => {
      if (profilePeopleScopeRef.current !== profilePeopleScope) return
      setProfilePeople([])
      setProfilePeopleCursor(undefined)
      setProfilePeopleHasNext(false)
      if (!userId || profileTab === 'posts') return
      void communityApi
        .follows(userId, profileTab)
        .then((page) => {
          if (profilePeopleScopeRef.current !== profilePeopleScope) return
          setProfilePeople(page.content)
          setProfilePeopleCursor(page.nextCursor ?? undefined)
          setProfilePeopleHasNext(page.hasNext)
        })
        .catch((error: unknown) => {
          logCommunityFailure('profile.followers.load', error)
          if (profilePeopleScopeRef.current === profilePeopleScope) {
            setError('Không thể tải danh sách học viên.')
          }
        })
    })
  }, [userId, profileTab, profilePeopleScope])

  // Optimistic Reaction Update with Rollback: one reaction per learner, switchable, removed by clicking it again.
  const toggleReaction = async (post: CommunityPost, type: ReactionType) => {
    const previousReaction = post.myReaction
    const previousCounts = { ...post.reactionCounts }

    const nextCounts = { ...previousCounts }
    if (previousReaction) {
      nextCounts[previousReaction] = Math.max(0, (nextCounts[previousReaction] ?? 0) - 1)
    }
    if (previousReaction !== type) {
      nextCounts[type] = (nextCounts[type] ?? 0) + 1
    }
    const nextMyReaction = previousReaction === type ? null : type

    setPosts((items) =>
      items.map((item) =>
        item.id === post.id
          ? { ...item, myReaction: nextMyReaction, reactionCounts: nextCounts }
          : item,
      ),
    )

    try {
      if (previousReaction === type) {
        await communityApi.removeReaction(post.id, type)
      } else {
        await communityApi.react(post.id, type)
      }
    } catch (error) {
      logCommunityFailure('reaction.update', error)
      setPosts((items) =>
        items.map((item) =>
          item.id === post.id
            ? { ...item, myReaction: previousReaction, reactionCounts: previousCounts }
            : item,
        ),
      )
      setError(error instanceof HttpError && error.status !== 0 && error.message ? error.message : 'Không thể cập nhật cảm xúc.')
    }
  }

  // Share the card outside the app: the system share sheet when there is one, otherwise the copied link.
  const shareLink = async (post: CommunityPost) => {
    const url = `${window.location.origin}/community/posts/${post.id}`
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'Thành tích trên IELTSPath', url })
        return
      }
      await navigator.clipboard.writeText(url)
      toast({ title: 'Đã sao chép liên kết', description: 'Dán liên kết để chia sẻ thành tích này.', tone: 'success' })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      logCommunityFailure('post.share-link', error)
      toast({ title: 'Không thể chia sẻ', description: 'Hãy sao chép liên kết từ thanh địa chỉ.', tone: 'error' })
    }
  }

  // Blocking hides both people from each other, so drop the author's cards and leave their profile.
  const blockUser = async (targetId: string, displayName: string) => {
    const confirmed = await confirm({
      title: `Chặn ${displayName}?`,
      message: 'Hai bạn sẽ không thấy thành tích và hồ sơ của nhau, không thể theo dõi nhau. Bạn có thể bỏ chặn bất cứ lúc nào trong mục Đã chặn.',
      confirmLabel: 'Chặn',
      tone: 'danger',
    })
    if (!confirmed) return
    try {
      await communityApi.block(targetId)
      setPosts((items) => items.filter((item) => item.authorId !== targetId))
      toast({ title: `Đã chặn ${displayName}`, tone: 'success' })
      if (userId === targetId) navigate('/community', { replace: true })
    } catch (error) {
      logCommunityFailure('user.block', error)
      setError('Không thể chặn người dùng này.')
    }
  }

  return (
    <div className="community-page">
      <SiteNavbar />

      <div className={`community-layout${showSandTransition ? ' community-transition-enter' : ''}`}>
        {/* Left Rail */}
        <aside className="community-rail community-left">
          <section className="community-welcome">
            <CommunityOwlBanner />
            <div className="community-avatar">
              {userName.slice(0, 1).toUpperCase()}
            </div>
            <h2>Chào bạn, {userName}</h2>
            <p>Cùng luyện tập và tiến bộ với cộng đồng IELTSPath.</p>
          </section>

          <nav aria-label="Community">
            <Link className={!userId ? 'selected' : ''} to="/community">
              <Users size={18} /> Bảng tin
            </Link>
            <Link to="/community/blocked">
              <Ban size={18} /> Đã chặn
            </Link>
          </nav>
        </aside>

        {/* Main Feed Content */}
        <main className="community-main">
          {userId && profile && (
            <section className="community-public-profile">
              <div className="community-avatar community-profile-avatar">
                {profile.avatarUrl?.startsWith('https://') ? (
                  <img src={profile.avatarUrl} alt="" referrerPolicy="no-referrer" />
                ) : (
                  profile.displayName.slice(0, 1).toUpperCase()
                )}
              </div>
              <div className="community-profile-summary">
                <h2>{profile.displayName}</h2>
                {profile.bio && <p>{profile.bio}</p>}
                <div className="community-profile-stats">
                  {profile.targetBand != null && (
                    <span>Mục tiêu IELTS {profile.targetBand}</span>
                  )}
                  {profile.streak != null && (
                    <span>{profile.streak} ngày học liên tục</span>
                  )}
                  {relationship && (
                    <span>
                      {relationship.followerCount} người theo dõi ·{' '}
                      {relationship.followingCount} đang theo dõi
                    </span>
                  )}
                </div>
              </div>
              {userId !== currentUserId && relationship && (
                <button
                  type="button"
                  className="community-primary"
                  onClick={() =>
                    void communityApi
                      .follow(userId, relationship.following)
                      .then(() =>
                        setRelationship({
                          ...relationship,
                          following: !relationship.following,
                          followerCount: relationship.followerCount + (relationship.following ? -1 : 1),
                        }),
                      )
                      .catch(() => setError('Không thể cập nhật theo dõi.'))
                  }
                >
                  {relationship.following ? 'Đang theo dõi' : 'Theo dõi'}
                </button>
              )}
              {userId !== currentUserId && (
                <button
                  type="button"
                  className="community-secondary"
                  onClick={() => void blockUser(userId, profile.displayName)}
                >
                  <Ban size={16} aria-hidden="true" /> Chặn
                </button>
              )}
            </section>
          )}

          {userId && (
            <nav className="community-profile-tabs" aria-label="Các mục hồ sơ">
              <Link to={`/community/users/${userId}`} className={profileTab === 'posts' ? 'active' : ''}>
                Thành tích
              </Link>
              <Link to={`/community/users/${userId}?tab=followers`} className={profileTab === 'followers' ? 'active' : ''}>
                Người theo dõi
              </Link>
              <Link to={`/community/users/${userId}?tab=following`} className={profileTab === 'following' ? 'active' : ''}>
                Đang theo dõi
              </Link>
            </nav>
          )}

          <header className="community-heading">
            <div>
              <p className="community-eyebrow">IELTSPATH COMMUNITY</p>
              <h1>
                {postId
                  ? 'Thành tích được chia sẻ'
                  : userId
                  ? profileTab === 'followers'
                    ? 'Người theo dõi'
                    : profileTab === 'following'
                    ? 'Đang theo dõi'
                    : `Thành tích của ${profile?.displayName ?? 'học viên'}`
                  : 'Cùng nhau tiến bộ'}
              </h1>
              <p>Mừng cho những cột mốc học tập của cộng đồng.</p>
            </div>
            <OwlHero className="community-heading-owl" decor={false} enter="right" poses={['wave', 'cheer', 'idea']} size="sm" />
          </header>

          {!postId && !userId && (
            <CommunityFeedTabs activeScope={isFollowingFeed ? 'FOLLOWING' : 'ALL'} />
          )}

          {error && (
            <div className="community-alert" role="alert">
              <span>{error}</span>
              <button
                type="button"
                onClick={() =>
                  postId
                    ? void communityApi.post(postId).then((post) => setPosts([post])).catch((cause: unknown) => logCommunityFailure('post.retry', cause))
                    : void load(true)
                }
              >
                Thử lại
              </button>
            </div>
          )}

          {/* Followers / Following Profile List */}
          {userId && profileTab !== 'posts' && (
            <section className="community-people-list">
              {profilePeople.length ? (
                profilePeople.map((person) => (
                  <Link key={person.id} to={`/community/users/${person.id}`}>
                    <span className="community-avatar">
                      {person.avatarUrl?.startsWith('https://') ? (
                        <img src={person.avatarUrl} alt="" referrerPolicy="no-referrer" />
                      ) : (
                        person.displayName.slice(0, 1).toUpperCase()
                      )}
                    </span>
                    <span>
                      {person.displayName}
                      <small>
                        {person.bio || 'Học viên IELTSPath'}
                        {person.targetBand != null ? ` · mục tiêu ${person.targetBand}` : ''}
                        {person.streak != null ? ` · streak ${person.streak} ngày` : ''}
                      </small>
                    </span>
                  </Link>
                ))
              ) : (
                <p>Danh sách này hiện chưa có học viên.</p>
              )}
              {profilePeopleHasNext && (
                <button
                  type="button"
                  className="community-secondary"
                  onClick={() => void loadProfilePeople()}
                >
                  Tải thêm
                </button>
              )}
            </section>
          )}

          {/* Skeleton Shimmer khi đang tải ban đầu */}
          {loading && posts.length === 0 && <FeedSkeleton />}

          {/* Share cards */}
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserId={currentUserId}
              onReaction={toggleReaction}
              onFollowAuthor={(authorId, following) => {
                void communityApi
                  .follow(authorId, following)
                  .then(() =>
                    setPosts((items) =>
                      items.map((p) =>
                        p.id === post.id ? { ...p, followingAuthor: !p.followingAuthor } : p,
                      ),
                    ),
                  )
                  .catch(() => setError('Không thể cập nhật theo dõi.'))
              }}
              onBlockAuthor={(p) => void blockUser(p.authorId, p.author?.displayName ?? 'người dùng này')}
              onShareLink={(p) => void shareLink(p)}
            />
          ))}

          {/* Empty States */}
          {posts.length === 0 && !loading && !error && profileTab === 'posts' && (
            isFollowingFeed ? (
              <section className="community-empty-state community-following-empty" role="status">
                <OwlHero className="community-empty-owl" decor={false} pose="tired" size="sm" />
                <h2>Bạn chưa có thành tích nào từ người đang theo dõi</h2>
                <p>Thử theo dõi những học viên đang chia sẻ gần đây:</p>
                {followSuggestions.length ? (
                  <ul className="community-follow-suggestions">
                    {followSuggestions.map((person) => (
                      <li key={person.id}>
                        <Link to={`/community/users/${person.id}`}>
                          <span className="community-avatar">
                            {person.displayName.slice(0, 1).toUpperCase()}
                          </span>
                          {person.displayName}
                        </Link>
                        <button
                          type="button"
                          className="community-secondary"
                          onClick={() =>
                            void communityApi
                              .follow(person.id, false)
                              .then(() =>
                                setFollowSuggestions((current) =>
                                  current.filter((candidate) => candidate.id !== person.id),
                                ),
                              )
                              .catch(() => setError('Không thể cập nhật theo dõi.'))
                          }
                        >
                          Theo dõi
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Chưa có học viên gợi ý. Hãy xem mục Tất cả để khám phá thành tích mới.</p>
                )}
              </section>
            ) : (
              <section className="community-empty-state" role="status">
                <OwlHero className="community-empty-owl" pose="idea" size="sm" />
                <h2>Bảng tin đang chờ thành tích đầu tiên</h2>
                <p>Hãy học đều mỗi ngày để nhận huy hiệu, rồi chia sẻ thành tích của bạn lên bảng tin để mọi người cùng chúc mừng.</p>
                <Link className="community-primary" to="/overview?tab=achievements">Xem huy hiệu của bạn</Link>
              </section>
            )
          )}

          {/* Sentinel for Infinite Scroll */}
          {profileTab === 'posts' && (
            <div ref={observerRef} className="community-sentinel" aria-hidden="true" />
          )}

          {/* Loading indicator */}
          {loading && posts.length > 0 && (
            <p className="community-loading" role="status">
              <Spinner /> Đang tải thành tích…
            </p>
          )}
          {profileTab === 'posts' && !hasNext && posts.length > 0 && (
            <p className="community-loading">Bạn đã xem hết bảng tin.</p>
          )}
        </main>

        {/* Right Rail */}
        <aside className="community-rail community-right">
          <section className="community-ielts-tips-card">
            <OwlHero className="community-tips-owl" decor={false} enter="right" pose="cool" size="sm" />
            <div className="community-ielts-tips-header">
              <Lightbulb size={18} className="community-ielts-tips-icon" />
              <h2>Mẹo luyện thi IELTS</h2>
            </div>
            <ul className="community-ielts-tips-list">
              <li>
                <strong>Writing Task 2:</strong> Lập dàn ý 5 phút trước khi viết để đảm bảo mạch lạc (Coherence & Cohesion).
              </li>
              <li>
                <strong>Speaking Part 2:</strong> Áp dụng cấu trúc <em>Past - Present - Future</em> để mở rộng câu trả lời tự nhiên.
              </li>
              <li>
                <strong>Listening:</strong> Đọc trước câu hỏi và gạch chân từ khóa trong 30 giây chuẩn bị mỗi phần.
              </li>
            </ul>
          </section>
        </aside>

        {confirmDialog}
      </div>
      {showSandTransition && <SandTransition onComplete={completeSandTransition} />}
    </div>
  )
}
