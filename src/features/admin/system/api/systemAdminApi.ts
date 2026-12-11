import { z } from 'zod'
import { cursorPageSchema, cursorSearchParams } from '../../lib/cursorPage'
import { apiRequest } from '@/lib/httpClient'
import { activityStatsSchema, serviceSchema, serviceSnapshotSchema, type ActivityStats, type DateRange, type ServiceSnapshot } from '../types'

export async function fetchServiceSnapshot(signal?: AbortSignal): Promise<ServiceSnapshot> {
  return serviceSnapshotSchema.parse(await apiRequest<unknown>('/api/admin/system/services', { auth: true, signal }))
}

export async function fetchActivityStats(range: DateRange, signal?: AbortSignal): Promise<ActivityStats> {
  const params = new URLSearchParams({ from: range.from, to: range.to })
  return activityStatsSchema.parse(await apiRequest<unknown>(`/api/learning/admin/activity-stats?${params}`, { auth: true, signal }))
}


export async function searchServices(q: string, status: string, sort: string, cursor: string | null, signal: AbortSignal) {
  return cursorPageSchema(serviceSchema).and(z.object({ checkedAt: z.string(), partial: z.boolean(), unavailableServices: z.record(z.string(), z.string()) }))
    .parse(await apiRequest<unknown>(`/api/admin/system/services/search?${cursorSearchParams({ q, status, sort }, cursor)}`, { auth: true, signal }))
}
