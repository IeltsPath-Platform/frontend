import { z } from 'zod'
import { apiRequest } from '@/lib/httpClient'

const quarterSchema = z.object({ examQuarter: z.string().nullish() })
const path = (packageId: string) => `/api/content/admin/packages/${z.guid().parse(packageId)}/exam-quarter`

/** The quarter of a mock test; an empty string when it has none. */
export async function getExamQuarter(packageId: string, signal?: AbortSignal) {
  return quarterSchema.parse(await apiRequest<unknown>(path(packageId), { auth: true, signal })).examQuarter ?? ''
}

export async function setExamQuarter(packageId: string, examQuarter: string) {
  await apiRequest<unknown>(path(packageId), { auth: true, method: 'PUT', body: { examQuarter: examQuarter || null } })
}