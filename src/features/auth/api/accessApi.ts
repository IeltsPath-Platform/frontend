import { apiRequest } from '@/lib/httpClient'

export interface PointsBalance {
  userId: string
  balance: number
  totalCredited: number
  totalDebited: number
  updatedAt?: string
}

export interface MySubscription {
  status: 'ACTIVE' | 'EXPIRED' | 'CANCELLED'
  endsAt: string | null
}

export const accessApi = {
  getMyPoints: () => apiRequest<PointsBalance>('/api/access/me/points', { auth: true }),
  /** The learner's Premium subscription; null (empty answer) when the learner has none. */
  getMySubscription: () => apiRequest<MySubscription | null>('/api/access/me/subscription', { auth: true }),
}
