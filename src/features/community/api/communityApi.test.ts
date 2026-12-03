import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '@/lib/httpClient'
import { communityApi, notificationSchema, postSchema } from './communityApi'

vi.mock('@/lib/httpClient', () => ({ apiRequest: vi.fn() }))

const cardId = '00000000-0000-0000-0000-000000000003'
const learnerId = '00000000-0000-0000-0000-000000000001'
const card = {
  id: cardId,
  authorId: learnerId,
  kind: 'TEMPLATE',
  title: null,
  body: '',
  createdAt: '2026-12-02T00:00:00Z',
  author: { id: learnerId, displayName: 'Học viên' },
  share: { type: 'BADGE', code: 'STREAK_30', value: 30, achievedAt: '2026-12-01T00:00:00Z' },
  recentReactors: [{ id: '00000000-0000-0000-0000-000000000002', displayName: 'Lan' }],
  reactionCounts: { HEART: 1, CONGRATS: 0, CHEER: 0, FIRE: 0 },
}

beforeEach(() => vi.mocked(apiRequest).mockReset())

describe('community API schemas', () => {
  it('accepts a share card with its share and recent reactors', () => {
    const post = postSchema.parse(card)
    expect(post.share).toEqual({ type: 'BADGE', code: 'STREAK_30', value: 30, achievedAt: '2026-12-01T00:00:00Z' })
    expect(post.recentReactors).toHaveLength(1)
    expect(post.myReaction).toBeUndefined()
  })

  it('accepts a card whose badge counts nothing and defaults the lists', () => {
    const post = postSchema.parse({ ...card, share: { type: 'BADGE', code: 'COURSE_PASSED', value: null, achievedAt: '2026-12-01T00:00:00Z' }, recentReactors: undefined, reactionCounts: undefined })
    expect(post.share?.value).toBeNull()
    expect(post.recentReactors).toEqual([])
    expect(post.reactionCounts).toEqual({})
  })

  it('accepts stable demo GUIDs in notification payloads', () => {
    const notification = notificationSchema.parse({
      id: '00000000-0000-0000-0000-000000000004',
      actorId: learnerId,
      eventType: 'community.user-followed.v1',
      postId: null,
      commentId: null,
      createdAt: '2026-10-17T00:00:00Z',
      readAt: null,
    })
    expect(notification.actorId).toBe(learnerId)
  })
})

describe('share and feed requests', () => {
  it('posts the badge code to the share endpoint and parses the card', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce(card)
    const result = await communityApi.share({ type: 'BADGE', code: 'STREAK_30' })
    expect(apiRequest).toHaveBeenCalledWith('/api/community/shares', { method: 'POST', auth: true, body: { type: 'BADGE', code: 'STREAK_30' } })
    expect(result.id).toBe(cardId)
  })

  it('asks the feed for a scope and cursor only', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({ content: [card], nextCursor: 'abc', hasNext: true, size: 10 })
    await communityApi.feed('abc', 'FOLLOWING')
    expect(apiRequest).toHaveBeenCalledWith('/api/community/posts?size=10&scope=FOLLOWING&cursor=abc', { auth: true })
  })

  it('sets and removes a reaction by type', async () => {
    vi.mocked(apiRequest).mockResolvedValue(undefined)
    await communityApi.react(cardId, 'FIRE')
    await communityApi.removeReaction(cardId, 'FIRE')
    expect(apiRequest).toHaveBeenNthCalledWith(1, `/api/community/posts/${cardId}/reactions/FIRE`, { method: 'PUT', auth: true })
    expect(apiRequest).toHaveBeenNthCalledWith(2, `/api/community/posts/${cardId}/reactions/FIRE`, { method: 'DELETE', auth: true })
  })
})

describe('learner profile', () => {
  it('reads it from Community, which adds the target band, and accepts a profile without Learning data', async () => {
    const id = '00000000-0000-0000-0000-000000000001'
    vi.mocked(apiRequest).mockResolvedValueOnce({ id, displayName: 'Learner', targetBand: 7, streak: 4 })
    vi.mocked(apiRequest).mockResolvedValueOnce({ id, displayName: 'Learner', targetBand: null, streak: null })

    const full = await communityApi.profile(id)
    const withoutLearning = await communityApi.profile(id)

    expect(apiRequest).toHaveBeenCalledWith(`/api/community/users/${id}/profile`, { auth: true })
    expect(full.targetBand).toBe(7)
    expect(withoutLearning.streak).toBeNull()
  })
})
