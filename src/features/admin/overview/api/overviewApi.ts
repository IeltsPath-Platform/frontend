import { apiRequest } from '@/lib/httpClient'
import { contentOverviewSchema, type ContentOverview } from '../types'

export async function fetchContentOverview(signal?: AbortSignal): Promise<ContentOverview> {
  return contentOverviewSchema.parse(await apiRequest<unknown>('/api/content/admin/overview', { auth: true, signal }))
}
