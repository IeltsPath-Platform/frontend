import { z } from 'zod'
import { apiRequest } from '@/lib/httpClient'

const profileSchema = z.object({ id: z.string().guid(), displayName: z.string(), avatarUrl: z.string().nullable().optional(), bio: z.string().nullable().optional(), targetBand: z.number().nullable().optional(), streak: z.number().nullish() })
export type PublicProfile = z.infer<typeof profileSchema>
export const shareSchema = z.object({ type: z.string(), code: z.string(), value: z.number().nullable().optional(), achievedAt: z.string().nullish() })
export type PostShare = z.infer<typeof shareSchema>
export const postSchema = z.object({ id: z.string().guid(), authorId: z.string().guid(), kind: z.string().default('TEMPLATE'), body: z.string().default(''), createdAt: z.string(), targetBand: z.number().nullable().optional(), author: profileSchema.nullable().optional(), share: shareSchema.nullable().optional(), recentReactors: z.array(profileSchema).default([]), reactionCounts: z.record(z.string(), z.number()).default({}), myReaction: z.string().nullable().optional(), followingAuthor: z.boolean().default(false) })
export type CommunityPost = z.infer<typeof postSchema>
export const cursorPageSchema = z.object({ content: z.array(postSchema), nextCursor: z.string().nullable(), hasNext: z.boolean(), size: z.number() })
const profilePageSchema = z.object({ content: z.array(profileSchema), nextCursor: z.string().nullable(), hasNext: z.boolean(), size: z.number() })
const blockedPageSchema = z.object({ content: z.array(profileSchema), page: z.number(), size: z.number(), totalElements: z.number(), totalPages: z.number() })
export type BlockedUsersPage = z.infer<typeof blockedPageSchema>
export const notificationSchema = z.object({ id: z.string().guid(), actorId: z.string().guid(), eventType: z.string(), postId: z.string().guid().nullable(), commentId: z.string().guid().nullable(), gradingJobId: z.string().guid().nullish(), title: z.string().nullish(), body: z.string().nullish(), data: z.record(z.string(), z.unknown()).nullish(), subjectType: z.string().nullish(), subjectId: z.string().nullish(), attemptId: z.string().nullish(), createdAt: z.string(), readAt: z.string().nullable() })
export type Notification = z.infer<typeof notificationSchema>
export const notificationPreferenceSchema = z.object({ eventType: z.string(), enabled: z.boolean() })
export type NotificationPreference = z.infer<typeof notificationPreferenceSchema>
export type ShareRequest = { type: 'BADGE'; code: string }

export const communityApi = {
  feed: async (cursor?: string, scope: 'ALL' | 'FOLLOWING' = 'ALL') => cursorPageSchema.parse(await apiRequest(`/api/community/posts?size=10&scope=${scope}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { auth: true })),
  userPosts: async (id: string, cursor?: string) => cursorPageSchema.parse(await apiRequest(`/api/community/users/${id}/posts?size=10${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { auth: true })),
  post: async (id: string) => postSchema.parse(await apiRequest(`/api/community/posts/${id}`, { auth: true })),
  relationship: async (id: string) => z.object({ following: z.boolean(), followerCount: z.number(), followingCount: z.number() }).parse(await apiRequest(`/api/community/users/${id}/relationship`, { auth: true })),
  profile: async (id: string) => profileSchema.parse(await apiRequest(`/api/community/users/${id}/profile`, { auth: true })),
  follows: async (id: string, direction: 'followers' | 'following', cursor?: string) => profilePageSchema.parse(await apiRequest(`/api/community/users/${id}/${direction}?size=10${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { auth: true })),
  /** 201 for a new card, 200 when the learner already shared this achievement; both carry the card. */
  share: async (request: ShareRequest) => postSchema.parse(await apiRequest('/api/community/shares', { method: 'POST', auth: true, body: request })),
  react: (id: string, type: string) => apiRequest<void>(`/api/community/posts/${id}/reactions/${type}`, { method: 'PUT', auth: true }),
  removeReaction: (id: string, type: string) => apiRequest<void>(`/api/community/posts/${id}/reactions/${type}`, { method: 'DELETE', auth: true }),
  /** Blocking hides both people from each other and removes follows both ways; repeating it is harmless. */
  block: (id: string) => apiRequest<void>(`/api/community/blocks/${id}`, { method: 'POST', auth: true }),
  unblock: (id: string) => apiRequest<void>(`/api/community/blocks/${id}`, { method: 'DELETE', auth: true }),
  blockedUsers: async (page = 0, size = 20) => blockedPageSchema.parse(await apiRequest(`/api/community/blocks?page=${page}&size=${size}`, { auth: true })),
  follow: (id: string, active: boolean) => apiRequest<void>(`/api/community/users/${id}/follow`, { method: active ? 'DELETE' : 'POST', auth: true }),
  notifications: async (page = 0) => z.array(notificationSchema).parse(await apiRequest(`/api/notifications?page=${page}&size=20`, { auth: true })),
  notificationPreferences: async () => z.array(notificationPreferenceSchema).parse(await apiRequest('/api/notifications/preferences', { auth: true })),
  mailPreferences: async () => z.object({ learning: z.boolean() }).parse(await apiRequest('/api/notifications/mail-preferences', { auth: true })),
  updateMailPreferences: async (learning: boolean) => z.object({ learning: z.boolean() }).parse(
    await apiRequest('/api/notifications/mail-preferences', { method: 'PUT', auth: true, body: { learning } })),
  updateNotificationPreference: (eventType: string, enabled: boolean) => apiRequest<NotificationPreference>(`/api/notifications/preferences/${encodeURIComponent(eventType)}`, { method: 'PUT', auth: true, body: { enabled } }),
  unread: async () => z.object({ count: z.number() }).parse(await apiRequest('/api/notifications/unread-count', { auth: true })),
  markRead: (id: string) => apiRequest<void>(`/api/notifications/${id}/read`, { method: 'PUT', auth: true }),
  markAll: () => apiRequest('/api/notifications/read-all', { method: 'PUT', auth: true }),
  deleteNotification: (id: string) => apiRequest<void>(`/api/notifications/${id}`, { method: 'DELETE', auth: true }),
  deleteReadNotifications: async () => z.object({ count: z.number() }).parse(await apiRequest('/api/notifications/read', { method: 'DELETE', auth: true })),
}
